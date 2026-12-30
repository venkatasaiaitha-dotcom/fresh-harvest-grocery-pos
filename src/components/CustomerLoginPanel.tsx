"use client";

import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Phone,
  Plus,
  ReceiptText,
  Search,
  User,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { formatCurrency, formatDateTimeIST } from "@/lib/format";
import type { BillWithItems, Customer } from "@/lib/types";

interface CustomerLoginPanelProps {
  customers: Customer[];
  defaultCountryCode: string;
  currencySymbol: string;
  onLoginSuccess: (customer: Customer, isReturning: boolean) => void;
  onViewBill: (bill: BillWithItems) => void;
  onError: (message: string) => void;
}

export function CustomerLoginPanel({
  customers,
  defaultCountryCode,
  currencySymbol,
  onLoginSuccess,
  onViewBill,
  onError,
}: CustomerLoginPanelProps) {
  const [search, setSearch] = useState("");
  const [showNewForm, setShowNewForm] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [countryCode, setCountryCode] = useState(defaultCountryCode || "91");
  const [submitting, setSubmitting] = useState(false);
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [showCodeEdit, setShowCodeEdit] = useState(false);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [billsByCustomer, setBillsByCustomer] = useState<Record<string, BillWithItems[]>>({});
  const [loadingBillsId, setLoadingBillsId] = useState<string | null>(null);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = search.replace(/\D/g, "");
    if (!q) return customers;
    return customers.filter((c) => {
      const matchesName = c.name.toLowerCase().includes(q);
      const matchesCode = c.customer_code.toLowerCase().includes(q);
      const matchesPhone = qDigits
        ? c.phone.includes(qDigits) || c.full_phone.includes(qDigits)
        : false;
      return matchesName || matchesCode || matchesPhone;
    });
  }, [customers, search]);

  async function submitCustomer(
    customerName: string,
    customerPhone: string,
    code: string,
    existingId?: string
  ) {
    setSubmitting(true);
    if (existingId) setSelectingId(existingId);
    try {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: customerName,
          phone: customerPhone,
          countryCode: code,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not open customer billing.");
      }
      onLoginSuccess(data.customer as Customer, Boolean(data.isReturning));
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to select customer.");
    } finally {
      setSubmitting(false);
      setSelectingId(null);
    }
  }

  function handleSelectCustomer(customer: Customer) {
    if (submitting) return;
    onLoginSuccess(customer, true);
  }

  async function togglePastBills(e: React.MouseEvent, customer: Customer) {
    e.stopPropagation();
    if (expandedId === customer.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(customer.id);
    if (billsByCustomer[customer.id]) return;

    setLoadingBillsId(customer.id);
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
      onError(err instanceof Error ? err.message : "Could not load past bills.");
    } finally {
      setLoadingBillsId(null);
    }
  }

  function openNewCustomerWithSearchPrefill() {
    const trimmed = search.trim();
    const digitsOnly = trimmed.replace(/\D/g, "");
    if (digitsOnly.length >= 4 && digitsOnly.length === trimmed.replace(/[\s+\-()]/g, "").length) {
      setPhone(digitsOnly);
      setName("");
    } else if (trimmed) {
      setName(trimmed);
      setPhone("");
    }
    setShowNewForm(true);
  }

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      onError("Please enter the customer's name.");
      return;
    }
    if (!phone.trim()) {
      onError("Please enter the customer's WhatsApp phone number.");
      return;
    }
    void submitCustomer(name.trim(), phone.trim(), countryCode);
  }

  const shouldShowCreateForm = showNewForm || customers.length === 0;

  return (
    <div className="mx-auto max-w-5xl space-y-5 py-2 sm:py-4">
      {/* Top Bar: Customer List Header + Search + New Customer Toggle */}
      <section className="rounded-2xl border border-[#E3DCCB] bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E9F4ED] px-2.5 py-0.5 text-xs font-semibold text-[#1F6E43]">
                <Users className="h-3.5 w-3.5" />
                {customers.length} Customer{customers.length === 1 ? "" : "s"}
              </span>
              <span className="text-xs font-medium text-[#5B665E]">
                Click any customer to open items &amp; checkout
              </span>
            </div>
            <h1 className="mt-1.5 text-xl font-bold tracking-tight text-[#1B241E] sm:text-2xl">
              Customer List
            </h1>
          </div>

          <div className="flex flex-1 flex-wrap items-center justify-end gap-2.5 sm:max-w-md">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5B665E]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer name, phone, or ID..."
                className="w-full rounded-xl border border-[#DCD4BE] bg-[#FAF7F2] py-2.5 pr-8 pl-9 text-sm text-[#1B241E] placeholder:text-[#8A948C] focus:border-[#1F6E43] focus:bg-white focus:ring-2 focus:ring-[#1F6E43]/15 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch("")}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-0.5 text-[#8A948C] hover:text-[#1B241E]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {customers.length > 0 && (
              <button
                type="button"
                onClick={() => setShowNewForm((prev) => !prev)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-xs transition ${
                  showNewForm
                    ? "border border-[#DCD4BE] bg-[#F3EFE6] text-[#1B241E] hover:bg-[#E8E2D4]"
                    : "bg-[#1F6E43] text-white hover:bg-[#185735]"
                }`}
              >
                {showNewForm ? (
                  <>
                    <X className="h-4 w-4" />
                    Close Form
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    New Customer
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Collapsible / First-Time New Customer Form */}
        {shouldShowCreateForm && (
          <form
            onSubmit={handleCreateSubmit}
            className="mt-4 rounded-2xl border border-[#1F6E43]/25 bg-[#FAF7F2] p-4 sm:p-5"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#1B241E]">
                  <Plus className="h-4 w-4 text-[#1F6E43]" />
                  {customers.length === 0
                    ? "Create Your First Customer & Start Billing"
                    : "Add New Customer (or Log In by Phone)"}
                </h2>
                <p className="text-xs text-[#5B665E]">
                  Generates a sequential Customer ID (like CUST-0001) and opens the items list &amp; checkout right away.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCodeEdit((v) => !v)}
                className="shrink-0 cursor-pointer text-xs font-semibold text-[#1F6E43] hover:underline"
              >
                {showCodeEdit ? "Hide country code" : `Code: +${countryCode}`}
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <div className="relative">
                <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5B665E]" />
                <input
                  id="customer-name-input"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Customer Name (e.g. Ravi Kumar)"
                  className="w-full rounded-xl border border-[#DCD4BE] bg-white py-2.5 pr-3 pl-9 text-sm text-[#1B241E] placeholder:text-[#8A948C] focus:border-[#1F6E43] focus:outline-none"
                />
              </div>

              <div className="flex gap-2">
                {showCodeEdit ? (
                  <div className="relative w-20 shrink-0">
                    <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 font-mono text-xs text-[#5B665E]">
                      +
                    </span>
                    <input
                      type="text"
                      aria-label="Country Code"
                      value={countryCode}
                      onChange={(e) =>
                        setCountryCode(e.target.value.replace(/\D/g, "").slice(0, 4))
                      }
                      className="w-full rounded-xl border border-[#DCD4BE] bg-white py-2.5 pr-2 pl-5 font-mono text-sm text-[#1B241E] focus:border-[#1F6E43] focus:outline-none"
                    />
                  </div>
                ) : (
                  <div className="flex shrink-0 items-center rounded-xl border border-[#DCD4BE] bg-[#F3EFE6] px-3 font-mono text-xs font-semibold text-[#1B241E]">
                    +{countryCode}
                  </div>
                )}

                <div className="relative flex-1">
                  <Phone className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5B665E]" />
                  <input
                    id="customer-phone-input"
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="WhatsApp Phone (98765 43210)"
                    className="w-full rounded-xl border border-[#DCD4BE] bg-white py-2.5 pr-3 pl-9 font-mono text-sm text-[#1B241E] placeholder:font-sans placeholder:text-[#8A948C] focus:border-[#1F6E43] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#1F6E43] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#185735] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Saving..." : "Save & Open Items"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Primary Clickable List of Customers */}
      {customers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DCD4BE] bg-white p-10 text-center">
          <Users className="mx-auto h-9 w-9 text-[#8A948C]" />
          <h2 className="mt-3 text-base font-bold text-[#1B241E]">No customers saved yet</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#5B665E]">
            Add your first customer above. Once saved, your customer list appears right here when you open the app—click any customer to open the items list and checkout.
          </p>
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="rounded-2xl border border-[#E3DCCB] bg-white p-8 text-center">
          <p className="text-sm font-medium text-[#1B241E]">
            No customer matches &ldquo;{search}&rdquo;.
          </p>
          <button
            type="button"
            onClick={openNewCustomerWithSearchPrefill}
            className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#1F6E43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#185735]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Add &ldquo;{search.trim()}&rdquo; as New Customer
          </button>
        </div>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-[#E3DCCB] bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-[#E3DCCB] bg-[#F3EFE6]/70 px-4 py-2.5 text-xs font-semibold tracking-wide text-[#5B665E] uppercase">
            <span>Customer ({filteredCustomers.length})</span>
            <span>Bills &amp; Select</span>
          </div>

          <ul className="divide-y divide-[#F3EFE6]">
            {filteredCustomers.map((cust) => {
              const isExpanded = expandedId === cust.id;
              const history = billsByCustomer[cust.id] ?? [];
              const isSelecting = selectingId === cust.id;

              return (
                <li key={cust.id} className="transition hover:bg-[#FAF7F2]">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectCustomer(cust)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleSelectCustomer(cust);
                      }
                    }}
                    className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[#E9F4ED] px-2 py-0.5 font-mono text-xs font-bold text-[#1F6E43]">
                          {cust.customer_code}
                        </span>
                        <span className="truncate text-sm font-bold text-[#1B241E] sm:text-base">
                          {cust.name}
                        </span>
                      </div>
                      <div className="mt-1 font-mono text-xs text-[#5B665E]">
                        +{cust.full_phone}
                        <span className="mx-1.5 text-[#DCD4BE]">·</span>
                        {cust.bill_count ?? 0} bill{cust.bill_count === 1 ? "" : "s"}
                        <span className="mx-1.5 text-[#DCD4BE]">·</span>
                        <span className="font-semibold text-[#1B241E]">
                          {formatCurrency(cust.total_spent_paise ?? 0, currencySymbol)}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => void togglePastBills(e, cust)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#DCD4BE] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#5B665E] hover:border-[#1F6E43] hover:text-[#1B241E]"
                      >
                        <ReceiptText className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Past Bills</span>
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#1F6E43] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs">
                        {isSelecting ? "Opening..." : "Items & Checkout"}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>

                  {isExpanded && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="border-t border-[#F3EFE6] bg-[#FAF7F2] px-4 py-3"
                    >
                      {loadingBillsId === cust.id ? (
                        <p className="text-xs text-[#5B665E]">Loading past bills...</p>
                      ) : history.length === 0 ? (
                        <p className="text-xs text-[#5B665E]">
                          No bills recorded for {cust.name} yet. Click the customer row above to create their first bill.
                        </p>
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
        </section>
      )}
    </div>
  );
}
