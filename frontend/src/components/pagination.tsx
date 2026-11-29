"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "./ui";

export function Pagination({
  page,
  pages,
  onChange,
}: {
  page: number;
  pages: number;
  onChange: (page: number) => void;
}) {
  if (pages <= 1) return null;
  return (
    <nav className="flex items-center justify-between gap-4 pt-2" aria-label="Phân trang">
      <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft size={16} aria-hidden />
        Trang trước
      </Button>
      <p className="text-sm text-muted">
        Trang <span className="font-medium text-ink">{page}</span> / {pages}
      </p>
      <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Trang sau
        <ChevronRight size={16} aria-hidden />
      </Button>
    </nav>
  );
}

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: T; label: string; count?: number }[];
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-x-1 gap-y-0 border-b border-line" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active === tab.id}
          onClick={() => onChange(tab.id)}
          className={
            "relative whitespace-nowrap px-3 py-2.5 text-sm font-medium transition-colors " +
            (active === tab.id
              ? "text-brand-800 after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:bg-brand-700"
              : "text-muted hover:text-ink")
          }
        >
          {tab.label}
          {typeof tab.count === "number" ? (
            <span className="ml-1.5 rounded-full bg-canvas px-1.5 py-0.5 text-[11px] text-muted">
              {tab.count}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
