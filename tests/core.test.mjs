import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import { buildStoreExcelWorkbookBuffer } from "../src/lib/excel.ts";
import {
  escapeCsvCell,
  formatCurrency,
  getISTDateString,
  getISTDayBoundsUtc,
  normalizePhone,
  rupeesInputToPaise,
} from "../src/lib/format.ts";
import {
  buildCustomerReportCsv,
  buildDailyReportSummary,
  buildSalesCsv,
} from "../src/lib/reports.ts";
import { buildWhatsAppDigitalBillText, buildWhatsAppUrl } from "../src/lib/whatsapp.ts";

test("rupeesInputToPaise and formatCurrency convert accurately", () => {
  assert.equal(rupeesInputToPaise("45"), 4500);
  assert.equal(rupeesInputToPaise("42.50"), 4250);
  assert.equal(formatCurrency(4500, "₹"), "₹45");
  assert.equal(formatCurrency(4250, "₹"), "₹42.50");
  assert.throws(() => rupeesInputToPaise(-5));
});

test("normalizePhone handles local, +91, leading 0, and rejects invalid numbers", () => {
  assert.deepEqual(normalizePhone("98765 43210", "91"), {
    countryCode: "91",
    phone: "9876543210",
    fullPhone: "919876543210",
  });
  assert.deepEqual(normalizePhone("+91 9876543210", "91"), {
    countryCode: "91",
    phone: "9876543210",
    fullPhone: "919876543210",
  });
  assert.deepEqual(normalizePhone("09876543210", "91"), {
    countryCode: "91",
    phone: "9876543210",
    fullPhone: "919876543210",
  });
  assert.throws(() => normalizePhone("12345", "91"));
});

test("IST date bounds match UTC+05:30 day range", () => {
  const { startIso, endIso } = getISTDayBoundsUtc("2026-12-30");
  assert.equal(startIso, "2026-12-29T18:30:00.000Z");
  assert.equal(endIso, "2026-12-30T18:30:00.000Z");
  assert.equal(getISTDateString(new Date("2026-12-30T15:00:00.000Z")), "2026-12-30");
});

test("WhatsApp digital bill text and URL encode cleanly", () => {
  const bill = {
    id: "b1",
    bill_number: "BILL-00001",
    customer_id: "c1",
    customer_code: "CUST-0001",
    customer_name: "Ravi Kumar",
    customer_phone: "919876543210",
    total_paise: 14500,
    item_count: 3,
    whatsapp_sent_at: null,
    created_at: "2026-12-30T12:00:00.000Z",
    items: [
      {
        id: "li1",
        bill_id: "b1",
        item_id: "i1",
        item_name: "Basmati Rice 1kg",
        unit_price_paise: 11000,
        quantity: 1,
        line_total_paise: 11000,
      },
      {
        id: "li2",
        bill_id: "b1",
        item_id: "i2",
        item_name: "Milk 500ml",
        unit_price_paise: 1750,
        quantity: 2,
        line_total_paise: 3500,
      },
    ],
  };

  const store = {
    store_name: "Fresh Harvest Grocery",
    store_phone: "+91 90000 11111",
    store_address: "Main Market Road",
    currency_symbol: "₹",
  };

  const text = buildWhatsAppDigitalBillText(bill, store);
  assert.match(text, /\*Fresh Harvest Grocery\*/);
  assert.match(text, /BILL-00001/);
  assert.match(text, /CUST-0001/);
  assert.match(text, /GRAND TOTAL: ₹145/);

  const url = buildWhatsAppUrl(bill.customer_phone, text);
  assert.ok(url.startsWith("https://wa.me/919876543210?text="));
});

test("Daily report summary and CSV prevent formula injection and aggregate customers", () => {
  const bills = [
    {
      id: "b1",
      bill_number: "BILL-00001",
      customer_id: "c1",
      customer_code: "CUST-0001",
      customer_name: "=Ravi",
      customer_phone: "919876543210",
      total_paise: 10000,
      item_count: 2,
      whatsapp_sent_at: null,
      created_at: "2026-12-30T10:00:00.000Z",
      items: [
        {
          id: "l1",
          bill_id: "b1",
          item_id: "i1",
          item_name: "Sugar 1kg",
          unit_price_paise: 5000,
          quantity: 2,
          line_total_paise: 10000,
        },
      ],
    },
  ];

  const summary = buildDailyReportSummary("2026-12-30", bills);
  assert.equal(summary.bills_count, 1);
  assert.equal(summary.total_revenue_paise, 10000);
  assert.equal(summary.customer_breakdown[0].customer_code, "CUST-0001");
  assert.equal(summary.customer_breakdown[0].items_purchased, "Sugar 1kg (2)");

  assert.equal(escapeCsvCell("=CMD()"), "'=CMD()");
  const salesCsv = buildSalesCsv(summary, "₹");
  const customerCsv = buildCustomerReportCsv(summary, "₹");
  assert.match(salesCsv, /BILL-00001/);
  assert.match(customerCsv, /'=Ravi/);
});

test("buildStoreExcelWorkbookBuffer builds a valid multi-sheet xlsx workbook", async () => {
  const store = {
    id: 1,
    store_name: "Fresh Harvest Grocery",
    store_phone: "+91 90000 11111",
    store_address: "Main Market Road",
    report_email: "venkatasaiaitha@gmail.com",
    default_country_code: "91",
    currency_symbol: "₹",
    updated_at: "2026-12-30T10:00:00.000Z",
  };
  const bills = [
    {
      id: "b1",
      bill_number: "BILL-00001",
      customer_id: "c1",
      customer_code: "CUST-0001",
      customer_name: "Ravi Kumar",
      customer_phone: "919876543210",
      total_paise: 10000,
      item_count: 2,
      whatsapp_sent_at: null,
      created_at: "2026-12-30T10:00:00.000Z",
      items: [
        {
          id: "l1",
          bill_id: "b1",
          item_id: "i1",
          item_name: "Sugar 1kg",
          unit_price_paise: 5000,
          quantity: 2,
          line_total_paise: 10000,
        },
      ],
    },
  ];
  const summary = buildDailyReportSummary("2026-12-30", bills);
  const buffer = await buildStoreExcelWorkbookBuffer({
    store,
    summary,
    allCustomers: [
      {
        id: "c1",
        customer_code: "CUST-0001",
        name: "Ravi Kumar",
        country_code: "91",
        phone: "9876543210",
        full_phone: "919876543210",
        created_at: "2026-12-30T09:50:00.000Z",
        updated_at: "2026-12-30T10:00:00.000Z",
        bill_count: 1,
        total_spent_paise: 10000,
      },
    ],
    allItems: [
      {
        id: "i1",
        name: "Sugar 1kg",
        price_paise: 5000,
        photo_url: null,
        photo_path: null,
        is_active: true,
        created_at: "2026-12-30T09:00:00.000Z",
        updated_at: "2026-12-30T09:00:00.000Z",
      },
    ],
  });

  assert.equal(buffer.subarray(0, 2).toString("utf8"), "PK");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  assert.deepEqual(
    wb.worksheets.map((s) => s.name),
    ["Daily Sales Report", "Individual Customers", "All Customers", "Grocery Catalog"]
  );
});
