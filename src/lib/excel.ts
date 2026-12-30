import ExcelJS from "exceljs";
import { formatDateTimeIST } from "./format.ts";
import type {
  Customer,
  DailyReportSummary,
  GroceryItem,
  StoreSettings,
} from "./types.ts";

export interface StoreExcelWorkbookInput {
  store: StoreSettings;
  summary: DailyReportSummary;
  allCustomers: Array<Customer & { bill_count: number; total_spent_paise: number }>;
  allItems: GroceryItem[];
}

function safeExcelText(value: string | null | undefined): string {
  const text = value ?? "";
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

function styleHeaderRow(row: ExcelJS.Row) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1F6E43" },
    };
    cell.alignment = { vertical: "middle", horizontal: "left" };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FF185735" } },
    };
  });
}

function styleTitleBanner(sheet: ExcelJS.Worksheet, title: string, colCount: number) {
  sheet.mergeCells(1, 1, 1, colCount);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { bold: true, size: 14, color: { argb: "FF1B241E" } };
  titleCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE9F4ED" },
  };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(1).height = 30;
}

export async function buildStoreExcelWorkbookBuffer(
  input: StoreExcelWorkbookInput
): Promise<Buffer> {
  const { store, summary, allCustomers, allItems } = input;
  const sym = store.currency_symbol || "₹";
  const currencyFmt = `"${sym}"#,##0.00`;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = store.store_name;
  workbook.created = new Date();

  // 1. Daily Sales Report Sheet
  const salesSheet = workbook.addWorksheet("Daily Sales Report");
  styleTitleBanner(
    salesSheet,
    `${store.store_name} — Daily Sales Report (${summary.report_date})`,
    10
  );

  salesSheet.getRow(3).values = [
    "Report Date",
    summary.report_date,
    "Total Bills",
    summary.bills_count,
    "Customers Billed",
    summary.unique_customers_count,
    "Items Sold",
    summary.items_sold_count,
    "Total Revenue",
    summary.total_revenue_paise / 100,
  ];
  salesSheet.getRow(3).font = { bold: true };
  salesSheet.getCell(3, 10).numFmt = currencyFmt;

  // Item breakdown section
  salesSheet.getCell(5, 1).value = "Item-wise Sales Summary";
  salesSheet.getCell(5, 1).font = { bold: true, size: 12, color: { argb: "FF1F6E43" } };

  const itemHeaderRow = salesSheet.getRow(6);
  itemHeaderRow.values = ["Item Name", "Quantity Sold", `Revenue (${sym})`];
  styleHeaderRow(itemHeaderRow);

  let rowCursor = 7;
  for (const item of summary.item_breakdown) {
    const r = salesSheet.getRow(rowCursor++);
    r.values = [
      safeExcelText(item.item_name),
      item.quantity_sold,
      item.revenue_paise / 100,
    ];
    r.getCell(3).numFmt = currencyFmt;
  }
  if (summary.item_breakdown.length === 0) {
    salesSheet.getRow(rowCursor++).values = ["No items sold on this date.", 0, 0];
  }

  rowCursor += 1;
  salesSheet.getCell(rowCursor, 1).value = "Bill-by-Bill Line Items";
  salesSheet.getCell(rowCursor, 1).font = {
    bold: true,
    size: 12,
    color: { argb: "FF1F6E43" },
  };
  rowCursor += 1;

  const billHeader = salesSheet.getRow(rowCursor++);
  billHeader.values = [
    "Bill Number",
    "Time (IST)",
    "Customer ID",
    "Customer Name",
    "WhatsApp Phone",
    "Item Name",
    "Qty",
    `Unit Price (${sym})`,
    `Line Total (${sym})`,
    `Bill Total (${sym})`,
  ];
  styleHeaderRow(billHeader);

  for (const bill of summary.bills) {
    for (const line of bill.items) {
      const r = salesSheet.getRow(rowCursor++);
      r.values = [
        bill.bill_number,
        formatDateTimeIST(bill.created_at),
        bill.customer_code,
        safeExcelText(bill.customer_name),
        `+${bill.customer_phone}`,
        safeExcelText(line.item_name),
        line.quantity,
        line.unit_price_paise / 100,
        line.line_total_paise / 100,
        bill.total_paise / 100,
      ];
      r.getCell(8).numFmt = currencyFmt;
      r.getCell(9).numFmt = currencyFmt;
      r.getCell(10).numFmt = currencyFmt;
    }
  }

  salesSheet.columns = [
    { width: 16 },
    { width: 22 },
    { width: 15 },
    { width: 22 },
    { width: 18 },
    { width: 26 },
    { width: 10 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
  ];

  // 2. Individual Customers (Daily) Sheet
  const custDailySheet = workbook.addWorksheet("Individual Customers");
  styleTitleBanner(
    custDailySheet,
    `${store.store_name} — Individual Customer Report (${summary.report_date})`,
    8
  );
  const custDailyHeader = custDailySheet.getRow(3);
  custDailyHeader.values = [
    "Customer ID",
    "Customer Name",
    "WhatsApp Phone",
    "Bills Count",
    "Total Items",
    `Total Spent (${sym})`,
    "Bill Numbers",
    "Items Purchased",
  ];
  styleHeaderRow(custDailyHeader);

  let cdRow = 4;
  for (const cust of summary.customer_breakdown) {
    const r = custDailySheet.getRow(cdRow++);
    r.values = [
      cust.customer_code,
      safeExcelText(cust.customer_name),
      `+${cust.customer_phone}`,
      cust.bills_count,
      cust.items_count,
      cust.total_spent_paise / 100,
      cust.bill_numbers.join(", "),
      safeExcelText(cust.items_purchased),
    ];
    r.getCell(6).numFmt = currencyFmt;
  }

  custDailySheet.columns = [
    { width: 15 },
    { width: 22 },
    { width: 18 },
    { width: 13 },
    { width: 13 },
    { width: 16 },
    { width: 24 },
    { width: 38 },
  ];

  // 3. All Customers Directory Sheet
  const allCustSheet = workbook.addWorksheet("All Customers");
  styleTitleBanner(
    allCustSheet,
    `${store.store_name} — Complete Customer Directory`,
    6
  );
  const allCustHeader = allCustSheet.getRow(3);
  allCustHeader.values = [
    "Customer ID",
    "Customer Name",
    "WhatsApp Phone",
    "Total Bills",
    `Lifetime Spend (${sym})`,
    "Created At (IST)",
  ];
  styleHeaderRow(allCustHeader);

  let acRow = 4;
  for (const cust of allCustomers) {
    const r = allCustSheet.getRow(acRow++);
    r.values = [
      cust.customer_code,
      safeExcelText(cust.name),
      `+${cust.full_phone}`,
      cust.bill_count,
      cust.total_spent_paise / 100,
      formatDateTimeIST(cust.created_at),
    ];
    r.getCell(5).numFmt = currencyFmt;
  }

  allCustSheet.columns = [
    { width: 15 },
    { width: 24 },
    { width: 18 },
    { width: 13 },
    { width: 18 },
    { width: 22 },
  ];

  // 4. Grocery Catalog Sheet
  const catalogSheet = workbook.addWorksheet("Grocery Catalog");
  styleTitleBanner(
    catalogSheet,
    `${store.store_name} — Grocery Items & Prices`,
    5
  );
  const catalogHeader = catalogSheet.getRow(3);
  catalogHeader.values = [
    "Item Name",
    `Price (${sym})`,
    "Status",
    "Photo URL",
    "Updated At (IST)",
  ];
  styleHeaderRow(catalogHeader);

  let catRow = 4;
  for (const item of allItems) {
    const r = catalogSheet.getRow(catRow++);
    r.values = [
      safeExcelText(item.name),
      item.price_paise / 100,
      item.is_active ? "Active" : "Inactive",
      item.photo_url ?? "",
      formatDateTimeIST(item.updated_at),
    ];
    r.getCell(2).numFmt = currencyFmt;
  }

  catalogSheet.columns = [
    { width: 28 },
    { width: 14 },
    { width: 12 },
    { width: 46 },
    { width: 22 },
  ];

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
