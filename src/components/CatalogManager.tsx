"use client";

import { Check, ImageOff, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { formatCurrency, paiseToRupeesString } from "@/lib/format";
import type { GroceryItem } from "@/lib/types";

interface CatalogManagerProps {
  items: GroceryItem[];
  currencySymbol: string;
  onAddNew: () => void;
  onEditItem: (item: GroceryItem) => void;
  onItemUpdated: (item: GroceryItem) => void;
  onItemDeleted: (id: string) => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export function CatalogManager({
  items,
  currencySymbol,
  onAddNew,
  onEditItem,
  onItemUpdated,
  onItemDeleted,
  onSuccess,
  onError,
}: CatalogManagerProps) {
  const [search, setSearch] = useState("");
  const [quickPriceId, setQuickPriceId] = useState<string | null>(null);
  const [quickPriceValue, setQuickPriceValue] = useState("");
  const [savingPriceId, setSavingPriceId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, search]);

  async function saveQuickPrice(item: GroceryItem) {
    const parsed = Number(quickPriceValue);
    if (!Number.isFinite(parsed) || parsed < 0) {
      onError("Please enter a valid non-negative price.");
      return;
    }

    setSavingPriceId(item.id);
    try {
      const res = await fetch(`/api/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ price: parsed }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update price.");
      }
      onItemUpdated(data.item as GroceryItem);
      setQuickPriceId(null);
      onSuccess(`Updated price for ${item.name}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not update price.");
    } finally {
      setSavingPriceId(null);
    }
  }

  async function handleDelete(item: GroceryItem) {
    setDeletingId(item.id);
    try {
      const res = await fetch(`/api/items/${item.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete item.");
      }
      onItemDeleted(item.id);
      setConfirmDeleteId(null);
      onSuccess(`Removed ${item.name} from catalog.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not delete item.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E3DCCB] bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#1B241E]">
            Grocery Items, Prices &amp; Photos
          </h2>
          <p className="text-xs text-[#5B665E]">
            Add products with photos, click any price to edit it inline, or update item details.
          </p>
        </div>

        <div className="flex flex-1 items-center justify-end gap-2.5 sm:max-w-md">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5B665E]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items..."
              className="w-full rounded-xl border border-[#DCD4BE] bg-[#FAF7F2] py-2 pr-3 pl-9 text-sm text-[#1B241E] placeholder:text-[#8A948C] focus:border-[#1F6E43] focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={onAddNew}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#1F6E43] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[#185735]"
          >
            <Plus className="h-4 w-4" />
            Add Item
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DCD4BE] bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#E9F4ED] text-[#1F6E43]">
            <Plus className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-base font-bold text-[#1B241E]">
            Your grocery catalog is empty
          </h3>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[#5B665E]">
            Start by adding your grocery items with their price and photo so they appear on your 1-click billing screen.
          </p>
          <button
            type="button"
            onClick={onAddNew}
            className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#1F6E43] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#185735]"
          >
            <Plus className="h-4 w-4" />
            Add First Grocery Item
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E3DCCB] bg-white p-8 text-center text-sm text-[#5B665E]">
          No items match &ldquo;{search}&rdquo;.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E3DCCB] bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-[#E3DCCB] bg-[#F3EFE6]/70 px-4 py-2.5 text-xs font-semibold tracking-wide text-[#5B665E] uppercase">
            <span>Item ({filtered.length})</span>
            <span>Price &amp; Actions</span>
          </div>

          <ul className="divide-y divide-[#F3EFE6]">
            {filtered.map((item) => {
              const isQuickEditing = quickPriceId === item.id;
              const isConfirmingDelete = confirmDeleteId === item.id;

              return (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 transition hover:bg-[#FAF7F2]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {item.photo_url ? (
                      <img
                        src={item.photo_url}
                        alt={item.name}
                        className="h-11 w-11 shrink-0 rounded-xl border border-[#E3DCCB] object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E3DCCB] bg-[#F3EFE6] text-[#8A948C]">
                        <ImageOff className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#1B241E]">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-[#5B665E]">
                        {item.photo_url ? "Photo added" : "No photo — click Edit to add"}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {isQuickEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void saveQuickPrice(item);
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <div className="relative">
                          <span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 font-mono text-xs text-[#5B665E]">
                            {currencySymbol}
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            autoFocus
                            value={quickPriceValue}
                            onChange={(e) => setQuickPriceValue(e.target.value)}
                            className="w-24 rounded-lg border border-[#1F6E43] bg-white py-1 pr-2 pl-5 font-mono text-sm font-semibold text-[#1B241E] focus:outline-none"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={savingPriceId === item.id}
                          aria-label="Save quick price"
                          className="cursor-pointer rounded-lg bg-[#1F6E43] p-1.5 text-white hover:bg-[#185735] disabled:opacity-60"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuickPriceId(null)}
                          aria-label="Cancel quick price"
                          className="cursor-pointer rounded-lg border border-[#DCD4BE] bg-white p-1.5 text-[#5B665E] hover:bg-[#F3EFE6]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        title="Click to quick-edit price"
                        onClick={() => {
                          setQuickPriceId(item.id);
                          setQuickPriceValue(paiseToRupeesString(item.price_paise));
                        }}
                        className="cursor-pointer rounded-lg border border-[#E3DCCB] bg-[#FAF7F2] px-2.5 py-1 font-mono text-sm font-bold tabular-nums text-[#1F6E43] transition hover:border-[#1F6E43] hover:bg-[#E9F4ED]"
                      >
                        {formatCurrency(item.price_paise, currencySymbol)}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onEditItem(item)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DCD4BE] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1B241E] hover:border-[#1F6E43] hover:text-[#1F6E43]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Edit</span>
                    </button>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={() => void handleDelete(item)}
                          className="cursor-pointer rounded-lg bg-[#B83227] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#99271E] disabled:opacity-60"
                        >
                          {deletingId === item.id ? "..." : "Confirm"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="cursor-pointer rounded-lg border border-[#DCD4BE] bg-white px-2 py-1.5 text-xs font-semibold text-[#5B665E]"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`Delete ${item.name}`}
                        className="cursor-pointer rounded-lg border border-[#E3DCCB] bg-white p-1.5 text-[#5B665E] hover:border-[#B83227]/40 hover:bg-[#FEF2F1] hover:text-[#B83227]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
