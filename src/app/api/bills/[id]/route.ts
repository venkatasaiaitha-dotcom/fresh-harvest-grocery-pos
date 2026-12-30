import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import type { Bill, BillItem, BillWithItems } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("bills")
      .select("*, bill_items(*)")
      .eq("id", id)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "Bill not found." }, { status: 404 });
    }

    const b = data as Bill & { bill_items?: BillItem[] };
    const bill: BillWithItems = {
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

    return NextResponse.json({ bill });
  } catch (error) {
    console.error("GET /api/bills/[id] failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load bill." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("bills")
      .update({ whatsapp_sent_at: new Date().toISOString() })
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "Bill not found." }, { status: 404 });
    }

    return NextResponse.json({ bill: data });
  } catch (error) {
    console.error("PATCH /api/bills/[id] failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update bill." },
      { status: 500 }
    );
  }
}
