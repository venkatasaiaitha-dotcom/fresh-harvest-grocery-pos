-- Grocery Store POS & WhatsApp Billing Schema
-- Safe for fresh install and JSON backup/restore

create extension if not exists pgcrypto;

-- Sequences for sequential human-readable IDs
create sequence if not exists public.customer_code_seq start with 1 increment by 1;
create sequence if not exists public.bill_number_seq start with 1 increment by 1;

-- 1. Store settings (single row id = 1)
create table if not exists public.store_settings (
  id integer primary key default 1 check (id = 1),
  store_name text not null default 'Fresh Harvest Grocery',
  store_phone text not null default '',
  store_address text not null default '',
  report_email text not null default 'venkatasaiaitha@gmail.com',
  default_country_code text not null default '91',
  currency_symbol text not null default '₹',
  updated_at timestamptz not null default now()
);

insert into public.store_settings (id)
values (1)
on conflict (id) do nothing;

-- 2. Grocery items catalog (starts completely empty)
create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  price_paise bigint not null check (price_paise >= 0),
  photo_url text,
  photo_path text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_items_active_name
  on public.items (is_active, name);

-- 3. Customers (sequential CUST-0001 IDs, reused by normalized full phone)
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  customer_code text not null unique default ('CUST-' || lpad(nextval('public.customer_code_seq')::text, 4, '0')),
  name text not null,
  country_code text not null default '91',
  phone text not null,
  full_phone text generated always as (country_code || phone) stored unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_customers_phone
  on public.customers (phone);

create index if not exists idx_customers_name
  on public.customers (name);

-- 4. Checkout bills
create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  bill_number text not null unique default ('BILL-' || lpad(nextval('public.bill_number_seq')::text, 5, '0')),
  customer_id uuid not null references public.customers(id) on delete restrict,
  customer_code text not null,
  customer_name text not null,
  customer_phone text not null,
  total_paise bigint not null check (total_paise >= 0),
  item_count integer not null check (item_count > 0),
  whatsapp_sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_bills_customer_created
  on public.bills (customer_id, created_at desc);

create index if not exists idx_bills_created_desc
  on public.bills (created_at desc);

-- 5. Individual line items on each bill (immutable price/name snapshots)
create table if not exists public.bill_items (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills(id) on delete cascade,
  item_id uuid references public.items(id) on delete set null,
  item_name text not null,
  unit_price_paise bigint not null check (unit_price_paise >= 0),
  quantity integer not null check (quantity > 0),
  line_total_paise bigint not null check (line_total_paise >= 0)
);

create index if not exists idx_bill_items_bill_id
  on public.bill_items (bill_id);

-- 6. Backup & Daily Email Report execution log (also ensures schedule idempotency)
create table if not exists public.backup_logs (
  id uuid primary key default gen_random_uuid(),
  execution_id text unique,
  trigger_type text not null check (trigger_type in ('scheduled', 'manual', 'restore')),
  report_date date not null,
  storage_path text,
  email_status text not null default 'skipped' check (email_status in ('sent', 'failed', 'skipped')),
  email_error text,
  bills_count integer not null default 0,
  revenue_paise bigint not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_backup_logs_created_desc
  on public.backup_logs (created_at desc);

-- Updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_store_settings_updated_at on public.store_settings;
create trigger trg_store_settings_updated_at
  before update on public.store_settings
  for each row execute function public.set_updated_at();

drop trigger if exists trg_items_updated_at on public.items;
create trigger trg_items_updated_at
  before update on public.items
  for each row execute function public.set_updated_at();

drop trigger if exists trg_customers_updated_at on public.customers;
create trigger trg_customers_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

-- Atomic sequence sync helper for JSON backup restore
create or replace function public.sync_store_sequences()
returns void
language plpgsql
set search_path = public
as $$
declare
  max_cust bigint;
  max_bill bigint;
begin
  select coalesce(max(substring(customer_code from 'CUST-([0-9]+)')::bigint), 0)
    into max_cust
    from public.customers;
  perform setval('public.customer_code_seq', max_cust + 1, false);

  select coalesce(max(substring(bill_number from 'BILL-([0-9]+)')::bigint), 0)
    into max_bill
    from public.bills;
  perform setval('public.bill_number_seq', max_bill + 1, false);
end;
$$;

-- Atomic full-store backup restore (runs inside single Postgres transaction)
create or replace function public.restore_store_backup(payload jsonb)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_items_count integer := 0;
  v_customers_count integer := 0;
  v_bills_count integer := 0;
  v_bill_items_count integer := 0;
begin
  if payload is null or (payload->>'version')::integer is distinct from 1 then
    raise exception 'Unsupported or invalid backup payload version';
  end if;

  delete from public.bill_items;
  delete from public.bills;
  delete from public.customers;
  delete from public.items;

  if jsonb_typeof(payload->'store_settings') = 'array' and jsonb_array_length(payload->'store_settings') > 0 then
    insert into public.store_settings (
      id, store_name, store_phone, store_address, report_email, default_country_code, currency_symbol, updated_at
    )
    select
      1,
      coalesce(s->>'store_name', 'Fresh Harvest Grocery'),
      coalesce(s->>'store_phone', ''),
      coalesce(s->>'store_address', ''),
      coalesce(s->>'report_email', 'venkatasaiaitha@gmail.com'),
      coalesce(s->>'default_country_code', '91'),
      coalesce(s->>'currency_symbol', '₹'),
      coalesce((s->>'updated_at')::timestamptz, now())
    from jsonb_array_elements(payload->'store_settings') as s
    limit 1
    on conflict (id) do update set
      store_name = excluded.store_name,
      store_phone = excluded.store_phone,
      store_address = excluded.store_address,
      report_email = excluded.report_email,
      default_country_code = excluded.default_country_code,
      currency_symbol = excluded.currency_symbol,
      updated_at = excluded.updated_at;
  end if;

  if jsonb_typeof(payload->'items') = 'array' and jsonb_array_length(payload->'items') > 0 then
    insert into public.items (id, name, price_paise, photo_url, photo_path, is_active, created_at, updated_at)
    select
      (x->>'id')::uuid,
      x->>'name',
      (x->>'price_paise')::bigint,
      x->>'photo_url',
      x->>'photo_path',
      coalesce((x->>'is_active')::boolean, true),
      coalesce((x->>'created_at')::timestamptz, now()),
      coalesce((x->>'updated_at')::timestamptz, now())
    from jsonb_array_elements(payload->'items') as x;
    get diagnostics v_items_count = row_count;
  end if;

  if jsonb_typeof(payload->'customers') = 'array' and jsonb_array_length(payload->'customers') > 0 then
    insert into public.customers (id, customer_code, name, country_code, phone, created_at, updated_at)
    select
      (c->>'id')::uuid,
      c->>'customer_code',
      c->>'name',
      coalesce(c->>'country_code', '91'),
      c->>'phone',
      coalesce((c->>'created_at')::timestamptz, now()),
      coalesce((c->>'updated_at')::timestamptz, now())
    from jsonb_array_elements(payload->'customers') as c;
    get diagnostics v_customers_count = row_count;
  end if;

  if jsonb_typeof(payload->'bills') = 'array' and jsonb_array_length(payload->'bills') > 0 then
    insert into public.bills (
      id, bill_number, customer_id, customer_code, customer_name, customer_phone,
      total_paise, item_count, whatsapp_sent_at, created_at
    )
    select
      (b->>'id')::uuid,
      b->>'bill_number',
      (b->>'customer_id')::uuid,
      b->>'customer_code',
      b->>'customer_name',
      b->>'customer_phone',
      (b->>'total_paise')::bigint,
      (b->>'item_count')::integer,
      (b->>'whatsapp_sent_at')::timestamptz,
      coalesce((b->>'created_at')::timestamptz, now())
    from jsonb_array_elements(payload->'bills') as b;
    get diagnostics v_bills_count = row_count;
  end if;

  if jsonb_typeof(payload->'bill_items') = 'array' and jsonb_array_length(payload->'bill_items') > 0 then
    insert into public.bill_items (
      id, bill_id, item_id, item_name, unit_price_paise, quantity, line_total_paise
    )
    select
      (bi->>'id')::uuid,
      (bi->>'bill_id')::uuid,
      case when nullif(bi->>'item_id', '') is not null then (bi->>'item_id')::uuid else null end,
      bi->>'item_name',
      (bi->>'unit_price_paise')::bigint,
      (bi->>'quantity')::integer,
      (bi->>'line_total_paise')::bigint
    from jsonb_array_elements(payload->'bill_items') as bi;
    get diagnostics v_bill_items_count = row_count;
  end if;

  perform public.sync_store_sequences();

  return jsonb_build_object(
    'items', v_items_count,
    'customers', v_customers_count,
    'bills', v_bills_count,
    'bill_items', v_bill_items_count
  );
end;
$$;

-- Enable RLS on all exposed tables; all reads/writes go through server API routes with service_role
alter table public.store_settings enable row level security;
alter table public.items enable row level security;
alter table public.customers enable row level security;
alter table public.bills enable row level security;
alter table public.bill_items enable row level security;
alter table public.backup_logs enable row level security;

-- Lock down direct PostgREST access for anon/authenticated
revoke all on public.store_settings from anon, authenticated;
revoke all on public.items from anon, authenticated;
revoke all on public.customers from anon, authenticated;
revoke all on public.bills from anon, authenticated;
revoke all on public.bill_items from anon, authenticated;
revoke all on public.backup_logs from anon, authenticated;
revoke all on function public.sync_store_sequences() from public, anon, authenticated;
revoke all on function public.restore_store_backup(jsonb) from public, anon, authenticated;

-- Create storage buckets:
--   item-photos (public read for fast grocery catalog thumbnails)
--   database-backups (private daily JSON snapshot archive)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('item-photos', 'item-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('database-backups', 'database-backups', false, 52428800, array['application/json'])
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
