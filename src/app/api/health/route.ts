import { NextResponse } from "next/server";
import { getEmailProviderStatus } from "@/lib/email";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabaseConfigured = isSupabaseConfigured();
  const email = getEmailProviderStatus();

  if (!supabaseConfigured) {
    return NextResponse.json({
      ok: false,
      supabaseConfigured: false,
      dbReachable: false,
      email,
      message: "Supabase environment variables are not configured yet.",
    });
  }

  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("store_settings").select("id").limit(1);
    if (error) {
      return NextResponse.json({
        ok: false,
        supabaseConfigured: true,
        dbReachable: false,
        email,
        message: error.message,
      });
    }

    return NextResponse.json({
      ok: true,
      supabaseConfigured: true,
      dbReachable: true,
      email,
    });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      supabaseConfigured: true,
      dbReachable: false,
      email,
      message: error instanceof Error ? error.message : "Database check failed.",
    });
  }
}
