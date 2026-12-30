import { formatCurrency, formatDateTimeIST } from "./format";
import type { BillWithItems, StoreSettings } from "./types";

export async function compressImageFile(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file (JPG, PNG, or WebP).");
  }
  if (file.type === "image/gif" && file.size <= 2 * 1024 * 1024) {
    return file;
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read selected image."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Invalid or unreadable image file."));
    image.src = dataUrl;
  });

  const maxSide = 640;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  if (width > maxSide || height > maxSide) {
    if (width >= height) {
      height = Math.round((height * maxSide) / width);
      width = maxSide;
    } else {
      width = Math.round((width * maxSide) / height);
      height = maxSide;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return file;
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85)
  );
  if (!blob) {
    return file;
  }

  const baseName = file.name.replace(/\.[^/.]+$/, "") || "item-photo";
  return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
}

export async function generateReceiptPngBlob(
  bill: BillWithItems,
  store: Pick<StoreSettings, "store_name" | "store_phone" | "store_address" | "currency_symbol">
): Promise<Blob> {
  const sym = store.currency_symbol || "₹";
  const width = 680;
  const lineHeight = 36;
  const headerHeight = 230;
  const footerHeight = 140;
  const height = headerHeight + Math.max(1, bill.items.length) * lineHeight + footerHeight;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas is not supported in this browser.");
  }

  // Warm cream card background
  ctx.fillStyle = "#FAF7F2";
  ctx.fillRect(0, 0, width, height);

  // Header band (Forest Green — zero purple)
  ctx.fillStyle = "#1F6E43";
  ctx.fillRect(0, 0, width, 108);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 26px system-ui, -apple-system, sans-serif";
  ctx.fillText(store.store_name, 32, 46);

  ctx.font = "15px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "#DCEEE3";
  const subLine = [store.store_phone, store.store_address].filter(Boolean).join(" • ");
  ctx.fillText(subLine || "Digital Grocery Bill", 32, 78);

  // Metadata block
  ctx.fillStyle = "#1B241E";
  ctx.font = "bold 16px monospace";
  ctx.fillText(`BILL: ${bill.bill_number}`, 32, 144);

  ctx.textAlign = "right";
  ctx.font = "14px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "#5B665E";
  ctx.fillText(formatDateTimeIST(bill.created_at), width - 32, 144);

  ctx.textAlign = "left";
  ctx.fillStyle = "#1B241E";
  ctx.font = "16px system-ui, -apple-system, sans-serif";
  ctx.fillText(`Customer: ${bill.customer_name} (${bill.customer_code})`, 32, 176);

  ctx.fillStyle = "#5B665E";
  ctx.font = "14px monospace";
  ctx.fillText(`WhatsApp: +${bill.customer_phone}`, 32, 200);

  // Divider
  ctx.strokeStyle = "#DCD4BE";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(32, 218);
  ctx.lineTo(width - 32, 218);
  ctx.stroke();

  // Table headers
  let y = 248;
  ctx.fillStyle = "#5B665E";
  ctx.font = "bold 13px system-ui, -apple-system, sans-serif";
  ctx.fillText("ITEM", 32, y);
  ctx.textAlign = "right";
  ctx.fillText("QTY", 440, y);
  ctx.fillText("RATE", 540, y);
  ctx.fillText("AMOUNT", width - 32, y);
  ctx.textAlign = "left";

  y += 28;
  for (const line of bill.items) {
    ctx.fillStyle = "#1B241E";
    ctx.font = "15px system-ui, -apple-system, sans-serif";
    const truncated =
      line.item_name.length > 34 ? `${line.item_name.slice(0, 32)}...` : line.item_name;
    ctx.fillText(truncated, 32, y);

    ctx.textAlign = "right";
    ctx.font = "15px monospace";
    ctx.fillText(String(line.quantity), 440, y);
    ctx.fillText(formatCurrency(line.unit_price_paise, sym), 540, y);
    ctx.font = "bold 15px monospace";
    ctx.fillText(formatCurrency(line.line_total_paise, sym), width - 32, y);
    ctx.textAlign = "left";

    y += lineHeight;
  }

  // Grand total divider
  ctx.strokeStyle = "#1F6E43";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(32, y + 6);
  ctx.lineTo(width - 32, y + 6);
  ctx.stroke();

  y += 42;
  ctx.fillStyle = "#1B241E";
  ctx.font = "bold 18px system-ui, -apple-system, sans-serif";
  ctx.fillText(`GRAND TOTAL (${bill.item_count} items)`, 32, y);

  ctx.textAlign = "right";
  ctx.fillStyle = "#1F6E43";
  ctx.font = "bold 24px monospace";
  ctx.fillText(formatCurrency(bill.total_paise, sym), width - 32, y);

  ctx.textAlign = "center";
  ctx.fillStyle = "#5B665E";
  ctx.font = "13px system-ui, -apple-system, sans-serif";
  ctx.fillText("Thank you for shopping with us!", width / 2, height - 24);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png")
  );
  if (!blob) {
    throw new Error("Could not generate receipt image.");
  }
  return blob;
}
