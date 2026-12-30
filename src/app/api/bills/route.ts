import { NextResponse } from "next/server";
import { getStoreSettings } from "@/lib/backup-runner";
import { getISTDayBoundsUtc } from "@/lib/format";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import type { Bill, BillItem, BillWithItems } from "@/lib/types";
import { buildWhatsAppDigitalBillText, buildWhatsAppUrl } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date");
    const customerId = searchParams.get("customerId");
    const limit = Math.min(Number(searchParams.get("limit") || "50"), 200);

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("bills")
      .select("*, bill_items(*)")
      .order("created_at", { ascending: false })
      .limit(Number.isFinite(limit) && limit > 0 ? limit : 50);

    if (customerId) {
      query = query.eq("customer_id", customerId);
    }

    if (date) {
      const { startIso, endIso } = getISTDayBoundsUtc(date);
      query = query.gte("created_at", startIso).lt("created_at", endIso);
    }

    const { data, error } = await query;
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
    console.error("GET /api/bills failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to fetch bills." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      customerId?: string;
      items?: Array<{ itemId: string; quantity: number }>;
      markWhatsappTriggered?: boolean;
    };

    const customerId = String(body.customerId ?? "").trim();
    const cartLines = Array.isArray(body.items) ? body.items : [];

    if (!customerId) {
      return NextResponse.json({ error: "Customer ID is required." }, { status: 400 });
    }
    if (cartLines.length === 0) {
      return NextResponse.json(
        { error: "Add at least one item before generating a bill." },
        { status: 400 }
      );
    }

    // Consolidate duplicate itemIds and validate integer quantities > 0
    const qtyByItemId = new Map<string, number>();
    for (const line of cartLines) {
      const itemId = String(line.itemId ?? "").trim();
      const qty = Math.floor(Number(line.quantity));
      if (!itemId || !Number.isFinite(qty) || qty <= 0) {
        return NextResponse.json(
          { error: "All bill items must have a positive whole quantity." },
          { status: 400 }
        );
      }
      qtyByItemId.set(itemId, (qtyByItemId.get(itemId) ?? 0) + qty);
    }

    const supabase = getSupabaseAdmin();
    const itemIds = Array.from(qtyByItemId.keys());

    const [customerRes, itemsRes, store] = await Promise.all([
      supabase.from("customers").select("*").eq("id", customerId).maybeSingle(),
      supabase.from("items").select("*").in("id", itemIds),
      getStoreSettings(),
    ]);

    if (customerRes.error) {
      return NextResponse.json({ error: customerRes.error.message }, { status: 500 });
    }
    if (!customerRes.data) {
      return NextResponse.json({ error: "Customer not found." }, { status: 404 });
    }
    if (itemsRes.error) {
      return NextResponse.json({ error: itemsRes.error.message }, { status: 500 });
    }

    const itemMap = new Map<string, { id: string; name: string; price_paise: number }>();
    for (const row of itemsRes.data ?? []) {
      itemMap.set(row.id as string, {
        id: row.id as string,
        name: row.name as string,
        price_paise: Number(row.price_paise),
      });
    }

    const preparedLines: Array<{
      item_id: string;
      item_name: string;
      unit_price_paise: number;
      quantity: number;
      line_total_paise: number;
    }> = [];

    let totalPaise = 0;
    let totalItemCount = 0;

    for (const [itemId, quantity] of qtyByItemId.entries()) {
      const dbItem = itemMap.get(itemId);
      if (!dbItem) {
        return NextResponse.json(
          { error: "One or more selected items no longer exist. Please refresh catalog." },
          { status: 400 }
        );
      }
      const lineTotal = dbItem.price_paise * quantity;
      totalPaise += lineTotal;
      totalItemCount += quantity;
      preparedLines.push({
        item_id: dbItem.id,
        item_name: dbItem.name,
        unit_price_paise: dbItem.price_paise,
        quantity,
        line_total_paise: lineTotal,
      });
    }

    const customer = customerRes.data;
    const nowIso = body.markWhatsappTriggered ? new Date().toISOString() : null;

    const { data: insertedBill, error: billErr } = await supabase
      .from("bills")
      .insert({
        customer_id: customer.id,
        customer_code: customer.customer_code,
        customer_name: customer.name,
        customer_phone: customer.full_phone,
        total_paise: totalPaise,
        item_count: totalItemCount,
        whatsapp_sent_at: nowIso,
      })
      .select("*")
      .single();

    if (billErr) {
      return NextResponse.json({ error: billErr.message }, { status: 500 });
    }

    const { data: insertedItems, error: linesErr } = await supabase
      .from("bill_items")
      .insert(
        preparedLines.map((line) => ({
          bill_id: insertedBill.id,
          ...line,
        }))
      )
      .select("*");

    if (linesErr) {
      await supabase.from("bills").delete().eq("id", insertedBill.id);
      return NextResponse.json({ error: linesErr.message }, { status: 500 });
    }

    const billWithItems: BillWithItems = {
      ...(insertedBill as Bill),
      total_paise: Number(insertedBill.total_paise),
      item_count: Number(insertedBill.item_count),
      items: (insertedItems ?? []).map((li) => ({
        ...(li as BillItem),
        unit_price_paise: Number(li.unit_price_paise),
        quantity: Number(li.quantity),
        line_total_paise: Number(li.line_total_paise),
      })),
    };

    const whatsappText = buildWhatsAppDigitalBillText(billWithItems, store);
    const whatsappUrl = buildWhatsAppUrl(billWithItems.customer_phone, whatsappText);

    return NextResponse.json(
      {
        bill: billWithItems,
        whatsappText,
        whatsappUrl,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/bills failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Checkout failed." },
      { status: 500 }
    );
  }
}
