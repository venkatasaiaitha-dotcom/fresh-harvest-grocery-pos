import { NextResponse } from "next/server";
import {
  fetchDailyReportSummary,
  generateStoreExcelReport,
  getStoreSettings,
  runBackupAndDailyReport,
} from "@/lib/backup-runner";
import { getEmailProviderStatus } from "@/lib/email";
import { getISTDateString } from "@/lib/format";
import { buildCustomerReportCsv, buildSalesCsv } from "@/lib/reports";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const reportDate = searchParams.get("date") || getISTDateString();
    const format = searchParams.get("format");

    if (format === "xlsx") {
      const { buffer } = await generateStoreExcelReport(reportDate);
      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="store-report-${reportDate}.xlsx"`,
        },
      });
    }

    const [summary, store] = await Promise.all([
      fetchDailyReportSummary(reportDate),
      getStoreSettings(),
    ]);

    if (format === "sales-csv") {
      const csv = buildSalesCsv(summary, store.currency_symbol);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="sales-report-${reportDate}.csv"`,
        },
      });
    }

    if (format === "customer-csv") {
      const csv = buildCustomerReportCsv(summary, store.currency_symbol);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="customer-report-${reportDate}.csv"`,
        },
      });
    }

    return NextResponse.json({
      summary,
      store,
      email: getEmailProviderStatus(),
    });
  } catch (error) {
    console.error("GET /api/reports/daily failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load daily report." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    let reportDate = getISTDateString();
    try {
      const body = (await request.json()) as { date?: string };
      if (body?.date) {
        reportDate = body.date;
      }
    } catch {
      // Allow empty POST body
    }

    const result = await runBackupAndDailyReport({
      triggerType: "manual",
      reportDate,
      sendEmail: true,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("POST /api/reports/daily failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to send daily report." },
      { status: 500 }
    );
  }
}
