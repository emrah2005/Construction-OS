import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppPreferencesProvider } from "@/i18n/client";

export const metadata: Metadata = {
  title: "Construction OS",
  description: "Construction company operations platform",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#07172B",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="mk" suppressHydrationWarning>
      <body className="bg-[#F5F7FA] text-[#111827] dark:bg-slate-950 dark:text-slate-100">
        <AppPreferencesProvider>{children}</AppPreferencesProvider>
      </body>
    </html>
  );
}
