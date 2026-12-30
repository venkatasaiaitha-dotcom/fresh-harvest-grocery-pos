"use client";

import {
  Calendar,
  CloudUpload,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  Mail,
  RefreshCw,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatCurrency, formatDateTimeIST, getISTDateString } from "@/lib/format";
import type { BackupLog, DailyReportSummary, StoreSettings } from "@/lib/types";

interface ReportsBackupViewProps {
  store: StoreSettings;
  onDataRestored: () => Promise<void>;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

interface SnapshotEntry {
  name: string;
  path: string;
  updated_at: string | null;
  size: number | null;
}

export function ReportsBackupView({
  store,
  onDataRestored,
  onSuccess,
  onError,
}: ReportsBackupViewProps) {
  const [reportDate, setReportDate] = useState(() => getISTDateString());
  const [summary, setSummary] = useState<DailyReportSummary | null>(null);
  const [logs, setLogs] = useState<BackupLog[]>([]);
  const [snapshots, setSnapshots] = useState<SnapshotEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [pendingRestoreFile, setPendingRestoreFile] = useState<File | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const sym = store.currency_symbol || "₹";

  const fetchData = useCallback(async (dateStr: string) => {
    try {
      const [reportRes, backupsRes] = await Promise.all([
        fetch(`/api/reports/daily?date=${encodeURIComponent(dateStr)}`),
        fetch("/api/backups"),
      ]);
      const reportJson = await reportRes.json();
      const backupsJson = await backupsRes.json();

      if (!reportRes.ok) {
        throw new Error(reportJson.error || "Failed to load daily report.");
      }
      if (!backupsRes.ok) {
        throw new Error(backupsJson.error || "Failed to load backup history.");
      }

      setSummary(reportJson.summary as DailyReportSummary);
      setLogs((backupsJson.logs ?? []) as BackupLog[]);
      setSnapshots((backupsJson.snapshots ?? []) as SnapshotEntry[]);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not load reports & backups.");
    } finally {
      setLoading(false);
    }
  }, [onError]);

  const reloadData = useCallback(
    async (dateStr: string) => {
      setLoading(true);
      await fetchData(dateStr);
    },
    [fetchData]
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`/api/reports/daily?date=${encodeURIComponent(reportDate)}`),
      fetch("/api/backups"),
    ])
      .then(async ([reportRes, backupsRes]) => {
        const reportJson = await reportRes.json();
        const backupsJson = await backupsRes.json();
        if (!active) return;
        if (!reportRes.ok) {
          throw new Error(reportJson.error || "Failed to load daily report.");
        }
        if (!backupsRes.ok) {
          throw new Error(backupsJson.error || "Failed to load backup history.");
        }
        setSummary(reportJson.summary as DailyReportSummary);
        setLogs((backupsJson.logs ?? []) as BackupLog[]);
        setSnapshots((backupsJson.snapshots ?? []) as SnapshotEntry[]);
      })
      .catch((err) => {
        if (!active) return;
        onError(err instanceof Error ? err.message : "Could not load reports & backups.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reportDate, onError]);

  async function handleSendEmailReportNow() {
    setSendingEmail(true);
    try {
      const res = await fetch("/api/reports/daily", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: reportDate }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to send daily report.");
      }
      if (data.log?.email_status === "sent") {
        onSuccess(data.emailDetail || "Daily sales report & backup emailed!");
      } else {
        onError(data.emailDetail || "Backup saved, but email could not be sent.");
      }
      await reloadData(reportDate);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to run report.");
    } finally {
      setSendingEmail(false);
    }
  }

  async function handleCreateSnapshotNow() {
    setCreatingBackup(true);
    try {
      const res = await fetch("/api/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sendEmail: false, reportDate }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Backup snapshot failed.");
      }
      onSuccess("Database backup snapshot saved to Supabase Storage.");
      await reloadData(reportDate);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to create backup.");
    } finally {
      setCreatingBackup(false);
    }
  }

  async function handleConfirmRestore() {
    if (!pendingRestoreFile) return;
    setRestoring(true);
    try {
      const text = await pendingRestoreFile.text();
      const parsed = JSON.parse(text);
      const res = await fetch("/api/backups/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Restore failed.");
      }
      setPendingRestoreFile(null);
      if (restoreInputRef.current) restoreInputRef.current.value = "";
      await onDataRestored();
      await reloadData(reportDate);
      onSuccess(
        `Restored ${data.counts?.items ?? 0} items, ${data.counts?.customers ?? 0} customers, and ${data.counts?.bills ?? 0} bills.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not restore backup file.");
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E3DCCB] bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#1B241E]">
            Daily Sales, Individual Customer Reports &amp; Backups
          </h2>
          <p className="text-xs text-[#5B665E]">
            Automatically runs daily at 9:30 PM IST (sales report + customer report + Google Sheets CSVs + JSON backup to{" "}
            <span className="font-semibold text-[#1B241E]">{store.report_email || "unconfigured email"}</span>).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Calendar className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5B665E]" />
            <input
              type="date"
              aria-label="Report date"
              value={reportDate}
              onChange={(e) => {
                setLoading(true);
                setReportDate(e.target.value);
              }}
              className="rounded-xl border border-[#DCD4BE] bg-[#FAF7F2] py-2 pr-3 pl-9 font-mono text-sm text-[#1B241E] focus:border-[#1F6E43] focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => void reloadData(reportDate)}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCD4BE] bg-white px-3 py-2 text-xs font-semibold text-[#1B241E] hover:bg-[#F3EFE6]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <a
            href={`/api/reports/daily?date=${encodeURIComponent(reportDate)}&format=xlsx`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1F6E43] bg-[#E9F4ED] px-3.5 py-2 text-xs font-semibold text-[#1F6E43] hover:bg-[#D8EDE0]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Download Excel (.xlsx)
          </a>

          <button
            type="button"
            disabled={sendingEmail}
            onClick={() => void handleSendEmailReportNow()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#1F6E43] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[#185735] disabled:opacity-60"
          >
            <Mail className="h-4 w-4" />
            {sendingEmail ? "Sending Report..." : "Send Report & Backup to Email Now"}
          </button>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#E3DCCB] bg-[#E9F4ED] p-4">
          <div className="text-xs font-semibold text-[#1F6E43]">Total Revenue</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#1F6E43]">
            {summary ? formatCurrency(summary.total_revenue_paise, sym) : "—"}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E3DCCB] bg-white p-4">
          <div className="text-xs font-semibold text-[#5B665E]">Bills Generated</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#1B241E]">
            {summary ? summary.bills_count : "—"}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E3DCCB] bg-white p-4">
          <div className="text-xs font-semibold text-[#5B665E]">Customers Billed</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#1B241E]">
            {summary ? summary.unique_customers_count : "—"}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E3DCCB] bg-white p-4">
          <div className="text-xs font-semibold text-[#5B665E]">Items Sold</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#1B241E]">
            {summary ? summary.items_sold_count : "—"}
          </div>
        </div>
      </div>

      {/* Reports Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* 1. Daily Sales Report */}
        <section className="overflow-hidden rounded-2xl border border-[#E3DCCB] bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3DCCB] bg-[#F3EFE6]/70 px-4 py-3">
            <div>
              <h3 className="text-sm font-bold text-[#1B241E]">
                1. Daily Sales Breakdown
              </h3>
              <p className="text-[11px] text-[#5B665E]">Item-wise sales on {reportDate}</p>
            </div>
            <a
              href={`/api/reports/daily?date=${encodeURIComponent(reportDate)}&format=sales-csv`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD4BE] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1F6E43] hover:border-[#1F6E43]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Google Sheets CSV
            </a>
          </div>

          {loading ? (
            <div className="p-6 text-center text-xs text-[#5B665E]">Loading sales...</div>
          ) : !summary || summary.item_breakdown.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#5B665E]">
              No sales recorded on {reportDate}.
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-[#FAF7F2] text-[11px] font-semibold text-[#5B665E] uppercase">
                  <tr>
                    <th className="px-4 py-2 text-left">Item</th>
                    <th className="px-4 py-2 text-right">Qty</th>
                    <th className="px-4 py-2 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3EFE6]">
                  {summary.item_breakdown.map((row) => (
                    <tr key={row.item_name}>
                      <td className="px-4 py-2 font-medium text-[#1B241E]">{row.item_name}</td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums text-[#5B665E]">
                        {row.quantity_sold}
                      </td>
                      <td className="px-4 py-2 text-right font-mono font-semibold tabular-nums text-[#1F6E43]">
                        {formatCurrency(row.revenue_paise, sym)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* 2. Individual Customer Report */}
        <section className="overflow-hidden rounded-2xl border border-[#E3DCCB] bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3DCCB] bg-[#F3EFE6]/70 px-4 py-3">
            <div>
              <h3 className="text-sm font-bold text-[#1B241E]">
                2. Individual Customer Report
              </h3>
              <p className="text-[11px] text-[#5B665E]">Per-customer spend &amp; items on {reportDate}</p>
            </div>
            <a
              href={`/api/reports/daily?date=${encodeURIComponent(reportDate)}&format=customer-csv`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD4BE] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1F6E43] hover:border-[#1F6E43]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Google Sheets CSV
            </a>
          </div>

          {loading ? (
            <div className="p-6 text-center text-xs text-[#5B665E]">Loading customer report...</div>
          ) : !summary || summary.customer_breakdown.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#5B665E]">
              No customer bills recorded on {reportDate}.
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-[#FAF7F2] text-[11px] font-semibold text-[#5B665E] uppercase">
                  <tr>
                    <th className="px-4 py-2 text-left">Customer</th>
                    <th className="px-4 py-2 text-left">Items Bought</th>
                    <th className="px-4 py-2 text-right">Spent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3EFE6]">
                  {summary.customer_breakdown.map((cust) => (
                    <tr key={cust.customer_code}>
                      <td className="px-4 py-2 align-top">
                        <div className="font-semibold text-[#1B241E]">{cust.customer_name}</div>
                        <div className="font-mono text-[11px] text-[#5B665E]">
                          {cust.customer_code} · +{cust.customer_phone}
                        </div>
                      </td>
                      <td className="px-4 py-2 align-top text-xs text-[#424C45]">
                        {cust.items_purchased}
                      </td>
                      <td className="px-4 py-2 text-right align-top font-mono font-semibold tabular-nums text-[#1F6E43]">
                        {formatCurrency(cust.total_spent_paise, sym)}
                        <div className="text-[11px] font-normal text-[#5B665E]">
                          {cust.bills_count} bill{cust.bills_count === 1 ? "" : "s"}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Database Backup & Restore */}
      <section className="rounded-2xl border border-[#E3DCCB] bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 border-b border-[#E3DCCB] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-[#1B241E]">
              <DatabaseBackup className="h-4 w-4 text-[#1F6E43]" />
              Database Backup &amp; Restore
            </h3>
            <p className="mt-0.5 text-xs text-[#5B665E]">
              Export or restore your complete store database (settings, items, customers, and bills) in one click.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={creatingBackup}
              onClick={() => void handleCreateSnapshotNow()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#1F6E43] bg-[#E9F4ED] px-3.5 py-2 text-xs font-semibold text-[#1F6E43] hover:bg-[#D8EDE0] disabled:opacity-60"
            >
              <CloudUpload className="h-4 w-4" />
              {creatingBackup ? "Saving Snapshot..." : "Save Cloud Snapshot"}
            </button>

            <a
              href="/api/backups?download=json"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCD4BE] bg-white px-3.5 py-2 text-xs font-semibold text-[#1B241E] hover:border-[#1F6E43]"
            >
              <Download className="h-4 w-4" />
              Download JSON Backup
            </a>

            <input
              ref={restoreInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) setPendingRestoreFile(file);
              }}
            />
            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCD4BE] bg-[#FAF7F2] px-3.5 py-2 text-xs font-semibold text-[#1B241E] hover:border-[#C46D1A]"
            >
              <Upload className="h-4 w-4" />
              Restore from JSON
            </button>
          </div>
        </div>

        {pendingRestoreFile && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C46D1A]/40 bg-[#FEF4E8] p-3.5">
            <div className="text-xs text-[#703B09]">
              <strong>Confirm Restore:</strong> Replacing all current items, customers, and bills with{" "}
              <span className="font-mono font-semibold">{pendingRestoreFile.name}</span>. This cannot be undone.
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingRestoreFile(null);
                  if (restoreInputRef.current) restoreInputRef.current.value = "";
                }}
                className="cursor-pointer rounded-lg border border-[#DCD4BE] bg-white px-3 py-1.5 text-xs font-semibold text-[#5B665E]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={restoring}
                onClick={() => void handleConfirmRestore()}
                className="cursor-pointer rounded-lg bg-[#B83227] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#99271E] disabled:opacity-60"
              >
                {restoring ? "Restoring..." : "Yes, Restore Database"}
              </button>
            </div>
          </div>
        )}

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <h4 className="mb-2 text-xs font-bold tracking-wide text-[#5B665E] uppercase">
              Recent Backup &amp; Email Runs
            </h4>
            {logs.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#DCD4BE] p-4 text-xs text-[#5B665E]">
                No backup or email runs logged yet.
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto rounded-xl border border-[#E3DCCB]">
                <table className="w-full text-xs">
                  <thead className="bg-[#FAF7F2] text-[#5B665E]">
                    <tr>
                      <th className="px-3 py-2 text-left">Time (IST)</th>
                      <th className="px-3 py-2 text-left">Type</th>
                      <th className="px-3 py-2 text-left">Email</th>
                      <th className="px-3 py-2 text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3EFE6]">
                    {logs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-3 py-2 text-[#1B241E]">
                          {formatDateTimeIST(log.created_at)}
                        </td>
                        <td className="px-3 py-2 capitalize text-[#5B665E]">
                          {log.trigger_type}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              log.email_status === "sent"
                                ? "bg-[#E9F4ED] text-[#1F6E43]"
                                : log.email_status === "failed"
                                  ? "bg-[#FEF2F1] text-[#B83227]"
                                  : "bg-[#F3EFE6] text-[#5B665E]"
                            }`}
                            title={log.email_error || undefined}
                          >
                            {log.email_status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-[#1B241E]">
                          {formatCurrency(log.revenue_paise, sym)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <h4 className="mb-2 text-xs font-bold tracking-wide text-[#5B665E] uppercase">
              Cloud Storage Snapshots (Supabase)
            </h4>
            {snapshots.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#DCD4BE] p-4 text-xs text-[#5B665E]">
                No cloud snapshots stored yet. Click &ldquo;Save Cloud Snapshot&rdquo; above to create one.
              </p>
            ) : (
              <ul className="max-h-56 divide-y divide-[#F3EFE6] overflow-y-auto rounded-xl border border-[#E3DCCB]">
                {snapshots.map((snap) => (
                  <li
                    key={snap.path}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-mono font-medium text-[#1B241E]">
                        {snap.name}
                      </div>
                      {snap.updated_at && (
                        <div className="text-[11px] text-[#5B665E]">
                          {formatDateTimeIST(snap.updated_at)}
                        </div>
                      )}
                    </div>
                    <a
                      href={`/api/backups?snapshot=${encodeURIComponent(snap.path)}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#DCD4BE] bg-[#FAF7F2] px-2.5 py-1 font-semibold text-[#1F6E43] hover:border-[#1F6E43]"
                    >
                      <Download className="h-3 w-3" />
                      Download
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
