import type { Metadata } from "next";

import { AuthProvider } from "@/components/auth";
import { DemoBanner } from "@/components/demo-banner";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { DEMO_MODE } from "@/lib/demo";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Solar Together — Mua chung điện mặt trời mái nhà",
    template: "%s · Solar Together",
  },
  description:
    "Nền tảng mua chung và so sánh báo giá điện mặt trời mái nhà theo cộng đồng. Tập hợp nhu cầu, nhận báo giá từ nhiều nhà cung cấp, tự lựa chọn giải pháp.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body className="flex min-h-screen flex-col antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-brand-800 focus:shadow-lg"
        >
          Bỏ qua điều hướng
        </a>
        <AuthProvider>
          {DEMO_MODE ? <DemoBanner /> : null}
          <SiteHeader />
          <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
            {children}
          </main>
          <SiteFooter />
        </AuthProvider>
      </body>
    </html>
  );
}
