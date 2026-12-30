import { escapeCsvCell, formatCurrency, formatDateTimeIST, paiseToRupeesString } from "./format.ts";
import type {
  BillWithItems,
  CustomerDailySummary,
  DailyReportSummary,
  ItemSalesBreakdown,
  StoreSettings,
} from "./types.ts";

export function buildDailyReportSummary(
  reportDate: string,
  bills: BillWithItems[]
): DailyReportSummary {
  const itemMap = new Map<string, ItemSalesBreakdown>();
  const customerMap = new Map<
    string,
    {
      customer_code: string;
      customer_name: string;
      customer_phone: string;
      bills_count: number;
      items_count: number;
      total_spent_paise: number;
      bill_numbers: string[];
      itemQuantities: Map<string, number>;
    }
  >();

  let totalRevenuePaise = 0;
  let itemsSoldCount = 0;

  for (const bill of bills) {
    totalRevenuePaise += bill.total_paise;
    itemsSoldCount += bill.item_count;

    let cust = customerMap.get(bill.customer_code);
    if (!cust) {
      cust = {
        customer_code: bill.customer_code,
        customer_name: bill.customer_name,
        customer_phone: bill.customer_phone,
        bills_count: 0,
        items_count: 0,
        total_spent_paise: 0,
        bill_numbers: [],
        itemQuantities: new Map(),
      };
      customerMap.set(bill.customer_code, cust);
    }

    cust.bills_count += 1;
    cust.items_count += bill.item_count;
    cust.total_spent_paise += bill.total_paise;
    cust.bill_numbers.push(bill.bill_number);

    for (const line of bill.items) {
      const existingItem = itemMap.get(line.item_name);
      if (existingItem) {
        existingItem.quantity_sold += line.quantity;
        existingItem.revenue_paise += line.line_total_paise;
      } else {
        itemMap.set(line.item_name, {
          item_name: line.item_name,
          quantity_sold: line.quantity,
          revenue_paise: line.line_total_paise,
        });
      }

      cust.itemQuantities.set(
        line.item_name,
        (cust.itemQuantities.get(line.item_name) ?? 0) + line.quantity
      );
    }
  }

  const itemBreakdown = Array.from(itemMap.values()).sort(
    (a, b) => b.revenue_paise - a.revenue_paise || b.quantity_sold - a.quantity_sold
  );

  const customerBreakdown: CustomerDailySummary[] = Array.from(customerMap.values())
    .map((c) => ({
      customer_code: c.customer_code,
      customer_name: c.customer_name,
      customer_phone: c.customer_phone,
      bills_count: c.bills_count,
      items_count: c.items_count,
      total_spent_paise: c.total_spent_paise,
      bill_numbers: c.bill_numbers,
      items_purchased: Array.from(c.itemQuantities.entries())
        .map(([name, qty]) => `${name} (${qty})`)
        .join(", "),
    }))
    .sort((a, b) => b.total_spent_paise - a.total_spent_paise);

  return {
    report_date: reportDate,
    bills_count: bills.length,
    items_sold_count: itemsSoldCount,
    total_revenue_paise: totalRevenuePaise,
    unique_customers_count: customerBreakdown.length,
    bills,
    item_breakdown: itemBreakdown,
    customer_breakdown: customerBreakdown,
  };
}

export function buildSalesCsv(summary: DailyReportSummary, currencySymbol = "₹"): string {
  const rows: string[] = [];
  rows.push(
    [
      "Report Date",
      "Bill Number",
      "Bill Time (IST)",
      "Customer ID",
      "Customer Name",
      "Customer Phone",
      "Item Name",
      "Qty",
      `Unit Price (${currencySymbol})`,
      `Line Total (${currencySymbol})`,
      `Bill Total (${currencySymbol})`,
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  for (const bill of summary.bills) {
    for (const item of bill.items) {
      rows.push(
        [
          summary.report_date,
          bill.bill_number,
          formatDateTimeIST(bill.created_at),
          bill.customer_code,
          bill.customer_name,
          `+${bill.customer_phone}`,
          item.item_name,
          item.quantity,
          paiseToRupeesString(item.unit_price_paise),
          paiseToRupeesString(item.line_total_paise),
          paiseToRupeesString(bill.total_paise),
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }
  }

  return `\uFEFF${rows.join("\r\n")}`;
}

export function buildCustomerReportCsv(summary: DailyReportSummary, currencySymbol = "₹"): string {
  const rows: string[] = [];
  rows.push(
    [
      "Report Date",
      "Customer ID",
      "Customer Name",
      "Phone",
      "Bills Count",
      "Total Items",
      `Total Spent (${currencySymbol})`,
      "Bill Numbers",
      "Items Purchased",
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  for (const cust of summary.customer_breakdown) {
    rows.push(
      [
        summary.report_date,
        cust.customer_code,
        cust.customer_name,
        `+${cust.customer_phone}`,
        cust.bills_count,
        cust.items_count,
        paiseToRupeesString(cust.total_spent_paise),
        cust.bill_numbers.join("; "),
        cust.items_purchased,
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }

  return `\uFEFF${rows.join("\r\n")}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildDailyReportEmailHtml(
  summary: DailyReportSummary,
  store: StoreSettings
): string {
  const sym = store.currency_symbol || "₹";

  const itemRowsHtml =
    summary.item_breakdown.length === 0
      ? `<tr><td colspan="3" style="padding:12px;color:#5c665f;text-align:center;">No items sold on ${escapeHtml(summary.report_date)}.</td></tr>`
      : summary.item_breakdown
          .map(
            (item) => `
          <tr>
            <td style="padding:10px 12px;border-bottom:1px solid #e6e1d6;">${escapeHtml(item.item_name)}</td>
            <td style="padding:10px 12px;border-bottom:1px solid #e6e1d6;text-align:right;">${item.quantity_sold}</td>
            <td style="padding:10px 12px;border-bottom:1px solid #e6e1d6;text-align:right;font-weight:600;">${escapeHtml(formatCurrency(item.revenue_paise, sym))}</td>
          </tr>`
          )
          .join("");

  const customerRowsHtml =
    summary.customer_breakdown.length === 0
      ? `<tr><td colspan="5" style="padding:12px;color:#5c665f;text-align:center;">No customer bills recorded on ${escapeHtml(summary.report_date)}.</td></tr>`
      : summary.customer_breakdown
          .map(
            (cust) => `
          <tr>
            <td style="padding:10px 12px;border-bottom:1px solid #e6e1d6;font-family:monospace;">${escapeHtml(cust.customer_code)}</td>
            <td style="padding:10px 12px;border-bottom:1px solid #e6e1d6;">${escapeHtml(cust.customer_name)}<br/><span style="color:#5c665f;font-size:12px;">+${escapeHtml(cust.customer_phone)}</span></td>
            <td style="padding:10px 12px;border-bottom:1px solid #e6e1d6;text-align:right;">${cust.bills_count}</td>
            <td style="padding:10px 12px;border-bottom:1px solid #e6e1d6;font-size:12px;color:#414a44;">${escapeHtml(cust.items_purchased)}</td>
            <td style="padding:10px 12px;border-bottom:1px solid #e6e1d6;text-align:right;font-weight:600;">${escapeHtml(formatCurrency(cust.total_spent_paise, sym))}</td>
          </tr>`
          )
          .join("");

  return `<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background:#faf7f2;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1e2420;">
  <div style="max-width:720px;margin:0 auto;background:#ffffff;border:1px solid #e4ded2;border-radius:14px;overflow:hidden;">
    <div style="background:#1f6e43;color:#ffffff;padding:22px 26px;">
      <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">Daily Store Report &amp; Database Backup</div>
      <h1 style="margin:6px 0 0;font-size:22px;font-weight:700;">${escapeHtml(store.store_name)} — ${escapeHtml(summary.report_date)}</h1>
    </div>

    <div style="padding:22px 26px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:22px;">
        <tr>
          <td style="width:25%;padding:12px;background:#f4f7f2;border-radius:10px;">
            <div style="font-size:12px;color:#516056;">Total Revenue</div>
            <div style="font-size:20px;font-weight:700;color:#1f6e43;">${escapeHtml(formatCurrency(summary.total_revenue_paise, sym))}</div>
          </td>
          <td style="width:2%;"></td>
          <td style="width:23%;padding:12px;background:#faf7f2;border-radius:10px;">
            <div style="font-size:12px;color:#5c665f;">Total Bills</div>
            <div style="font-size:20px;font-weight:700;">${summary.bills_count}</div>
          </td>
          <td style="width:2%;"></td>
          <td style="width:23%;padding:12px;background:#faf7f2;border-radius:10px;">
            <div style="font-size:12px;color:#5c665f;">Customers</div>
            <div style="font-size:20px;font-weight:700;">${summary.unique_customers_count}</div>
          </td>
          <td style="width:2%;"></td>
          <td style="width:23%;padding:12px;background:#faf7f2;border-radius:10px;">
            <div style="font-size:12px;color:#5c665f;">Items Sold</div>
            <div style="font-size:20px;font-weight:700;">${summary.items_sold_count}</div>
          </td>
        </tr>
      </table>

      <h2 style="font-size:16px;margin:0 0 10px;color:#1e2420;">1. Daily Sales Breakdown (by Item)</h2>
      <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e6e1d6;border-radius:8px;border-collapse:collapse;margin-bottom:24px;font-size:14px;">
        <thead>
          <tr style="background:#f6f3ec;text-align:left;">
            <th style="padding:10px 12px;border-bottom:1px solid #e6e1d6;">Item</th>
            <th style="padding:10px 12px;border-bottom:1px solid #e6e1d6;text-align:right;">Qty Sold</th>
            <th style="padding:10px 12px;border-bottom:1px solid #e6e1d6;text-align:right;">Revenue</th>
          </tr>
        </thead>
        <tbody>${itemRowsHtml}</tbody>
      </table>

      <h2 style="font-size:16px;margin:0 0 10px;color:#1e2420;">2. Individual Customer Report</h2>
      <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e6e1d6;border-radius:8px;border-collapse:collapse;margin-bottom:20px;font-size:14px;">
        <thead>
          <tr style="background:#f6f3ec;text-align:left;">
            <th style="padding:10px 12px;border-bottom:1px solid #e6e1d6;">Customer ID</th>
            <th style="padding:10px 12px;border-bottom:1px solid #e6e1d6;">Customer</th>
            <th style="padding:10px 12px;border-bottom:1px solid #e6e1d6;text-align:right;">Bills</th>
            <th style="padding:10px 12px;border-bottom:1px solid #e6e1d6;">Items Purchased</th>
            <th style="padding:10px 12px;border-bottom:1px solid #e6e1d6;text-align:right;">Total</th>
          </tr>
        </thead>
        <tbody>${customerRowsHtml}</tbody>
      </table>

      <p style="font-size:12px;color:#5c665f;margin:16px 0 0;">
        Attached: Multi-sheet Excel workbook (<strong>store-report-${escapeHtml(summary.report_date)}.xlsx</strong>), Google Sheets-ready CSV reports (<strong>sales-report-${escapeHtml(summary.report_date)}.csv</strong> &amp; <strong>customer-report-${escapeHtml(summary.report_date)}.csv</strong>), and your full JSON database backup.
      </p>
    </div>
  </div>
</body>
</html>`;
}
