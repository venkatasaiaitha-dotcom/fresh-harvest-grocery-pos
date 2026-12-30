"use client";

import { Camera, ImagePlus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { paiseToRupeesString } from "@/lib/format";
import { compressImageFile } from "@/lib/image-compress";
import type { GroceryItem } from "@/lib/types";

interface ItemEditorModalProps {
  open: boolean;
  editingItem: GroceryItem | null;
  currencySymbol: string;
  onClose: () => void;
  onSaved: (item: GroceryItem, isNew: boolean) => void;
  onError: (message: string) => void;
}

export function ItemEditorModal({
  open,
  editingItem,
  currencySymbol,
  onClose,
  onSaved,
  onError,
}: ItemEditorModalProps) {
  if (!open) return null;

  return (
    <ItemEditorForm
      key={editingItem?.id ?? "new"}
      editingItem={editingItem}
      currencySymbol={currencySymbol}
      onClose={onClose}
      onSaved={onSaved}
      onError={onError}
    />
  );
}

function ItemEditorForm({
  editingItem,
  currencySymbol,
  onClose,
  onSaved,
  onError,
}: Omit<ItemEditorModalProps, "open">) {
  const [name, setName] = useState(editingItem?.name ?? "");
  const [price, setPrice] = useState(
    editingItem ? paiseToRupeesString(editingItem.price_paise) : ""
  );
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    editingItem?.photo_url ?? null
  );
  const [removeExistingPhoto, setRemoveExistingPhoto] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  async function handleFileSelected(file: File | null | undefined) {
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
      setPhotoFile(compressed);
      setPreviewUrl(URL.createObjectURL(compressed));
      setRemoveExistingPhoto(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not process image.");
    }
  }

  function handleClearPhoto() {
    if (previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
    setPhotoFile(null);
    setPreviewUrl(null);
    setRemoveExistingPhoto(true);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      onError("Item name is required.");
      return;
    }
    const parsedPrice = Number(price);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      onError("Please enter a valid price.");
      return;
    }

    setSaving(true);
    try {
      const formData = new FormData();
      formData.set("name", name.trim());
      formData.set("price", String(parsedPrice));
      if (photoFile) {
        formData.set("photo", photoFile);
      } else if (editingItem && removeExistingPhoto) {
        formData.set("removePhoto", "true");
      }

      const url = editingItem ? `/api/items/${editingItem.id}` : "/api/items";
      const method = editingItem ? "PATCH" : "POST";

      const res = await fetch(url, { method, body: formData });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save item.");
      }

      onSaved(data.item as GroceryItem, !editingItem);
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to save item.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1B241E]/45 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-md rounded-2xl border border-[#E3DCCB] bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#1B241E]">
            {editingItem ? "Edit Grocery Item" : "Add New Grocery Item"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="cursor-pointer rounded-lg p-1.5 text-[#5B665E] hover:bg-[#F3EFE6] hover:text-[#1B241E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="item-name-field"
              className="mb-1.5 block text-sm font-semibold text-[#1B241E]"
            >
              Item Name
            </label>
            <input
              id="item-name-field"
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Fresh Milk 500ml, Basmati Rice 1kg"
              className="w-full rounded-xl border border-[#DCD4BE] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#1B241E] placeholder:text-[#8A948C] focus:border-[#1F6E43] focus:bg-white focus:ring-2 focus:ring-[#1F6E43]/15 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="item-price-field"
              className="mb-1.5 block text-sm font-semibold text-[#1B241E]"
            >
              Price ({currencySymbol})
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm font-semibold text-[#5B665E]">
                {currencySymbol}
              </span>
              <input
                id="item-price-field"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0"
                className="w-full rounded-xl border border-[#DCD4BE] bg-[#FAF7F2] py-2.5 pr-4 pl-8 font-mono text-sm text-[#1B241E] focus:border-[#1F6E43] focus:bg-white focus:ring-2 focus:ring-[#1F6E43]/15 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-[#1B241E]">
              Item Photo
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleFileSelected(e.target.files?.[0])}
              className="hidden"
            />

            {previewUrl ? (
              <div className="flex items-center gap-4 rounded-xl border border-[#E3DCCB] bg-[#FAF7F2] p-3">
                <img
                  src={previewUrl}
                  alt={name || "Item photo preview"}
                  className="h-20 w-20 shrink-0 rounded-xl border border-[#DCD4BE] object-cover"
                />
                <div className="flex flex-1 flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#DCD4BE] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B241E] hover:border-[#1F6E43] hover:text-[#1F6E43]"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Change Photo
                  </button>
                  <button
                    type="button"
                    onClick={handleClearPhoto}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E3DCCB] bg-white px-3 py-1.5 text-xs font-semibold text-[#B83227] hover:bg-[#FEF2F1]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove Photo
                  </button>
                </div>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  void handleFileSelected(e.dataTransfer.files?.[0]);
                }}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
                  dragging
                    ? "border-[#1F6E43] bg-[#E9F4ED]"
                    : "border-[#DCD4BE] bg-[#FAF7F2] hover:border-[#1F6E43]"
                }`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E9F4ED] text-[#1F6E43]">
                  <ImagePlus className="h-5 w-5" />
                </div>
                <p className="mt-2 text-sm font-semibold text-[#1B241E]">
                  Click or drop item photo
                </p>
                <p className="mt-0.5 text-xs text-[#5B665E]">
                  Auto-resized for fast cloud upload (JPG, PNG, WebP)
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-[#DCD4BE] bg-white px-4 py-2.5 text-sm font-semibold text-[#5B665E] hover:bg-[#F3EFE6] hover:text-[#1B241E]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-xl bg-[#1F6E43] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#185735] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving..." : editingItem ? "Save Changes" : "Add Item"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
