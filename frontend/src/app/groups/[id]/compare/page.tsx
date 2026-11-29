"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, ArrowUpDown, Info, Scale } from "lucide-react";

import { useAuth } from "@/components/auth";
import {
  Alert,
  Badge,
  Card,
  DemoBadge,
  EmptyState,
  Spinner,
  buttonClass,
  cn,
} from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { formatDate, formatDateTime, formatNumber, formatVnd } from "@/lib/format";
import type { Group, Quote, Rfq } from "@/lib/types";

type SortKey = "default" | "price" | "completeness";

const ROWS: {
  key: keyof Quote | "price_per_kwp";
  label: string;
  hint?: string;
  render: (quote: Quote) => React.ReactNode;
}[] = [
  { key: "total_price", label: "Tổng giá trị báo giá", render: (q) => formatVnd(q.total_price) },
  {
    key: "price_per_kwp",
    label: "Đơn giá trên mỗi kWp",
    hint: "Chỉ để tham chiếu, không dùng để xếp hạng nhà cung cấp.",
    render: (q) => formatVnd(q.price_per_kwp),
  },
  {
    key: "system_capacity_kwp",
    label: "Công suất hệ thống",
    render: (q) => (q.system_capacity_kwp ? `${formatNumber(q.system_capacity_kwp, 1)} kWp` : "—"),
  },
  {
    key: "panel_brand",
    label: "Tấm pin",
    render: (q) => [q.panel_brand, q.panel_model].filter(Boolean).join(" · ") || "—",
  },
  {
    key: "inverter_brand",
    label: "Inverter",
    render: (q) => [q.inverter_brand, q.inverter_model].filter(Boolean).join(" · ") || "—",
  },
  {
    key: "equipment_specs",
    label: "Thông số thiết bị",
    render: (q) => q.equipment_specs || "—",
  },
  {
    key: "installation_scope",
    label: "Phạm vi thi công",
    render: (q) => q.installation_scope || "—",
  },
  {
    key: "equipment_warranty_months",
    label: "Bảo hành thiết bị",
    render: (q) =>
      q.equipment_warranty_months ? `${formatNumber(q.equipment_warranty_months)} tháng` : "—",
  },
  {
    key: "installation_warranty_months",
    label: "Bảo hành lắp đặt",
    render: (q) =>
      q.installation_warranty_months ? `${formatNumber(q.installation_warranty_months)} tháng` : "—",
  },
  {
    key: "maintenance_terms",
    label: "Điều kiện bảo trì",
    render: (q) => q.maintenance_terms || "—",
  },
  {
    key: "estimated_schedule_days",
    label: "Thời gian thi công dự kiến",
    render: (q) =>
      q.estimated_schedule_days ? `${formatNumber(q.estimated_schedule_days)} ngày` : "—",
  },
  { key: "exclusions", label: "Loại trừ và phí phát sinh", render: (q) => q.exclusions || "—" },
  {
    key: "supporting_documents",
    label: "Tài liệu kèm theo",
    render: (q) => (q.supporting_documents.length ? q.supporting_documents.join(", ") : "—"),
  },
  {
    key: "validity_date",
    label: "Hiệu lực báo giá đến",
    render: (q) => (q.validity_date ? formatDate(q.validity_date) : "—"),
  },
];

export default function ComparePage() {
  const params = useParams<{ id: string }>();
  const groupId = Number(params.id);
  const { user, loading: authLoading } = useAuth();

  const [group, setGroup] = useState<Group | null>(null);
  const [rfq, setRfq] = useState<Rfq | null>(null);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [label, setLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>("default");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const detail = await api<Group>(`/groups/${groupId}`);
      setGroup(detail);
      const [rfqData, quoteData] = await Promise.all([
        api<Rfq>(`/groups/${groupId}/rfq`),
        api<{ items: Quote[]; label: string | null }>(`/groups/${groupId}/quotes`),
      ]);
      setRfq(rfqData);
      setQuotes(quoteData.items);
      setLabel(quoteData.label);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Không tải được bảng so sánh.");
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) return;
    void load();
  }, [authLoading, user, load]);

  if (authLoading) return <Spinner label="Đang kiểm tra phiên đăng nhập…" />;

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <Alert tone="info" title="Cần đăng nhập">
          Bảng so sánh báo giá chỉ dành cho thành viên nhóm và người tạo nhóm.{" "}
          <Link href={`/login?next=/groups/${groupId}/compare`} className="font-medium underline">
            Đăng nhập
          </Link>
        </Alert>
      </div>
    );
  }

  if (loading) return <Spinner label="Đang tải báo giá…" />;

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <Alert tone="danger" title="Không mở được bảng so sánh">
          {error}
        </Alert>
        <Link href={`/groups/${groupId}`} className={buttonClass("secondary", "md", "mt-4")}>
          Về trang nhóm
        </Link>
      </div>
    );
  }

  const sorted = [...quotes];
  if (sort === "price") {
    sorted.sort((a, b) => (a.total_price ?? Infinity) - (b.total_price ?? Infinity));
  } else if (sort === "completeness") {
    sorted.sort((a, b) => b.completeness - a.completeness);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Link href={`/groups/${groupId}`} className="text-sm font-medium text-brand-700 hover:text-brand-900">
        ← {group?.name ?? "Trang nhóm"}
      </Link>

      <div className="mt-4 max-w-3xl space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">Solar Compare</p>
        <h1 className="text-3xl font-semibold text-brand-950">So sánh báo giá</h1>
        <p className="text-sm leading-relaxed text-muted">
          Mọi báo giá được trình bày theo cùng một cấu trúc. Trường còn thiếu được đánh dấu rõ ràng để
          bạn không so sánh những báo giá chưa đủ thông tin.
        </p>
      </div>

      {label ? (
        <div className="mt-4">
          <Alert tone="warning" title="Dữ liệu minh họa">
            {label}. Các báo giá trong bản demo không phải báo giá thực tế và không phản ánh mặt bằng
            giá thị trường.
          </Alert>
        </div>
      ) : null}

      {rfq ? (
        <Card className="mt-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-ink">Yêu cầu báo giá chung</h2>
              <p className="mt-1 text-xs text-muted">
                Hạn nhận báo giá: {formatDateTime(rfq.submission_deadline)} · Trạng thái:{" "}
                {rfq.status === "open" ? "Đang mở" : "Đã đóng"}
              </p>
            </div>
            {group?.is_demo ? <DemoBadge /> : null}
          </div>
          <p className="mt-3 whitespace-pre-line text-[13px] leading-relaxed text-ink-soft">
            {rfq.requirements}
          </p>
        </Card>
      ) : null}

      {quotes.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={<Scale size={22} aria-hidden />}
            title="Chưa có báo giá để so sánh"
            description="Khi nhà cung cấp EPC gửi báo giá cho yêu cầu của nhóm, bảng so sánh sẽ hiển thị đầy đủ ở đây."
            action={
              <Link href={`/groups/${groupId}`} className={buttonClass("secondary", "sm")}>
                Về trang nhóm
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted">
              <ArrowUpDown size={13} aria-hidden />
              Sắp xếp:
            </span>
            {(
              [
                { key: "default", label: "Thứ tự nhận báo giá" },
                { key: "price", label: "Theo tổng giá (không phải xếp hạng)" },
                { key: "completeness", label: "Theo mức đầy đủ thông tin" },
              ] as { key: SortKey; label: string }[]
            ).map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setSort(option.key)}
                aria-pressed={sort === option.key}
                className={cn(
                  "rounded-full border px-3 py-1 text-[12px] font-medium transition-colors",
                  sort === option.key
                    ? "border-brand-600 bg-brand-50 text-brand-800"
                    : "border-line bg-white text-muted hover:border-line-strong",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>

          <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
            <Info size={13} className="mt-0.5 shrink-0" aria-hidden />
            Giá thấp nhất không đồng nghĩa với phương án tốt nhất. Hãy đối chiếu phạm vi, thiết bị,
            bảo hành và các khoản loại trừ trước khi quyết định.
          </p>

          <div className="mt-4 overflow-x-auto rounded-[var(--radius-card)] border border-line bg-white">
            <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-line bg-canvas">
                  <th
                    scope="col"
                    className="sticky left-0 z-20 w-32 border-r border-line bg-canvas px-3 py-3 text-xs font-semibold uppercase tracking-wide text-muted sm:w-44 sm:px-4"
                  >
                    Tiêu chí
                  </th>
                  {sorted.map((quote) => (
                    <th key={quote.id} scope="col" className="min-w-56 px-4 py-3 align-top">
                      <span className="block text-sm font-semibold text-ink">{quote.epc_name}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge tone={quote.epc_is_verified ? "success" : "neutral"}>
                          {quote.epc_is_verified ? "Hồ sơ đã xác minh" : "Hồ sơ chưa xác minh"}
                        </Badge>
                        <Badge tone={quote.completeness === 100 ? "brand" : "warning"}>
                          {quote.completeness}% đầy đủ
                        </Badge>
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => (
                  <tr key={String(row.key)} className="border-b border-line last:border-0">
                    <th
                      scope="row"
                      className="sticky left-0 z-10 w-32 border-r border-line bg-white px-3 py-3 align-top font-medium text-ink sm:w-44 sm:px-4"
                    >
                      {row.label}
                      {row.hint ? (
                        <span className="mt-0.5 block text-[11px] font-normal leading-relaxed text-muted">
                          {row.hint}
                        </span>
                      ) : null}
                    </th>
                    {sorted.map((quote) => {
                      const missing = quote.missing_fields.includes(row.label);
                      return (
                        <td
                          key={quote.id}
                          className={cn(
                            "px-4 py-3 align-top leading-relaxed",
                            missing ? "bg-warning-soft text-warning" : "text-ink-soft",
                          )}
                        >
                          {missing ? (
                            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium">
                              <AlertTriangle size={13} aria-hidden />
                              Chưa cung cấp
                            </span>
                          ) : (
                            row.render(quote)
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Card className="mt-4 p-5">
            <h2 className="text-sm font-semibold text-ink">Báo giá còn thiếu thông tin</h2>
            {sorted.every((quote) => quote.missing_fields.length === 0) ? (
              <p className="mt-2 text-[13px] text-muted">
                Tất cả báo giá hiện có đều cung cấp đủ các trường bắt buộc theo cấu trúc so sánh.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {sorted
                  .filter((quote) => quote.missing_fields.length > 0)
                  .map((quote) => (
                    <li key={quote.id} className="text-[13px] leading-relaxed">
                      <p className="font-medium text-ink">{quote.epc_name}</p>
                      <p className="mt-0.5 text-muted">Thiếu: {quote.missing_fields.join(", ")}.</p>
                    </li>
                  ))}
              </ul>
            )}
            <p className="mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
              Nền tảng không chấm điểm, không xếp hạng và không đề xuất nhà cung cấp. Quyết định cuối
              cùng thuộc về bạn, và hợp đồng được ký riêng với nhà cung cấp bạn chọn.
            </p>
          </Card>
        </>
      )}
    </div>
  );
}
