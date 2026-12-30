import { formatCurrency, formatDateTimeIST } from "./format.ts";
import type { BillWithItems, StoreSettings } from "./types.ts";

export function buildWhatsAppDigitalBillText(
  bill: BillWithItems,
  store: Pick<StoreSettings, "store_name" | "store_phone" | "store_address" | "currency_symbol">
): string {
  const symbol = store.currency_symbol || "₹";
  const lines: string[] = [];

  lines.push(`*${store.store_name}*`);
  if (store.store_address) {
    lines.push(store.store_address);
  }
  if (store.store_phone) {
    lines.push(`Store Phone: ${store.store_phone}`);
  }
  lines.push("--------------------------------");
  lines.push(`*DIGITAL BILL: ${bill.bill_number}*`);
  lines.push(`Date: ${formatDateTimeIST(bill.created_at)}`);
  lines.push(`Customer ID: ${bill.customer_code}`);
  lines.push(`Customer: ${bill.customer_name}`);
  lines.push(`Phone: +${bill.customer_phone}`);
  lines.push("--------------------------------");
  lines.push("*Items:*");

  bill.items.forEach((item, idx) => {
    const unit = formatCurrency(item.unit_price_paise, symbol);
    const total = formatCurrency(item.line_total_paise, symbol);
    lines.push(`${idx + 1}. ${item.item_name}`);
    lines.push(`   ${item.quantity} × ${unit} = *${total}*`);
  });

  lines.push("--------------------------------");
  lines.push(`Total Items: ${bill.item_count}`);
  lines.push(`*GRAND TOTAL: ${formatCurrency(bill.total_paise, symbol)}*`);
  lines.push("--------------------------------");
  lines.push("Thank you for shopping with us!");

  return lines.join("\n");
}

export function buildWhatsAppUrl(fullPhoneDigits: string, messageText: string): string {
  const cleanDigits = fullPhoneDigits.replace(/\D/g, "");
  return `https://wa.me/${cleanDigits}?text=${encodeURIComponent(messageText)}`;
}
