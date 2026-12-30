"use client";

import {
  Check,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  Printer,
  UserPlus,
  X,
} from "lucide-react";
import { useState } from "react";
import { formatCurrency, formatDateTimeIST } from "@/lib/format";
import { generateReceiptPngBlob } from "@/lib/image-compress";
import type { BillWithItems, StoreSettings } from "@/lib/types";
import { buildWhatsAppDigitalBillText, buildWhatsAppUrl } from "@/lib/whatsapp";

interface BillReceiptModalProps {
  bill: BillWithItems | null;
  store: StoreSettings;
  popupBlockedNotice?: boolean;
  onClose: () => void;
  onSwitchCustomer?: () => void;
  onError: (msg: string) => void;
}

export function BillReceiptModal({
  bill,
  store,
  popupBlockedNotice,
  onClose,
  onSwitchCustomer,
  onError,
}: BillReceiptModalProps) {
  const [copied, setCopied] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);

  if (!bill) return null;

  const sym = store.currency_symbol || "₹";
  const whatsappText = buildWhatsAppDigitalBillText(bill, store);
  const whatsappUrl = buildWhatsAppUrl(bill.customer_phone, whatsappText);

  async function handleCopyText() {
    try {
      await navigator.clipboard.writeText(whatsappText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onError("Could not copy to clipboard.");
    }
  }

  async function handleDownloadPng() {
    if (!bill) return;
    setDownloadingPng(true);
    try {
      const blob = await generateReceiptPngBlob(bill, store);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${bill.bill_number}-${bill.customer_code}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to export receipt image.");
    } finally {
      setDownloadingPng(false);
    }
  }

  function handleMarkSent() {
    if (!bill) return;
    void fetch(`/api/bills/${bill.id}`, { method: "PATCH" }).catch(() => {});
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#1B241E]/50 p-4 backdrop-blur-[2px]">
      <div className="my-auto w-full max-w-lg rounded-2xl border border-[#E3DCCB] bg-[#FAF7F2] p-5 shadow-2xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E9F4ED] px-2.5 py-0.5 text-xs font-semibold text-[#1F6E43]">
              <Check className="h-3.5 w-3.5" />
              Bill Saved · {bill.bill_number}
            </span>
            <h2 className="mt-1 text-lg font-bold text-[#1B241E]">
              WhatsApp Digital Checkout Bill
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bill"
            className="cursor-pointer rounded-lg p-1.5 text-[#5B665E] hover:bg-[#E3DCCB]/60 hover:text-[#1B241E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {popupBlockedNotice && (
          <div className="mb-3 rounded-xl border border-[#C46D1A]/35 bg-[#FEF4E8] px-3.5 py-2.5 text-xs font-medium text-[#8C490B]">
            Your browser blocked the automatic WhatsApp popup. Click{" "}
            <strong>Open WhatsApp Bill</strong> below to open the customer&apos;s chat immediately.
          </div>
        )}

        {/* Printable Receipt Card */}
        <div
          id="printable-receipt"
          className="rounded-xl border border-[#DCD4BE] bg-white p-5 shadow-xs"
        >
          <div className="border-b border-dashed border-[#DCD4BE] pb-3 text-center">
            <h3 className="text-lg font-bold text-[#1B241E]">{store.store_name}</h3>
            {(store.store_address || store.store_phone) && (
              <p className="mt-0.5 text-xs text-[#5B665E]">
                {[store.store_address, store.store_phone].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 border-b border-dashed border-[#DCD4BE] pb-3 text-xs">
            <div>
              <div className="text-[#5B665E]">Bill No</div>
              <div className="font-mono font-bold text-[#1B241E]">{bill.bill_number}</div>
            </div>
            <div className="text-right">
              <div className="text-[#5B665E]">Date (IST)</div>
              <div className="font-medium text-[#1B241E]">
                {formatDateTimeIST(bill.created_at)}
              </div>
            </div>
            <div>
              <div className="text-[#5B665E]">Customer</div>
              <div className="font-semibold text-[#1B241E]">{bill.customer_name}</div>
            </div>
            <div className="text-right">
              <div className="text-[#5B665E]">Customer ID · Phone</div>
              <div className="font-mono font-medium text-[#1B241E]">
                {bill.customer_code} · +{bill.customer_phone}
              </div>
            </div>
          </div>

          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="border-b border-[#E3DCCB] text-[11px] font-semibold text-[#5B665E] uppercase">
                <th className="py-1.5 text-left">Item</th>
                <th className="py-1.5 text-right">Qty</th>
                <th className="py-1.5 text-right">Rate</th>
                <th className="py-1.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3EFE6]">
              {bill.items.map((line) => (
                <tr key={line.id}>
                  <td className="py-2 pr-2 font-medium text-[#1B241E]">{line.item_name}</td>
                  <td className="py-2 text-right font-mono tabular-nums text-[#5B665E]">
                    {line.quantity}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums text-[#5B665E]">
                    {formatCurrency(line.unit_price_paise, sym)}
                  </td>
                  <td className="py-2 text-right font-mono font-semibold tabular-nums text-[#1B241E]">
                    {formatCurrency(line.line_total_paise, sym)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-3 flex items-center justify-between border-t-2 border-[#1F6E43] pt-3">
            <span className="text-sm font-bold text-[#1B241E]">
              Grand Total ({bill.item_count} item{bill.item_count === 1 ? "" : "s"})
            </span>
            <span className="font-mono text-xl font-bold tabular-nums text-[#1F6E43]">
              {formatCurrency(bill.total_paise, sym)}
            </span>
          </div>

          <p className="mt-3 text-center text-[11px] text-[#5B665E]">
            Thank you for shopping with us!
          </p>
        </div>

        {/* Primary WhatsApp & Receipt Actions */}
        <div className="mt-4 space-y-2.5">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleMarkSent}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1F6E43] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#185735]"
          >
            <MessageCircle className="h-4 w-4" />
            Open WhatsApp Bill (+{bill.customer_phone})
            <ExternalLink className="h-3.5 w-3.5 opacity-80" />
          </a>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => void handleCopyText()}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#DCD4BE] bg-white px-3 py-2 text-xs font-semibold text-[#1B241E] hover:border-[#1F6E43]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#1F6E43]" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied!" : "Copy Text"}
            </button>

            <button
              type="button"
              disabled={downloadingPng}
              onClick={() => void handleDownloadPng()}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#DCD4BE] bg-white px-3 py-2 text-xs font-semibold text-[#1B241E] hover:border-[#1F6E43] disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              {downloadingPng ? "Saving..." : "PNG Image"}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#DCD4BE] bg-white px-3 py-2 text-xs font-semibold text-[#1B241E] hover:border-[#1F6E43]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Bill
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            {onSwitchCustomer && (
              <button
                type="button"
                onClick={onSwitchCustomer}
                className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#DCD4BE] bg-[#F3EFE6] px-3 py-2.5 text-xs font-semibold text-[#1B241E] hover:bg-[#E8E2D4]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Next Customer
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex-1 cursor-pointer rounded-xl border border-[#DCD4BE] bg-white px-3 py-2.5 text-xs font-semibold text-[#5B665E] hover:bg-[#F3EFE6] hover:text-[#1B241E]"
            >
              New Bill (Same Customer)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
