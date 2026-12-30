"use client";

import { CheckCircle2, Mail, Save, Store } from "lucide-react";
import { useState } from "react";
import type { StoreSettings } from "@/lib/types";

interface StoreSettingsViewProps {
  settings: StoreSettings;
  emailConfigured: boolean;
  emailProvider: "smtp" | "resend" | null;
  onSettingsSaved: (updated: StoreSettings) => void;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export function StoreSettingsView({
  settings,
  emailConfigured,
  emailProvider,
  onSettingsSaved,
  onSuccess,
  onError,
}: StoreSettingsViewProps) {
  const [storeName, setStoreName] = useState(settings.store_name);
  const [storePhone, setStorePhone] = useState(settings.store_phone);
  const [storeAddress, setStoreAddress] = useState(settings.store_address);
  const [reportEmail, setReportEmail] = useState(settings.report_email);
  const [defaultCountryCode, setDefaultCountryCode] = useState(
    settings.default_country_code
  );
  const [currencySymbol, setCurrencySymbol] = useState(settings.currency_symbol);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store_name: storeName,
          store_phone: storePhone,
          store_address: storeAddress,
          report_email: reportEmail,
          default_country_code: defaultCountryCode,
          currency_symbol: currencySymbol,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update settings.");
      }
      onSettingsSaved(data.settings as StoreSettings);
      onSuccess("Store settings updated.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not save store settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto grid max-w-4xl gap-6 lg:grid-cols-[1.2fr_0.8fr]">
      <section className="rounded-2xl border border-[#E3DCCB] bg-white p-6 shadow-xs">
        <div className="mb-5 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E9F4ED] text-[#1F6E43]">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#1B241E]">Store Settings</h2>
            <p className="text-xs text-[#5B665E]">
              Shown on your header, digital WhatsApp bills, and daily email reports.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="store-name-setting"
              className="mb-1 block text-sm font-semibold text-[#1B241E]"
            >
              Store Name
            </label>
            <input
              id="store-name-setting"
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="e.g. Sri Sai Fresh Mart"
              className="w-full rounded-xl border border-[#DCD4BE] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#1B241E] focus:border-[#1F6E43] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="store-phone-setting"
                className="mb-1 block text-sm font-semibold text-[#1B241E]"
              >
                Store Contact Phone
              </label>
              <input
                id="store-phone-setting"
                type="text"
                value={storePhone}
                onChange={(e) => setStorePhone(e.target.value)}
                placeholder="e.g. +91 98765 43210"
                className="w-full rounded-xl border border-[#DCD4BE] bg-[#FAF7F2] px-3.5 py-2.5 font-mono text-sm text-[#1B241E] focus:border-[#1F6E43] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="report-email-setting"
                className="mb-1 block text-sm font-semibold text-[#1B241E]"
              >
                Daily Report &amp; Backup Email
              </label>
              <input
                id="report-email-setting"
                type="email"
                value={reportEmail}
                onChange={(e) => setReportEmail(e.target.value)}
                placeholder="venkatasaiaitha@gmail.com"
                className="w-full rounded-xl border border-[#DCD4BE] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#1B241E] focus:border-[#1F6E43] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="store-address-setting"
              className="mb-1 block text-sm font-semibold text-[#1B241E]"
            >
              Store Address
            </label>
            <input
              id="store-address-setting"
              type="text"
              value={storeAddress}
              onChange={(e) => setStoreAddress(e.target.value)}
              placeholder="Shop address printed on bills"
              className="w-full rounded-xl border border-[#DCD4BE] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#1B241E] focus:border-[#1F6E43] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="country-code-setting"
                className="mb-1 block text-sm font-semibold text-[#1B241E]"
              >
                Default WhatsApp Country Code
              </label>
              <input
                id="country-code-setting"
                type="text"
                value={defaultCountryCode}
                onChange={(e) =>
                  setDefaultCountryCode(e.target.value.replace(/\D/g, "").slice(0, 4))
                }
                placeholder="91"
                className="w-full rounded-xl border border-[#DCD4BE] bg-[#FAF7F2] px-3.5 py-2.5 font-mono text-sm text-[#1B241E] focus:border-[#1F6E43] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="currency-setting"
                className="mb-1 block text-sm font-semibold text-[#1B241E]"
              >
                Currency Symbol
              </label>
              <input
                id="currency-setting"
                type="text"
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value.slice(0, 4))}
                placeholder="₹"
                className="w-full rounded-xl border border-[#DCD4BE] bg-[#FAF7F2] px-3.5 py-2.5 font-mono text-sm text-[#1B241E] focus:border-[#1F6E43] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#1F6E43] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#185735] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving Settings..." : "Save Settings"}
          </button>
        </form>
      </section>

      <aside className="space-y-4">
        <div className="rounded-2xl border border-[#E3DCCB] bg-[#F3EFE6]/70 p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#1B241E]">
            <Mail className="h-4 w-4 text-[#1F6E43]" />
            Daily Email Automation Status
          </h3>

          <div className="mt-3 rounded-xl border border-[#E3DCCB] bg-white p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#1B241E]">Email Delivery</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
                  emailConfigured
                    ? "bg-[#E9F4ED] text-[#1F6E43]"
                    : "bg-[#FEF4E8] text-[#9A510A]"
                }`}
              >
                {emailConfigured ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" />
                    Ready ({emailProvider?.toUpperCase()})
                  </>
                ) : (
                  "Needs Credentials"
                )}
              </span>
            </div>

            <p className="mt-2 leading-relaxed text-[#5B665E]">
              {emailConfigured
                ? "Daily sales reports, individual customer reports, Google Sheets CSVs, and JSON backups will be mailed every night at 9:30 PM IST."
                : "Add SMTP_USER + SMTP_PASS (Gmail App Password) or RESEND_API_KEY in Vercel Environment Variables to send automated daily emails."}
            </p>
          </div>

          <div className="mt-3 rounded-xl border border-[#E3DCCB] bg-white p-3.5 text-xs text-[#5B665E]">
            <div className="font-semibold text-[#1B241E]">Schedule</div>
            <div className="mt-1 font-mono text-[11px]">
              30 21 * * * · Asia/Kolkata (9:30 PM IST)
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
