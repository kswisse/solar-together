"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LogOut, Menu, ShieldCheck, X } from "lucide-react";

import { useAuth } from "./auth";
import { Badge, buttonClass, cn } from "./ui";

const ROLE_LABEL: Record<string, string> = {
  customer: "Khách hàng",
  epc: "Nhà cung cấp EPC",
  admin: "Quản trị viên",
};

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="Solar Together — trang chủ">
      <svg viewBox="0 0 32 32" className="h-8 w-8 text-brand-700" fill="none" aria-hidden>
        <path
          d="M3.5 16.5 16 5.5l12.5 11"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="16" cy="20" r="4.4" fill="#F2B01E" />
        <path d="M4 27h24" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
      <span className="leading-tight">
        <span className="block text-[13px] font-bold tracking-[0.12em] text-brand-900">
          SOLAR TOGETHER
        </span>
        <span className="block text-[10px] tracking-wide text-muted">
          Mua chung · So sánh báo giá
        </span>
      </span>
    </Link>
  );
}

export function SiteHeader() {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const links = [
    { href: "/groups", label: "Nhóm mua chung" },
    { href: "/solar-check", label: "Solar Check" },
    ...(user?.role === "customer" ? [{ href: "/account", label: "Tài khoản" }] : []),
    ...(user?.role === "epc" ? [{ href: "/epc", label: "Bảng điều khiển EPC" }] : []),
    ...(user?.role === "admin" ? [{ href: "/admin", label: "Quản trị" }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6 lg:gap-4">
        <Logo />

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Điều hướng chính">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "rounded-md px-3 py-2 text-sm font-medium transition-colors",
                pathname === link.href || pathname.startsWith(`${link.href}/`)
                  ? "bg-brand-50 text-brand-800"
                  : "text-ink-soft hover:bg-canvas hover:text-ink",
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          {loading ? (
            <span className="h-8 w-24 animate-pulse rounded bg-canvas" aria-hidden />
          ) : user ? (
            <>
              <div className="mr-1 text-right leading-tight">
                <p className="max-w-[176px] truncate text-[13px] font-medium text-ink lg:max-w-[240px]">
                  {user.full_name}
                </p>
                <p className="text-[11px] text-muted">{ROLE_LABEL[user.role]}</p>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className={buttonClass("secondary", "sm")}
              >
                <LogOut size={15} aria-hidden />
                Đăng xuất
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className={buttonClass("ghost", "sm")}>
                Đăng nhập
              </Link>
              <Link href="/register" className={buttonClass("primary", "sm")}>
                Tạo tài khoản
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="rounded-md p-2 text-ink lg:hidden"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-label={open ? "Đóng menu" : "Mở menu"}
        >
          {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
        </button>
      </div>

      {open ? (
        <div className="border-t border-line bg-white px-4 pb-4 pt-2 lg:hidden">
          <nav className="flex flex-col" aria-label="Điều hướng di động">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-md px-3 py-2.5 text-sm font-medium text-ink-soft hover:bg-canvas"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
            {user ? (
              <>
                <div className="flex items-center justify-between px-3">
                  <div>
                    <p className="text-sm font-medium">{user.full_name}</p>
                    <p className="text-xs text-muted">{ROLE_LABEL[user.role]}</p>
                  </div>
                  {user.role === "admin" ? (
                    <Badge tone="brand">
                      <ShieldCheck size={11} aria-hidden />
                      Admin
                    </Badge>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    void logout();
                  }}
                  className={buttonClass("secondary", "sm")}
                >
                  <LogOut size={15} aria-hidden />
                  Đăng xuất
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className={buttonClass("secondary", "sm")}
                >
                  Đăng nhập
                </Link>
                <Link
                  href="/register"
                  onClick={() => setOpen(false)}
                  className={buttonClass("primary", "sm")}
                >
                  Tạo tài khoản
                </Link>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}

