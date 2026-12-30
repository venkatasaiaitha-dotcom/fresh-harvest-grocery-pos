import { sendStoreReportEmail } from "./email";
import { buildStoreExcelWorkbookBuffer } from "./excel";
import { getISTDateString, getISTDayBoundsUtc } from "./format";
import {
  buildCustomerReportCsv,
  buildDailyReportEmailHtml,
  buildDailyReportSummary,
  buildSalesCsv,
} from "./reports";
import { getSupabaseAdmin } from "./supabase-admin";
import type {
  BackupLog,
  Bill,
  BillItem,
  BillWithItems,
  Customer,
  DailyReportSummary,
  GroceryItem,
  StoreBackupPayload,
  StoreSettings,
} from "./types";

const DEFAULT_SETTINGS: StoreSettings = {
  id: 1,
  store_name: "Fresh Harvest Grocery",
  store_phone: "",
  store_address: "",
  report_email: "venkatasaiaitha@gmail.com",
  default_country_code: "91",
  currency_symbol: "₹",
  updated_at: new Date().toISOString(),
};

export async function getStoreSettings(): Promise<StoreSettings> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("store_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch store settings: ${error.message}`);
  }
  return (data as StoreSettings | null) ?? DEFAULT_SETTINGS;
}

export async function exportStoreBackupPayload(): Promise<StoreBackupPayload> {
  const supabase = getSupabaseAdmin();
  const [settingsRes, itemsRes, customersRes, billsRes, billItemsRes] = await Promise.all([
    supabase.from("store_settings").select("*").order("id"),
    supabase.from("items").select("*").order("created_at", { ascending: true }),
    supabase.from("customers").select("*").order("created_at", { ascending: true }),
    supabase.from("bills").select("*").order("created_at", { ascending: true }),
    supabase.from("bill_items").select("*"),
  ]);

  for (const res of [settingsRes, itemsRes, customersRes, billsRes, billItemsRes]) {
    if (res.error) {
      throw new Error(`Backup export failed: ${res.error.message}`);
    }
  }

  return {
    version: 1,
    exported_at: new Date().toISOString(),
    store_settings: (settingsRes.data as StoreSettings[]) ?? [],
    items: (itemsRes.data as GroceryItem[]) ?? [],
    customers: (customersRes.data as Customer[]) ?? [],
    bills: (billsRes.data as Bill[]) ?? [],
    bill_items: (billItemsRes.data as BillItem[]) ?? [],
  };
}

export async function fetchDailyReportSummary(
  reportDate: string
): Promise<DailyReportSummary> {
  const supabase = getSupabaseAdmin();
  const { startIso, endIso } = getISTDayBoundsUtc(reportDate);

  const { data: billsData, error: billsErr } = await supabase
    .from("bills")
    .select("*, bill_items(*)")
    .gte("created_at", startIso)
    .lt("created_at", endIso)
    .order("created_at", { ascending: false });

  if (billsErr) {
    throw new Error(`Failed to fetch bills for ${reportDate}: ${billsErr.message}`);
  }

  const bills: BillWithItems[] = (billsData ?? []).map((row) => {
    const record = row as Bill & { bill_items?: BillItem[] };
    return {
      id: record.id,
      bill_number: record.bill_number,
      customer_id: record.customer_id,
      customer_code: record.customer_code,
      customer_name: record.customer_name,
      customer_phone: record.customer_phone,
      total_paise: Number(record.total_paise),
      item_count: Number(record.item_count),
      whatsapp_sent_at: record.whatsapp_sent_at,
      created_at: record.created_at,
      items: (record.bill_items ?? []).map((li) => ({
        ...li,
        unit_price_paise: Number(li.unit_price_paise),
        quantity: Number(li.quantity),
        line_total_paise: Number(li.line_total_paise),
      })),
    };
  });

  return buildDailyReportSummary(reportDate, bills);
}

export async function generateStoreExcelReport(reportDate: string): Promise<{
  buffer: Buffer;
  summary: DailyReportSummary;
  store: StoreSettings;
}> {
  const [store, payload, summary] = await Promise.all([
    getStoreSettings(),
    exportStoreBackupPayload(),
    fetchDailyReportSummary(reportDate),
  ]);

  const billStats = new Map<string, { count: number; totalPaise: number }>();
  for (const b of payload.bills) {
    const prev = billStats.get(b.customer_id) ?? { count: 0, totalPaise: 0 };
    prev.count += 1;
    prev.totalPaise += Number(b.total_paise);
    billStats.set(b.customer_id, prev);
  }

  const allCustomers = payload.customers.map((c) => {
    const s = billStats.get(c.id) ?? { count: 0, totalPaise: 0 };
    return {
      ...c,
      bill_count: s.count,
      total_spent_paise: s.totalPaise,
    };
  });

  const buffer = await buildStoreExcelWorkbookBuffer({
    store,
    summary,
    allCustomers,
    allItems: payload.items,
  });

  return { buffer, summary, store };
}

export async function runBackupAndDailyReport(options: {
  triggerType: "scheduled" | "manual";
  executionId?: string;
  reportDate?: string;
  sendEmail: boolean;
}): Promise<{
  alreadyRan: boolean;
  log: BackupLog | null;
  summary: DailyReportSummary;
  emailDetail: string;
}> {
  const supabase = getSupabaseAdmin();
  const reportDate = options.reportDate || getISTDateString();

  if (options.executionId) {
    const { data: existing } = await supabase
      .from("backup_logs")
      .select("*")
      .eq("execution_id", options.executionId)
      .maybeSingle();

    if (existing) {
      const summary = await fetchDailyReportSummary(reportDate);
      return {
        alreadyRan: true,
        log: existing as BackupLog,
        summary,
        emailDetail: "Execution already recorded.",
      };
    }
  }

  const [store, payload, summary] = await Promise.all([
    getStoreSettings(),
    exportStoreBackupPayload(),
    fetchDailyReportSummary(reportDate),
  ]);

  const jsonContent = JSON.stringify(payload, null, 2);
  const storagePath = `daily/backup-${reportDate}.json`;

  const { error: uploadErr } = await supabase.storage
    .from("database-backups")
    .upload(storagePath, Buffer.from(jsonContent, "utf-8"), {
      contentType: "application/json",
      upsert: true,
    });

  if (uploadErr) {
    throw new Error(`Failed to upload backup snapshot: ${uploadErr.message}`);
  }

  let emailStatus: "sent" | "failed" | "skipped" = "skipped";
  let emailError: string | null = null;
  let emailDetail = "Backup stored in Supabase Storage.";

  if (options.sendEmail) {
    const salesCsv = buildSalesCsv(summary, store.currency_symbol);
    const customerCsv = buildCustomerReportCsv(summary, store.currency_symbol);
    const html = buildDailyReportEmailHtml(summary, store);

    const billStats = new Map<string, { count: number; totalPaise: number }>();
    for (const b of payload.bills) {
      const prev = billStats.get(b.customer_id) ?? { count: 0, totalPaise: 0 };
      prev.count += 1;
      prev.totalPaise += Number(b.total_paise);
      billStats.set(b.customer_id, prev);
    }

    const excelBuffer = await buildStoreExcelWorkbookBuffer({
      store,
      summary,
      allCustomers: payload.customers.map((c) => {
        const s = billStats.get(c.id) ?? { count: 0, totalPaise: 0 };
        return { ...c, bill_count: s.count, total_spent_paise: s.totalPaise };
      }),
      allItems: payload.items,
    });

    const delivery = await sendStoreReportEmail({
      to: store.report_email,
      subject: `${store.store_name} — Daily Sales, Excel Sheet & Backup (${reportDate})`,
      html,
      attachments: [
        {
          filename: `store-report-${reportDate}.xlsx`,
          content: excelBuffer,
          contentType:
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        },
        {
          filename: `sales-report-${reportDate}.csv`,
          content: salesCsv,
          contentType: "text/csv; charset=utf-8",
        },
        {
          filename: `customer-report-${reportDate}.csv`,
          content: customerCsv,
          contentType: "text/csv; charset=utf-8",
        },
        {
          filename: `store-backup-${reportDate}.json`,
          content: jsonContent,
          contentType: "application/json",
        },
      ],
    });

    if (delivery.status === "sent") {
      emailStatus = "sent";
      emailDetail = `Sent via ${delivery.provider} to ${store.report_email}.`;
    } else if (delivery.status === "failed") {
      emailStatus = "failed";
      emailError = delivery.error;
      emailDetail = `Backup saved, but email failed: ${delivery.error}`;
    } else {
      emailStatus = "skipped";
      emailError = delivery.reason;
      emailDetail = delivery.reason;
    }
  }

  const { data: insertedLog, error: logErr } = await supabase
    .from("backup_logs")
    .insert({
      execution_id: options.executionId ?? null,
      trigger_type: options.triggerType,
      report_date: reportDate,
      storage_path: storagePath,
      email_status: emailStatus,
      email_error: emailError,
      bills_count: summary.bills_count,
      revenue_paise: summary.total_revenue_paise,
    })
    .select("*")
    .single();

  if (logErr) {
    throw new Error(`Failed to record backup log: ${logErr.message}`);
  }

  return {
    alreadyRan: false,
    log: insertedLog as BackupLog,
    summary,
    emailDetail,
  };
}
