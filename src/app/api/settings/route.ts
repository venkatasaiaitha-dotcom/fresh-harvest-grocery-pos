import { NextResponse } from "next/server";
import { getStoreSettings } from "@/lib/backup-runner";
import { getEmailProviderStatus } from "@/lib/email";
import { normalizeCountryCode } from "@/lib/format";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [settings, email] = await Promise.all([
      getStoreSettings(),
      Promise.resolve(getEmailProviderStatus()),
    ]);
    return NextResponse.json({ settings, email });
  } catch (error) {
    console.error("GET /api/settings failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load settings." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as Partial<{
      store_name: string;
      store_phone: string;
      store_address: string;
      report_email: string;
      default_country_code: string;
      currency_symbol: string;
    }>;

    const storeName = (body.store_name ?? "").trim();
    if (!storeName) {
      return NextResponse.json(
        { error: "Store name cannot be empty." },
        { status: 400 }
      );
    }

    const reportEmail = (body.report_email ?? "").trim();
    if (reportEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reportEmail)) {
      return NextResponse.json(
        { error: "Please enter a valid report email address." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("store_settings")
      .upsert(
        {
          id: 1,
          store_name: storeName,
          store_phone: (body.store_phone ?? "").trim(),
          store_address: (body.store_address ?? "").trim(),
          report_email: reportEmail,
          default_country_code: normalizeCountryCode(body.default_country_code, "91"),
          currency_symbol: (body.currency_symbol ?? "₹").trim() || "₹",
        },
        { onConflict: "id" }
      )
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      settings: data,
      email: getEmailProviderStatus(),
    });
  } catch (error) {
    console.error("PUT /api/settings failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save settings." },
      { status: 500 }
    );
  }
}
