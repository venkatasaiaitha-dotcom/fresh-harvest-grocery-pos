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
      .eq("customer_id", id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const bills: BillWithItems[] = (data ?? []).map((row) => {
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

    return NextResponse.json({ bills });
  } catch (error) {
    console.error("GET /api/customers/[id]/bills failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to fetch customer bills." },
      { status: 500 }
    );
  }
}
