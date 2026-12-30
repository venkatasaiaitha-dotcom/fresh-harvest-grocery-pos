import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["400", "500", "600", "700"],
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Fresh Harvest Grocery — Quick POS & WhatsApp Digital Billing",
  description:
    "Fast grocery store catalog with item photos, customer ID billing, one-click WhatsApp digital receipts, daily sales & customer email reports, and cloud database backups.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${jetBrainsMono.variable}`}
    >
      <body className="font-sans antialiased selection:bg-[#1F6E43]/15 selection:text-[#1F6E43]">
        {children}
      </body>
    </html>
  );
}
