"use client";

import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ImageOff,
  LogOut,
  MessageCircle,
  Minus,
  Package,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Settings,
  ShoppingBasket,
  Sprout,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatCurrency } from "@/lib/format";
import type { BillWithItems, Customer, GroceryItem, StoreSettings } from "@/lib/types";
import { BillReceiptModal } from "./BillReceiptModal";
import { CatalogManager } from "./CatalogManager";
import { CustomerLoginPanel } from "./CustomerLoginPanel";
import { CustomersView } from "./CustomersView";
import { ItemEditorModal } from "./ItemEditorModal";
import { ReportsBackupView } from "./ReportsBackupView";
import { StoreSettingsView } from "./StoreSettingsView";

type TabId = "pos" | "catalog" | "customers" | "reports" | "settings";

const DEFAULT_STORE: StoreSettings = {
  id: 1,
  store_name: "Fresh Harvest Grocery",
  store_phone: "",
  store_address: "",
  report_email: "venkatasaiaitha@gmail.com",
  default_country_code: "91",
  currency_symbol: "₹",
  updated_at: new Date().toISOString(),
};

export function StoreApp() {
  const [activeTab, setActiveTab] = useState<TabId>("pos");
  const [loading, setLoading] = useState(true);
  const [setupWarning, setSetupWarning] = useState<string | null>(null);

  const [store, setStore] = useState<StoreSettings>(DEFAULT_STORE);
  const [emailStatus, setEmailStatus] = useState<{
    configured: boolean;
    provider: "smtp" | "resend" | null;
  }>({ configured: false, provider: null });

  const [items, setItems] = useState<GroceryItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [activeCustomer, setActiveCustomer] = useState<Customer | null>(null);
  const [cartQuantities, setCartQuantities] = useState<Record<string, number>>({});
  const [posSearch, setPosSearch] = useState("");

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<GroceryItem | null>(null);

  const [checkingOut, setCheckingOut] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<BillWithItems | null>(null);
  const [popupBlocked, setPopupBlocked] = useState(false);

  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const showToast = useCallback((type: "success" | "error", text: string) => {
    setToast({ type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const applyLoadedPayload = useCallback(
    (payload: {
      setupWarning: string | null;
      store?: StoreSettings;
      email?: { configured: boolean; provider: "smtp" | "resend" | null };
      items?: GroceryItem[];
      customers?: Customer[];
    }) => {
      setSetupWarning(payload.setupWarning);
      if (payload.setupWarning) return;
      if (payload.store) setStore(payload.store);
      if (payload.email) setEmailStatus(payload.email);
      if (payload.items) setItems(payload.items);
      if (payload.customers) {
        setCustomers(payload.customers);
      }
    },
    []
  );

  const fetchStoreSnapshot = useCallback(async () => {
    const healthRes = await fetch("/api/health");
    const healthData = await healthRes.json();

    if (!healthData.supabaseConfigured || !healthData.dbReachable) {
      return {
        setupWarning:
          healthData.message ||
          "Database is not connected yet. Connect Supabase environment variables and apply migration SQL.",
      };
    }

    const [settingsRes, itemsRes, customersRes] = await Promise.all([
      fetch("/api/settings"),
      fetch("/api/items"),
      fetch("/api/customers"),
    ]);

    const settingsJson = await settingsRes.json();
    const itemsJson = await itemsRes.json();
    const customersJson = await customersRes.json();

    return {
      setupWarning: null,
      store: settingsRes.ok ? (settingsJson.settings as StoreSettings) : undefined,
      email: settingsRes.ok ? settingsJson.email : undefined,
      items: itemsRes.ok ? ((itemsJson.items ?? []) as GroceryItem[]) : undefined,
      customers: customersRes.ok
        ? ((customersJson.customers ?? []) as Customer[])
        : undefined,
    };
  }, []);

  const loadAllStoreData = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await fetchStoreSnapshot();
      applyLoadedPayload(payload);
    } catch (err) {
      setSetupWarning(
        err instanceof Error ? err.message : "Could not connect to store backend."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchStoreSnapshot, applyLoadedPayload]);

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((res) => res.json())
      .then(async (healthData) => {
        if (!active) return;
        if (!healthData.supabaseConfigured || !healthData.dbReachable) {
          applyLoadedPayload({
            setupWarning:
              healthData.message ||
              "Database is not connected yet. Connect Supabase environment variables and apply migration SQL.",
          });
          return;
        }
        const [settingsRes, itemsRes, customersRes] = await Promise.all([
          fetch("/api/settings"),
          fetch("/api/items"),
          fetch("/api/customers"),
        ]);
        const [settingsJson, itemsJson, customersJson] = await Promise.all([
          settingsRes.json(),
          itemsRes.json(),
          customersRes.json(),
        ]);
        if (!active) return;
        applyLoadedPayload({
          setupWarning: null,
          store: settingsRes.ok ? (settingsJson.settings as StoreSettings) : undefined,
          email: settingsRes.ok ? settingsJson.email : undefined,
          items: itemsRes.ok ? ((itemsJson.items ?? []) as GroceryItem[]) : undefined,
          customers: customersRes.ok
            ? ((customersJson.customers ?? []) as Customer[])
            : undefined,
        });
      })
      .catch((err) => {
        if (!active) return;
        setSetupWarning(
          err instanceof Error ? err.message : "Could not connect to store backend."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyLoadedPayload]);

  const sym = store.currency_symbol || "₹";

  const filteredPosItems = useMemo(() => {
    const q = posSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, posSearch]);

  const itemById = useMemo(() => {
    const map = new Map<string, GroceryItem>();
    for (const item of items) {
      map.set(item.id, item);
    }
    return map;
  }, [items]);

  const cartLines = useMemo(() => {
    const lines: Array<{ item: GroceryItem; quantity: number; lineTotalPaise: number }> = [];
    for (const [itemId, qty] of Object.entries(cartQuantities)) {
      if (qty <= 0) continue;
      const item = itemById.get(itemId);
      if (!item) continue;
      lines.push({
        item,
        quantity: qty,
        lineTotalPaise: item.price_paise * qty,
      });
    }
    return lines;
  }, [cartQuantities, itemById]);

  const cartTotalCount = useMemo(
    () => cartLines.reduce((sum, l) => sum + l.quantity, 0),
    [cartLines]
  );

  const cartTotalPaise = useMemo(
    () => cartLines.reduce((sum, l) => sum + l.lineTotalPaise, 0),
    [cartLines]
  );

  function addItemToCart(itemId: string) {
    setCartQuantities((prev) => ({
      ...prev,
      [itemId]: (prev[itemId] ?? 0) + 1,
    }));
  }

  function updateCartQuantity(itemId: string, delta: number) {
    setCartQuantities((prev) => {
      const nextQty = (prev[itemId] ?? 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: nextQty };
    });
  }

  function removeCartItem(itemId: string) {
    setCartQuantities((prev) => {
      const copy = { ...prev };
      delete copy[itemId];
      return copy;
    });
  }

  function handleCustomerLogin(customer: Customer, isReturning: boolean) {
    setActiveCustomer(customer);
    setCartQuantities({});
    setCustomers((prev) => {
      const exists = prev.some((c) => c.id === customer.id);
      if (exists) {
        return prev.map((c) => (c.id === customer.id ? { ...c, ...customer } : c));
      }
      return [customer, ...prev];
    });
    setActiveTab("pos");
    showToast(
      "success",
      isReturning
        ? `Selected ${customer.name} (${customer.customer_code})`
        : `Created & selected Customer ${customer.customer_code}`
    );
  }

  function handleSwitchCustomer() {
    setActiveCustomer(null);
    setCartQuantities({});
    setActiveReceipt(null);
    setActiveTab("pos");
  }

  async function handleCheckout(openWhatsAppImmediately: boolean) {
    if (!activeCustomer) {
      showToast("error", "Please log in with a Customer ID first.");
      return;
    }
    if (cartLines.length === 0) {
      showToast("error", "Click at least one item to add it to the bill.");
      return;
    }

    // Synchronously open a blank tab before await fetch so popup blockers do not block WhatsApp redirect
    let waWindow: Window | null = null;
    let wasBlocked = false;
    if (openWhatsAppImmediately) {
      waWindow = window.open("", "_blank");
      if (!waWindow) {
        wasBlocked = true;
      }
    }

    setCheckingOut(true);
    try {
      const res = await fetch("/api/bills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: activeCustomer.id,
          items: cartLines.map((l) => ({
            itemId: l.item.id,
            quantity: l.quantity,
          })),
          markWhatsappTriggered: openWhatsAppImmediately && !wasBlocked,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (waWindow && !waWindow.closed) waWindow.close();
        throw new Error(data.error || "Checkout failed.");
      }

      const savedBill = data.bill as BillWithItems;
      const waUrl = data.whatsappUrl as string;

      if (openWhatsAppImmediately && waWindow && !waWindow.closed) {
        waWindow.location.href = waUrl;
      }

      setPopupBlocked(openWhatsAppImmediately && wasBlocked);
      setActiveReceipt(savedBill);
      setCartQuantities({});

      // Update customer summary counters locally
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === activeCustomer.id
            ? {
                ...c,
                bill_count: (c.bill_count ?? 0) + 1,
                total_spent_paise: (c.total_spent_paise ?? 0) + savedBill.total_paise,
              }
            : c
        )
      );

      showToast("success", `Bill ${savedBill.bill_number} created!`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Could not generate bill.");
    } finally {
      setCheckingOut(false);
    }
  }

  function handleItemSaved(saved: GroceryItem, isNew: boolean) {
    setItems((prev) => {
      const next = isNew
        ? [...prev, saved]
        : prev.map((it) => (it.id === saved.id ? saved : it));
      return next.sort((a, b) => a.name.localeCompare(b.name));
    });
    showToast(
      "success",
      isNew ? `Added "${saved.name}" to store catalog.` : `Updated "${saved.name}".`
    );
  }

  function handleItemDeleted(id: string) {
    setItems((prev) => prev.filter((it) => it.id !== id));
    removeCartItem(id);
  }

  const navItems: Array<{ id: TabId; label: string; icon: typeof ShoppingBasket }> = [
    { id: "pos", label: "Billing POS", icon: ShoppingBasket },
    { id: "catalog", label: "Items & Photos", icon: Package },
    { id: "customers", label: "Customers", icon: Users },
    { id: "reports", label: "Reports & Backup", icon: BarChart3 },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1B241E]">
      {/* Sticky Fresh Harvest Header */}
      <header className="sticky top-0 z-30 border-b border-[#E3DCCB] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1F6E43] text-white shadow-xs">
              <Sprout className="h-5 w-5" />
            </div>
            <div>
              <div className="text-base font-bold leading-tight text-[#1B241E]">
                {store.store_name}
              </div>
              <div className="text-[11px] font-medium text-[#5B665E]">
                POS &amp; WhatsApp Digital Billing
              </div>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E3DCCB] bg-[#FAF7F2] p-1">
            {navItems.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                    isActive
                      ? "bg-[#1F6E43] text-white shadow-xs"
                      : "text-[#5B665E] hover:bg-[#F3EFE6] hover:text-[#1B241E]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {activeCustomer && (
            <button
              type="button"
              onClick={handleSwitchCustomer}
              title="Back to Customer List"
              className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#1F6E43]/25 bg-[#E9F4ED] px-3 py-1.5 text-xs transition hover:bg-[#D8EDE0]"
            >
              <span className="font-mono font-bold text-[#1F6E43]">
                {activeCustomer.customer_code}
              </span>
              <span className="max-w-28 truncate font-semibold text-[#1B241E]">
                {activeCustomer.name}
              </span>
              <span className="text-[#5B665E]">· All Customers</span>
              <LogOut className="h-3.5 w-3.5 text-[#1F6E43]" />
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        {setupWarning && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C46D1A]/40 bg-[#FEF4E8] px-4 py-3 text-sm text-[#703B09]">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0 text-[#C46D1A]" />
              <div>
                <strong>Cloud Setup Needed:</strong> {setupWarning}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadAllStoreData()}
              className="cursor-pointer rounded-lg border border-[#C46D1A]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#703B09] hover:bg-[#FAF7F2]"
            >
              Retry Connection
            </button>
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-[#E3DCCB] bg-white p-12 text-center text-sm text-[#5B665E]">
            Loading your grocery store...
          </div>
        ) : activeTab === "pos" ? (
          !activeCustomer ? (
            <CustomerLoginPanel
              customers={customers}
              defaultCountryCode={store.default_country_code}
              currencySymbol={sym}
              onLoginSuccess={handleCustomerLogin}
              onViewBill={(bill) => {
                setPopupBlocked(false);
                setActiveReceipt(bill);
              }}
              onError={(msg) => showToast("error", msg)}
            />
          ) : (
            <div className="grid gap-5 lg:grid-cols-[1.25fr_0.95fr]">
              {/* Left: Compact List Rows with Small Square Photos */}
              <section className="flex flex-col rounded-2xl border border-[#E3DCCB] bg-white shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#E3DCCB] p-3.5 sm:p-4">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5B665E]" />
                    <input
                      type="text"
                      value={posSearch}
                      onChange={(e) => setPosSearch(e.target.value)}
                      placeholder="Search items to click & add..."
                      className="w-full rounded-xl border border-[#DCD4BE] bg-[#FAF7F2] py-2 pr-3 pl-9 text-sm text-[#1B241E] placeholder:text-[#8A948C] focus:border-[#1F6E43] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingItem(null);
                      setEditorOpen(true);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#1F6E43] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#185735] sm:text-sm"
                  >
                    <Plus className="h-4 w-4" />
                    Add Item
                  </button>
                </div>

                {items.length === 0 ? (
                  <div className="p-10 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#E9F4ED] text-[#1F6E43]">
                      <Package className="h-6 w-6" />
                    </div>
                    <h3 className="mt-3 text-base font-bold text-[#1B241E]">
                      No items in your store yet
                    </h3>
                    <p className="mx-auto mt-1 max-w-sm text-sm text-[#5B665E]">
                      Add your first grocery item with its price and photo, then click any row to build {activeCustomer.name}&apos;s bill in one tap.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(null);
                        setEditorOpen(true);
                      }}
                      className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#1F6E43] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#185735]"
                    >
                      <Plus className="h-4 w-4" />
                      Add First Item
                    </button>
                  </div>
                ) : filteredPosItems.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#5B665E]">
                    No items match &ldquo;{posSearch}&rdquo;.
                  </div>
                ) : (
                  <div className="divide-y divide-[#F3EFE6]">
                    {filteredPosItems.map((item) => {
                      const inCartQty = cartQuantities[item.id] ?? 0;

                      return (
                        <div
                          key={item.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => addItemToCart(item.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              addItemToCart(item.id);
                            }
                          }}
                          className={`group flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2 transition select-none ${
                            inCartQty > 0
                              ? "bg-[#E9F4ED]/65 hover:bg-[#E9F4ED]"
                              : "hover:bg-[#FAF7F2]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {item.photo_url ? (
                              <img
                                src={item.photo_url}
                                alt={item.name}
                                className="h-11 w-11 shrink-0 rounded-lg border border-[#E3DCCB] object-cover"
                              />
                            ) : (
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#E3DCCB] bg-[#F3EFE6] text-[#8A948C]">
                                <ImageOff className="h-4 w-4" />
                              </div>
                            )}

                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-sm font-semibold text-[#1B241E]">
                                  {item.name}
                                </span>
                                {inCartQty > 0 && (
                                  <span className="shrink-0 rounded-full bg-[#1F6E43] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                                    ×{inCartQty}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#5B665E]">
                                Click row to add +1 to bill
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <span className="font-mono text-sm font-bold tabular-nums text-[#1F6E43]">
                              {formatCurrency(item.price_paise, sym)}
                            </span>
                            <button
                              type="button"
                              title="Edit item price or photo"
                              aria-label={`Edit ${item.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingItem(item);
                                setEditorOpen(true);
                              }}
                              className="cursor-pointer rounded-lg border border-transparent p-1.5 text-[#5B665E] hover:border-[#DCD4BE] hover:bg-white hover:text-[#1B241E]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Right: Sticky Customer Bill & One-Click Checkout */}
              <aside className="lg:sticky lg:top-20 lg:self-start">
                <div className="rounded-2xl border border-[#E3DCCB] bg-white p-4 shadow-sm sm:p-5">
                  <div className="flex items-start justify-between gap-3 border-b border-[#E3DCCB] pb-3.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-[#E9F4ED] px-2 py-0.5 font-mono text-xs font-bold text-[#1F6E43]">
                          {activeCustomer.customer_code}
                        </span>
                        <span className="truncate text-base font-bold text-[#1B241E]">
                          {activeCustomer.name}
                        </span>
                      </div>
                      <div className="mt-1 font-mono text-xs text-[#5B665E]">
                        WhatsApp: +{activeCustomer.full_phone}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleSwitchCustomer}
                      className="shrink-0 cursor-pointer rounded-lg border border-[#DCD4BE] bg-[#FAF7F2] px-2.5 py-1.5 text-xs font-semibold text-[#1B241E] hover:bg-[#F3EFE6]"
                    >
                      ← All Customers
                    </button>
                  </div>

                  {/* Active Cart Lines */}
                  <div className="mt-3">
                    {cartLines.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#DCD4BE] bg-[#FAF7F2] px-4 py-8 text-center">
                        <ShoppingBasket className="mx-auto h-7 w-7 text-[#8A948C]" />
                        <p className="mt-2 text-sm font-medium text-[#1B241E]">
                          Bill is empty
                        </p>
                        <p className="mt-0.5 text-xs text-[#5B665E]">
                          Click any grocery item row on the left to add it here.
                        </p>
                      </div>
                    ) : (
                      <div className="max-h-[340px] divide-y divide-[#F3EFE6] overflow-y-auto pr-1">
                        {cartLines.map(({ item, quantity, lineTotalPaise }) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 py-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-semibold text-[#1B241E]">
                                {item.name}
                              </div>
                              <div className="font-mono text-xs text-[#5B665E]">
                                {formatCurrency(item.price_paise, sym)} each
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                aria-label={`Decrease ${item.name}`}
                                onClick={() => updateCartQuantity(item.id, -1)}
                                className="cursor-pointer rounded-lg border border-[#DCD4BE] bg-[#FAF7F2] p-1 text-[#1B241E] hover:bg-[#F3EFE6]"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-7 text-center font-mono text-sm font-bold tabular-nums">
                                {quantity}
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase ${item.name}`}
                                onClick={() => updateCartQuantity(item.id, 1)}
                                className="cursor-pointer rounded-lg border border-[#DCD4BE] bg-[#FAF7F2] p-1 text-[#1B241E] hover:bg-[#F3EFE6]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="w-20 text-right font-mono text-sm font-bold tabular-nums text-[#1B241E]">
                              {formatCurrency(lineTotalPaise, sym)}
                            </div>

                            <button
                              type="button"
                              aria-label={`Remove ${item.name}`}
                              onClick={() => removeCartItem(item.id)}
                              className="cursor-pointer rounded-lg p-1 text-[#8A948C] hover:bg-[#FEF2F1] hover:text-[#B83227]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Grand Total & 1-Click Checkout */}
                  <div className="mt-4 border-t border-[#E3DCCB] pt-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#5B665E]">
                        Total ({cartTotalCount} item{cartTotalCount === 1 ? "" : "s"})
                      </span>
                      <span className="font-mono text-2xl font-bold tabular-nums text-[#1F6E43]">
                        {formatCurrency(cartTotalPaise, sym)}
                      </span>
                    </div>

                    <div className="mt-4 space-y-2">
                      <button
                        type="button"
                        disabled={checkingOut || cartLines.length === 0}
                        onClick={() => void handleCheckout(true)}
                        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1F6E43] px-4 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#185735] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <MessageCircle className="h-4 w-4" />
                        {checkingOut
                          ? "Generating Bill..."
                          : "Checkout & Open WhatsApp Bill"}
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={checkingOut || cartLines.length === 0}
                          onClick={() => void handleCheckout(false)}
                          className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#DCD4BE] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-[#1B241E] hover:bg-[#F3EFE6] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <ReceiptText className="h-3.5 w-3.5" />
                          Proceed to Bill Only
                        </button>

                        {cartLines.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setCartQuantities({})}
                            className="cursor-pointer rounded-xl border border-[#DCD4BE] bg-white px-3 py-2 text-xs font-semibold text-[#B83227] hover:bg-[#FEF2F1]"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </aside>
            </div>
          )
        ) : activeTab === "catalog" ? (
          <CatalogManager
            items={items}
            currencySymbol={sym}
            onAddNew={() => {
              setEditingItem(null);
              setEditorOpen(true);
            }}
            onEditItem={(item) => {
              setEditingItem(item);
              setEditorOpen(true);
            }}
            onItemUpdated={(updated) => handleItemSaved(updated, false)}
            onItemDeleted={handleItemDeleted}
            onSuccess={(msg) => showToast("success", msg)}
            onError={(msg) => showToast("error", msg)}
          />
        ) : activeTab === "customers" ? (
          <CustomersView
            customers={customers}
            currencySymbol={sym}
            onStartBillForCustomer={(customer) => {
              setActiveCustomer(customer);
              setCartQuantities({});
              setActiveTab("pos");
              showToast(
                "success",
                `Active Customer: ${customer.name} (${customer.customer_code})`
              );
            }}
            onViewBill={(bill) => {
              setPopupBlocked(false);
              setActiveReceipt(bill);
            }}
            onError={(msg) => showToast("error", msg)}
          />
        ) : activeTab === "reports" ? (
          <ReportsBackupView
            store={store}
            onDataRestored={loadAllStoreData}
            onSuccess={(msg) => showToast("success", msg)}
            onError={(msg) => showToast("error", msg)}
          />
        ) : (
          <StoreSettingsView
            key={store.updated_at}
            settings={store}
            emailConfigured={emailStatus.configured}
            emailProvider={emailStatus.provider}
            onSettingsSaved={(updated) => setStore(updated)}
            onSuccess={(msg) => showToast("success", msg)}
            onError={(msg) => showToast("error", msg)}
          />
        )}
      </main>

      {/* Modals */}
      <ItemEditorModal
        open={editorOpen}
        editingItem={editingItem}
        currencySymbol={sym}
        onClose={() => {
          setEditorOpen(false);
          setEditingItem(null);
        }}
        onSaved={handleItemSaved}
        onError={(msg) => showToast("error", msg)}
      />

      <BillReceiptModal
        bill={activeReceipt}
        store={store}
        popupBlockedNotice={popupBlocked}
        onClose={() => {
          setActiveReceipt(null);
          setPopupBlocked(false);
        }}
        onSwitchCustomer={handleSwitchCustomer}
        onError={(msg) => showToast("error", msg)}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed right-4 bottom-4 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-semibold shadow-lg ${
            toast.type === "success"
              ? "border-[#1F6E43]/30 bg-[#1F6E43] text-white"
              : "border-[#B83227]/30 bg-[#B83227] text-white"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
            className="cursor-pointer rounded p-0.5 opacity-80 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
