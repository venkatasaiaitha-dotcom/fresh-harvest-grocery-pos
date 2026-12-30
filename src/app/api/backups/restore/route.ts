import { NextResponse } from "next/server";
import { getISTDateString } from "@/lib/format";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import type { StoreBackupPayload } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as Partial<StoreBackupPayload>;

    if (
      !payload ||
      payload.version !== 1 ||
      !Array.isArray(payload.items) ||
      !Array.isArray(payload.customers) ||
      !Array.isArray(payload.bills) ||
      !Array.isArray(payload.bill_items)
    ) {
      return NextResponse.json(
        {
          error:
            "Invalid backup JSON file. Expected version 1 backup with items, customers, bills, and bill_items.",
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.rpc("restore_store_backup", {
      payload,
    });

    if (error) {
      return NextResponse.json(
        { error: `Restore failed: ${error.message}` },
        { status: 500 }
      );
    }

    await supabase.from("backup_logs").insert({
      trigger_type: "restore",
      report_date: getISTDateString(),
      storage_path: null,
      email_status: "skipped",
      email_error: null,
      bills_count: payload.bills.length,
      revenue_paise: payload.bills.reduce((acc, b) => acc + Number(b.total_paise || 0), 0),
    });

    return NextResponse.json({
      restored: true,
      counts: data,
    });
  } catch (error) {
    console.error("POST /api/backups/restore failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to restore backup." },
      { status: 500 }
    );
  }
}
