import { NextResponse } from "next/server";
import { getStoreSettings } from "@/lib/backup-runner";
import { normalizePhone } from "@/lib/format";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import type { Bill, BillItem, BillWithItems, Customer } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? "").trim();

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("customers")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(100);

    if (q) {
      const escaped = q.replace(/[%_\\]/g, "");
      query = query.or(
        `name.ilike.%${escaped}%,phone.ilike.%${escaped}%,customer_code.ilike.%${escaped}%`
      );
    }

    const { data: customersData, error: custErr } = await query;
    if (custErr) {
      return NextResponse.json({ error: custErr.message }, { status: 500 });
    }

    const customers = (customersData ?? []) as Customer[];
    if (customers.length === 0) {
      return NextResponse.json({ customers: [] });
    }

    const customerIds = customers.map((c) => c.id);
    const { data: billsData, error: billsErr } = await supabase
      .from("bills")
      .select("customer_id, total_paise")
      .in("customer_id", customerIds);

    if (billsErr) {
      return NextResponse.json({ error: billsErr.message }, { status: 500 });
    }

    const stats = new Map<string, { count: number; totalPaise: number }>();
    for (const b of billsData ?? []) {
      const prev = stats.get(b.customer_id as string) ?? { count: 0, totalPaise: 0 };
      prev.count += 1;
      prev.totalPaise += Number(b.total_paise);
      stats.set(b.customer_id as string, prev);
    }

    const enriched = customers.map((c) => {
      const s = stats.get(c.id) ?? { count: 0, totalPaise: 0 };
      return {
        ...c,
        bill_count: s.count,
        total_spent_paise: s.totalPaise,
      };
    });

    return NextResponse.json({ customers: enriched });
  } catch (error) {
    console.error("GET /api/customers failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to fetch customers." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name?: string;
      phone?: string;
      countryCode?: string;
    };

    const name = String(body.name ?? "").trim();
    const rawPhone = String(body.phone ?? "").trim();
    if (!name) {
      return NextResponse.json({ error: "Customer name is required." }, { status: 400 });
    }
    if (!rawPhone) {
      return NextResponse.json({ error: "Phone number is required." }, { status: 400 });
    }

    const store = await getStoreSettings();
    let normalized: { countryCode: string; phone: string; fullPhone: string };
    try {
      normalized = normalizePhone(rawPhone, body.countryCode || store.default_country_code || "91");
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Invalid phone number." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    const { data: existing, error: findErr } = await supabase
      .from("customers")
      .select("*")
      .eq("full_phone", normalized.fullPhone)
      .maybeSingle();

    if (findErr) {
      return NextResponse.json({ error: findErr.message }, { status: 500 });
    }

    let customer: Customer;
    let isReturning = false;

    if (existing) {
      isReturning = true;
      if (existing.name !== name) {
        const { data: updated, error: updateErr } = await supabase
          .from("customers")
          .update({ name })
          .eq("id", existing.id)
          .select("*")
          .single();
        if (updateErr) {
          return NextResponse.json({ error: updateErr.message }, { status: 500 });
        }
        customer = updated as Customer;
      } else {
        customer = existing as Customer;
      }
    } else {
      const { data: created, error: insertErr } = await supabase
        .from("customers")
        .insert({
          name,
          country_code: normalized.countryCode,
          phone: normalized.phone,
        })
        .select("*")
        .single();

      if (insertErr) {
        return NextResponse.json({ error: insertErr.message }, { status: 500 });
      }
      customer = created as Customer;
    }

    const { data: recentBillsData, error: billsErr } = await supabase
      .from("bills")
      .select("*, bill_items(*)")
      .eq("customer_id", customer.id)
      .order("created_at", { ascending: false })
      .limit(20);

    if (billsErr) {
      return NextResponse.json({ error: billsErr.message }, { status: 500 });
    }

    const recentBills: BillWithItems[] = (recentBillsData ?? []).map((row) => {
      const b = row as Bill & { bill_items?: BillItem[] };
      return {
        ...b,
        total_paise: Number(b.total_paise),
        item_count: Number(b.item_count),
        items: (b.bill_items ?? []).map((li) => ({
          ...li,
          unit_price_paise: Number(li.unit_price_paise),
          quantity: Number(li.quantity),
          line_total_paise: Number(li.line_total_paise),
        })),
      };
    });

    return NextResponse.json({
      customer,
      isReturning,
      recentBills,
    });
  } catch (error) {
    console.error("POST /api/customers failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to log in customer." },
      { status: 500 }
    );
  }
}
