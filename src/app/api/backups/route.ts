import { NextResponse } from "next/server";
import { exportStoreBackupPayload, runBackupAndDailyReport } from "@/lib/backup-runner";
import { getISTDateString } from "@/lib/format";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const download = searchParams.get("download");

    if (download === "json") {
      const payload = await exportStoreBackupPayload();
      const today = getISTDateString();
      return new NextResponse(JSON.stringify(payload, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="store-backup-${today}.json"`,
        },
      });
    }

    const snapshotPath = searchParams.get("snapshot");
    if (snapshotPath) {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase.storage
        .from("database-backups")
        .download(snapshotPath);
      if (error || !data) {
        return NextResponse.json(
          { error: error?.message || "Snapshot not found." },
          { status: 404 }
        );
      }
      const text = await data.text();
      const fileName = snapshotPath.split("/").pop() || "store-backup.json";
      return new NextResponse(text, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${fileName}"`,
        },
      });
    }

    const supabase = getSupabaseAdmin();
    const [logsRes, filesRes] = await Promise.all([
      supabase
        .from("backup_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(30),
      supabase.storage.from("database-backups").list("daily", {
        limit: 30,
        sortBy: { column: "name", order: "desc" },
      }),
    ]);

    if (logsRes.error) {
      return NextResponse.json({ error: logsRes.error.message }, { status: 500 });
    }

    return NextResponse.json({
      logs: logsRes.data ?? [],
      snapshots: (filesRes.data ?? []).map((f) => ({
        name: f.name,
        path: `daily/${f.name}`,
        updated_at: f.updated_at,
        size: (f.metadata as { size?: number } | null)?.size ?? null,
      })),
    });
  } catch (error) {
    console.error("GET /api/backups failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load backups." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    let sendEmail = false;
    let reportDate = getISTDateString();

    try {
      const body = (await request.json()) as { sendEmail?: boolean; reportDate?: string };
      sendEmail = Boolean(body?.sendEmail);
      if (body?.reportDate) {
        reportDate = body.reportDate;
      }
    } catch {
      // Allow empty POST body
    }

    const result = await runBackupAndDailyReport({
      triggerType: "manual",
      reportDate,
      sendEmail,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("POST /api/backups failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Backup failed." },
      { status: 500 }
    );
  }
}
