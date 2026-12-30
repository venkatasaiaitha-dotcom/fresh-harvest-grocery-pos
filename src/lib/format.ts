export const IST_TIMEZONE = "Asia/Kolkata";

export function rupeesInputToPaise(input: string | number): number {
  const num = typeof input === "number" ? input : Number(String(input).trim());
  if (!Number.isFinite(num) || num < 0) {
    throw new Error("Price must be a valid non-negative number.");
  }
  return Math.round(num * 100);
}

export function paiseToRupeesString(paise: number): string {
  const rupees = paise / 100;
  return paise % 100 === 0 ? String(Math.round(rupees)) : rupees.toFixed(2);
}

export function formatCurrency(paise: number, symbol = "₹"): string {
  const rupees = paise / 100;
  const formatted =
    paise % 100 === 0
      ? Math.round(rupees).toLocaleString("en-IN")
      : rupees.toLocaleString("en-IN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
  return `${symbol}${formatted}`;
}

export function normalizeCountryCode(rawCode: string | undefined, fallback = "91"): string {
  const digits = (rawCode ?? "").replace(/\D/g, "");
  return digits.length >= 1 && digits.length <= 4 ? digits : fallback;
}

export function normalizePhone(
  rawPhone: string,
  rawCountryCode = "91"
): { countryCode: string; phone: string; fullPhone: string } {
  const countryCode = normalizeCountryCode(rawCountryCode, "91");
  const trimmed = rawPhone.trim();
  const hasPlusPrefix = trimmed.startsWith("+");
  let digits = trimmed.replace(/\D/g, "");

  if (hasPlusPrefix && digits.startsWith(countryCode) && digits.length > countryCode.length + 5) {
    digits = digits.slice(countryCode.length);
  } else if (
    !hasPlusPrefix &&
    countryCode === "91" &&
    digits.length === 12 &&
    digits.startsWith("91")
  ) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0") && digits.length > 9) {
    digits = digits.replace(/^0+/, "");
  }

  if (digits.length < 7 || digits.length > 15) {
    throw new Error("Please enter a valid 7 to 15 digit phone number.");
  }

  return {
    countryCode,
    phone: digits,
    fullPhone: `${countryCode}${digits}`,
  };
}

export function getISTDateString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function getISTDayBoundsUtc(reportDate: string): {
  startIso: string;
  endIso: string;
} {
  // IST is fixed at UTC+05:30 with no DST
  const start = new Date(`${reportDate}T00:00:00.000+05:30`);
  if (Number.isNaN(start.getTime())) {
    throw new Error("Invalid report date. Expected YYYY-MM-DD.");
  }
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}

export function formatDateTimeIST(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}
