"use client";

import { ArrowRight, ChevronDown, ChevronUp, ReceiptText, Search, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { formatCurrency, formatDateTimeIST } from "@/lib/format";
import type { BillWithItems, Customer } from "@/lib/types";

interface CustomersViewProps {
  customers: Customer[];
  currencySymbol: string;
  onStartBillForCustomer: (customer: Customer) => void;
  onViewBill: (bill: BillWithItems) => void;
  onError: (msg: string) => void;
}

export function CustomersView({
  customers,
  currencySymbol,
  onStartBillForCustomer,
  onViewBill,
  onError,
}: CustomersViewProps) {
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [billsByCustomer, setBillsByCustomer] = useState<Record<string, BillWithItems[]>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.customer_code.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        c.full_phone.includes(q)
    );
  }, [customers, search]);

  async function toggleHistory(customer: Customer) {
    if (expandedId === customer.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(customer.id);
    if (billsByCustomer[customer.id]) return;

    setLoadingId(customer.id);
    try {
      const res = await fetch(`/api/customers/${customer.id}/bills`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load bills.");
      }
      setBillsByCustomer((prev) => ({
        ...prev,
        [customer.id]: (data.bills ?? []) as BillWithItems[],
      }));
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not load customer bill history.");
    } finally {
      setLoadingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E3DCCB] bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#1B241E]">
            Customers &amp; Bill History
          </h2>
          <p className="text-xs text-[#5B665E]">
            Look up any Customer ID, inspect their past bills, or start a new checkout session in 1 click.
          </p>
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5B665E]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, name, or phone..."
            className="w-full rounded-xl border border-[#DCD4BE] bg-[#FAF7F2] py-2 pr-3 pl-9 text-sm text-[#1B241E] placeholder:text-[#8A948C] focus:border-[#1F6E43] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {customers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DCD4BE] bg-white p-10 text-center">
          <Users className="mx-auto h-8 w-8 text-[#8A948C]" />
          <h3 className="mt-2 text-base font-bold text-[#1B241E]">No customers yet</h3>
          <p className="mt-1 text-sm text-[#5B665E]">
            Customers are automatically saved with a sequential Customer ID (CUST-0001) when you log them in at billing.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E3DCCB] bg-white p-8 text-center text-sm text-[#5B665E]">
          No customers match &ldquo;{search}&rdquo;.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E3DCCB] bg-white shadow-xs">
          <ul className="divide-y divide-[#F3EFE6]">
            {filtered.map((cust) => {
              const isExpanded = expandedId === cust.id;
              const history = billsByCustomer[cust.id] ?? [];

              return (
                <li key={cust.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-[#E9F4ED] px-2 py-0.5 font-mono text-xs font-bold text-[#1F6E43]">
                          {cust.customer_code}
                        </span>
                        <span className="font-semibold text-[#1B241E]">{cust.name}</span>
                      </div>
                      <div className="mt-1 font-mono text-xs text-[#5B665E]">
                        +{cust.full_phone} · {cust.bill_count ?? 0} bill
                        {cust.bill_count === 1 ? "" : "s"} · Total:{" "}
                        <span className="font-semibold text-[#1B241E]">
                          {formatCurrency(cust.total_spent_paise ?? 0, currencySymbol)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void toggleHistory(cust)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCD4BE] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#1B241E] hover:bg-[#F3EFE6]"
                      >
                        <ReceiptText className="h-3.5 w-3.5" />
                        Past Bills
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onStartBillForCustomer(cust)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#1F6E43] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#185735]"
                      >
                        Start Bill
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 rounded-xl border border-[#E3DCCB] bg-[#FAF7F2] p-3">
                      {loadingId === cust.id ? (
                        <p className="text-xs text-[#5B665E]">Loading bill history...</p>
                      ) : history.length === 0 ? (
                        <p className="text-xs text-[#5B665E]">No bills recorded for this customer yet.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {history.map((bill) => (
                            <div
                              key={bill.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E3DCCB] bg-white px-3 py-2 text-xs"
                            >
                              <div>
                                <span className="font-mono font-bold text-[#1B241E]">
                                  {bill.bill_number}
                                </span>
                                <span className="mx-2 text-[#DCD4BE]">|</span>
                                <span className="text-[#5B665E]">
                                  {formatDateTimeIST(bill.created_at)}
                                </span>
                                <span className="mx-2 text-[#DCD4BE]">|</span>
                                <span className="text-[#5B665E]">
                                  {bill.item_count} item{bill.item_count === 1 ? "" : "s"}
                                </span>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="font-mono font-bold text-[#1F6E43]">
                                  {formatCurrency(bill.total_paise, currencySymbol)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onViewBill(bill)}
                                  className="cursor-pointer font-semibold text-[#1F6E43] hover:underline"
                                >
                                  View / WhatsApp
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
