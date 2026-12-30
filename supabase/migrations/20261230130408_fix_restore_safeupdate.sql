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

  delete from public.bill_items where id is not null;
  delete from public.bills where id is not null;
  delete from public.customers where id is not null;
  delete from public.items where id is not null;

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
