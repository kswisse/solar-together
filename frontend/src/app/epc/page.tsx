"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Building2, FileText, MapPin, Send, ShieldCheck } from "lucide-react";

import { RequireAuth, useAuth } from "@/components/auth";
import { Modal } from "@/components/modal";
import { Tabs } from "@/components/pagination";
import {
  Alert,
  Badge,
  Card,
  DemoBadge,
  EmptyState,
  Field,
  Input,
  Spinner,
  Textarea,
  buttonClass,
} from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import {
  CUSTOMER_TYPE_LABEL,
  VERIFICATION_LABEL,
  formatDateTime,
  formatNumber,
  formatVnd,
} from "@/lib/format";
import type { EpcProfile, Group, Quote, Rfq } from "@/lib/types";

interface RfqListItem {
  rfq: Rfq;
  group: Group;
  aggregate: Group["aggregate"];
  my_quote_id: number | null;
  my_quote_status: string | null;
}

interface RfqDetail {
  rfq: Rfq;
  group: Group;
  aggregate: Group["aggregate"];
  my_quote: Quote | null;
  deadline_passed: boolean;
}

interface MyQuoteItem {
  quote: Quote;
  rfq_id: number;
  rfq_status: string;
  submission_deadline: string;
  group: Group;
}

const EMPTY_QUOTE = {
  total_price: "",
  system_capacity_kwp: "",
  panel_brand: "",
  panel_model: "",
  inverter_brand: "",
  inverter_model: "",
  equipment_specs: "",
  installation_scope: "",
  equipment_warranty_months: "120",
  installation_warranty_months: "24",
  maintenance_terms: "",
  estimated_schedule_days: "",
  exclusions: "",
  validity_date: "",
  supporting_documents: "",
};

type Tab = "rfqs" | "quotes" | "profile";

function EpcDashboard() {
  const { user, refresh } = useAuth();
  const [tab, setTab] = useState<Tab>("rfqs");
  const [rfqs, setRfqs] = useState<RfqListItem[]>([]);
  const [myQuotes, setMyQuotes] = useState<MyQuoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [detail, setDetail] = useState<RfqDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [quoteForm, setQuoteForm] = useState(EMPTY_QUOTE);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [verificationOpen, setVerificationOpen] = useState(false);
  const [documents, setDocuments] = useState("");
  const [verificationError, setVerificationError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rfqData, quoteData] = await Promise.all([
        api<{ items: RfqListItem[] }>("/epc/rfqs"),
        api<{ items: MyQuoteItem[] }>("/epc/quotes"),
      ]);
      setRfqs(rfqData.items);
      setMyQuotes(quoteData.items);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Không tải được dữ liệu EPC.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const profile: EpcProfile | undefined = user?.epc;

  async function openRfq(item: RfqListItem) {
    setDetailLoading(true);
    setDetail(null);
    setQuoteError(null);
    try {
      const data = await api<RfqDetail>(`/epc/rfqs/${item.rfq.id}`);
      setDetail(data);
      if (data.my_quote) {
        setQuoteForm({
          total_price: String(data.my_quote.total_price ?? ""),
          system_capacity_kwp: String(data.my_quote.system_capacity_kwp ?? ""),
          panel_brand: data.my_quote.panel_brand ?? "",
          panel_model: data.my_quote.panel_model ?? "",
          inverter_brand: data.my_quote.inverter_brand ?? "",
          inverter_model: data.my_quote.inverter_model ?? "",
          equipment_specs: data.my_quote.equipment_specs ?? "",
          installation_scope: data.my_quote.installation_scope ?? "",
          equipment_warranty_months: String(data.my_quote.equipment_warranty_months ?? ""),
          installation_warranty_months: String(data.my_quote.installation_warranty_months ?? ""),
          maintenance_terms: data.my_quote.maintenance_terms ?? "",
          estimated_schedule_days: String(data.my_quote.estimated_schedule_days ?? ""),
          exclusions: data.my_quote.exclusions ?? "",
          validity_date: data.my_quote.validity_date ?? "",
          supporting_documents: data.my_quote.supporting_documents.join("\n"),
        });
      } else {
        setQuoteForm(EMPTY_QUOTE);
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Không tải được yêu cầu báo giá.");
    } finally {
      setDetailLoading(false);
    }
  }

  function numberOrNull(value: string): number | null {
    if (!value.trim()) return null;
    const parsed = Number(value.replace(/[^\d.]/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  }

  async function submitQuote(event: React.FormEvent) {
    event.preventDefault();
    if (!detail) return;
    setQuoteError(null);

    const payload = {
      total_price: numberOrNull(quoteForm.total_price),
      system_capacity_kwp: numberOrNull(quoteForm.system_capacity_kwp),
      panel_brand: quoteForm.panel_brand.trim(),
      panel_model: quoteForm.panel_model.trim(),
      inverter_brand: quoteForm.inverter_brand.trim(),
      inverter_model: quoteForm.inverter_model.trim(),
      equipment_specs: quoteForm.equipment_specs.trim() || null,
      installation_scope: quoteForm.installation_scope.trim(),
      equipment_warranty_months: numberOrNull(quoteForm.equipment_warranty_months),
      installation_warranty_months: numberOrNull(quoteForm.installation_warranty_months),
      maintenance_terms: quoteForm.maintenance_terms.trim() || null,
      estimated_schedule_days: numberOrNull(quoteForm.estimated_schedule_days),
      exclusions: quoteForm.exclusions.trim() || null,
      validity_date: quoteForm.validity_date || null,
      supporting_documents: quoteForm.supporting_documents
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
    };

    setSaving(true);
    try {
      if (detail.my_quote) {
        await api(`/quotes/${detail.my_quote.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setNotice("Đã cập nhật báo giá.");
      } else {
        await api(`/rfqs/${detail.rfq.id}/quotes`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setNotice("Đã gửi báo giá tới nhóm.");
      }
      setDetail(null);
      await load();
      setTab("quotes");
    } catch (caught) {
      setQuoteError(caught instanceof ApiError ? caught.message : "Không gửi được báo giá.");
    } finally {
      setSaving(false);
    }
  }

  async function submitVerification(event: React.FormEvent) {
    event.preventDefault();
    setVerificationError(null);
    setSaving(true);
    try {
      const docs = documents
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      await api("/epc/me/verification", {
        method: "POST",
        body: JSON.stringify({ documents: docs }),
      });
      setVerificationOpen(false);
      setDocuments("");
      setNotice("Đã gửi hồ sơ xác minh. Trạng thái sẽ hiển thị công khai trên báo giá của bạn.");
      await refresh();
    } catch (caught) {
      setVerificationError(caught instanceof ApiError ? caught.message : "Không gửi được hồ sơ.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">
            Bảng điều khiển EPC
          </p>
          <h1 className="text-3xl font-semibold text-brand-950">{profile?.company_name}</h1>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <Building2 size={14} aria-hidden />
            {user?.full_name}
            <span className="text-line-strong">·</span>
            <Badge tone={profile?.is_verified ? "success" : "neutral"}>
              {VERIFICATION_LABEL[profile?.verification_status ?? "unverified"]}
            </Badge>
          </p>
        </div>

        <div className="flex flex-col items-start gap-2">
          {profile?.verification_status !== "verified" &&
          profile?.verification_status !== "pending" ? (
            <button
              type="button"
              onClick={() => setVerificationOpen(true)}
              className={buttonClass("primary", "md")}
            >
              <ShieldCheck size={16} aria-hidden />
              Gửi hồ sơ xác minh
            </button>
          ) : null}
          <p className="max-w-xs text-[11px] leading-relaxed text-muted">
            Nhà cung cấp chưa xác minh vẫn có thể gửi báo giá; trạng thái xác minh luôn hiển thị công
            khai với khách hàng.
          </p>
        </div>
      </div>

      {error ? (
        <div className="mt-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}
      {notice ? (
        <div className="mt-4">
          <Alert tone="success">{notice}</Alert>
        </div>
      ) : null}

      {profile?.verification_status === "rejected" && profile.verification_note ? (
        <div className="mt-4">
          <Alert tone="warning" title="Hồ sơ xác minh bị từ chối">
            {profile.verification_note}
          </Alert>
        </div>
      ) : null}

      <div className="mt-6">
        <Tabs
          tabs={[
            { id: "rfqs", label: "Yêu cầu báo giá đang mở", count: rfqs.length },
            { id: "quotes", label: "Báo giá của tôi", count: myQuotes.length },
            { id: "profile", label: "Hồ sơ nhà cung cấp" },
          ]}
          active={tab}
          onChange={(id) => setTab(id as Tab)}
        />
      </div>

      {loading ? (
        <Spinner label="Đang tải dữ liệu…" />
      ) : tab === "rfqs" ? (
        <div className="mt-5 space-y-3">
          {rfqs.length === 0 ? (
            <EmptyState
              icon={<FileText size={22} aria-hidden />}
              title="Chưa có yêu cầu báo giá nào đang mở"
              description="Yêu cầu báo giá xuất hiện khi một nhóm mua chung đã gửi RFQ và còn trong thời hạn nhận báo giá."
            />
          ) : (
            rfqs.map((item) => (
              <Card key={item.rfq.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-ink">{item.group.name}</h2>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <MapPin size={13} aria-hidden />
                      {[item.group.district, item.group.province].filter(Boolean).join(", ")}
                      <span className="text-line-strong">·</span>
                      {CUSTOMER_TYPE_LABEL[item.group.customer_segment]}
                      <span className="text-line-strong">·</span>
                      {item.group.member_count} thành viên quan tâm
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {item.group.is_demo ? <DemoBadge /> : null}
                    <Badge tone={item.my_quote_id ? "brand" : "neutral"}>
                      {item.my_quote_id ? "Đã gửi báo giá" : "Chưa gửi"}
                    </Badge>
                  </div>
                </div>

                <p className="mt-3 line-clamp-3 text-[13px] leading-relaxed text-muted">
                  {item.rfq.requirements}
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
                  <span>Hạn nhận báo giá: {formatDateTime(item.rfq.submission_deadline)}</span>
                  <button
                    type="button"
                    onClick={() => void openRfq(item)}
                    className={buttonClass(item.my_quote_id ? "secondary" : "primary", "sm")}
                  >
                    <Send size={14} aria-hidden />
                    {item.my_quote_id ? "Sửa báo giá" : "Gửi báo giá"}
                  </button>
                </div>
              </Card>
            ))
          )}
        </div>
      ) : tab === "quotes" ? (
        <div className="mt-5 space-y-3">
          {myQuotes.length === 0 ? (
            <EmptyState
              icon={<FileText size={22} aria-hidden />}
              title="Bạn chưa gửi báo giá nào"
              description="Mở một yêu cầu báo giá đang mở để gửi báo giá đầu tiên. Báo giá được trình bày theo cấu trúc chung để khách hàng so sánh công bằng."
            />
          ) : (
            myQuotes.map((item) => (
              <Card key={item.quote.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">{item.group.name}</h2>
                    <p className="mt-0.5 text-xs text-muted">
                      {formatVnd(item.quote.total_price)} ·{" "}
                      {item.quote.system_capacity_kwp
                        ? `${formatNumber(item.quote.system_capacity_kwp, 1)} kWp`
                        : "—"}{" "}
                      · gửi lúc {formatDateTime(item.quote.created_at)}
                    </p>
                  </div>
                  <Badge tone={item.quote.completeness === 100 ? "success" : "warning"}>
                    {item.quote.completeness}% đầy đủ
                  </Badge>
                </div>

                {item.quote.missing_fields.length > 0 ? (
                  <p className="mt-2 rounded-md bg-warning-soft px-3 py-2 text-[12px] leading-relaxed text-warning">
                    Còn thiếu: {item.quote.missing_fields.join(", ")}.
                  </p>
                ) : null}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
                  <span>Hạn nhận báo giá: {formatDateTime(item.submission_deadline)}</span>
                  <button
                    type="button"
                    onClick={() =>
                      void openRfq({
                        rfq: { ...({} as Rfq), id: item.rfq_id },
                        group: item.group,
                        aggregate: null,
                        my_quote_id: item.quote.id,
                        my_quote_status: item.quote.status,
                      })
                    }
                    className={buttonClass("secondary", "sm")}
                  >
                    Sửa báo giá
                  </button>
                </div>
              </Card>
            ))
          )}
        </div>
      ) : (
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-ink">Thông tin công khai</h2>
            <dl className="mt-3 space-y-3 text-[13px]">
              <div>
                <dt className="text-muted">Tên công ty</dt>
                <dd className="font-medium text-ink">{profile?.company_name}</dd>
              </div>
              <div>
                <dt className="text-muted">Trạng thái xác minh</dt>
                <dd className="mt-0.5">
                  <Badge tone={profile?.is_verified ? "success" : "neutral"}>
                    {VERIFICATION_LABEL[profile?.verification_status ?? "unverified"]}
                  </Badge>
                </dd>
              </div>
              <div>
                <dt className="text-muted">Khu vực hoạt động</dt>
                <dd className="text-ink">{profile?.operating_provinces.join(", ") || "—"}</dd>
              </div>
              <div>
                <dt className="text-muted">Dịch vụ</dt>
                <dd className="text-ink">{profile?.services.join(", ") || "—"}</dd>
              </div>
              <div>
                <dt className="text-muted">Mô tả</dt>
                <dd className="leading-relaxed text-ink-soft">{profile?.description || "—"}</dd>
              </div>
            </dl>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-ink">Hồ sơ xác minh</h2>
            {profile?.verification_status === "pending" ? (
              <Alert tone="info" title="Đang chờ quản trị viên xem xét">
                Hồ sơ đã được gửi. Trong thời gian chờ, bạn vẫn có thể gửi báo giá và trạng thái “Đang
                xác minh” sẽ hiển thị với khách hàng.
              </Alert>
            ) : profile?.verification_status === "verified" ? (
              <Alert tone="success" title="Đã xác minh">
                Quản trị viên đã đối chiếu hồ sơ bạn gửi.
              </Alert>
            ) : (
              <>
                <p className="text-[13px] leading-relaxed text-muted">
                  Xác minh là bước quản trị viên đối chiếu hồ sơ do bạn cung cấp. Nền tảng không tự
                  động xác minh và không bảo đảm chất lượng thi công.
                </p>
                <button
                  type="button"
                  onClick={() => setVerificationOpen(true)}
                  className={buttonClass("secondary", "md", "mt-3")}
                >
                  Gửi hồ sơ xác minh
                </button>
              </>
            )}

            {profile?.verification_documents && profile.verification_documents.length > 0 ? (
              <div className="mt-4 border-t border-line pt-3">
                <p className="text-xs font-medium text-ink">Tài liệu đã gửi</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[12px] text-muted">
                  {profile.verification_documents.map((document) => (
                    <li key={document}>{document}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {profile?.verification_note ? (
              <p className="mt-3 border-t border-line pt-3 text-[12px] leading-relaxed text-muted">
                Ghi chú của quản trị viên: {profile.verification_note}
              </p>
            ) : null}
          </Card>

          <Card className="border-brand-200 bg-brand-50 p-5 lg:col-span-2">
            <h2 className="text-sm font-semibold text-brand-900">Nguyên tắc dành cho nhà cung cấp</h2>
            <ul className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-ink-soft">
              <li>· Báo giá phải nêu rõ phạm vi, thiết bị, bảo hành và các khoản loại trừ.</li>
              <li>· Không đưa ra cam kết giảm giá hay số liệu thị trường không kiểm chứng được.</li>
              <li>· Chỉ liên hệ thành viên đã chủ động đồng ý chia sẻ thông tin liên hệ.</li>
              <li>· Mỗi khách hàng ký hợp đồng riêng; không có hợp đồng tập thể.</li>
            </ul>
          </Card>
        </div>
      )}

      <Modal
        open={detail !== null || detailLoading}
        onClose={() => {
          setDetail(null);
          setDetailLoading(false);
        }}
        title={detail?.my_quote ? "Sửa báo giá" : "Gửi báo giá"}
        description={
          detail
            ? `${detail.group.name} · ${detail.group.member_count} thành viên quan tâm`
            : "Đang tải yêu cầu báo giá…"
        }
        wide
      >
        {detailLoading || !detail ? (
          <Spinner label="Đang tải yêu cầu báo giá…" />
        ) : (
          <form className="space-y-4" onSubmit={submitQuote} noValidate>
            {quoteError ? <Alert tone="danger">{quoteError}</Alert> : null}

            <Card className="border-line bg-canvas p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Yêu cầu của nhóm
              </p>
              <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-ink-soft">
                {detail.rfq.requirements}
              </p>
              {detail.rfq.contacts && detail.rfq.contacts.length > 0 ? (
                <p className="mt-2 border-t border-line pt-2 text-[11px] leading-relaxed text-muted">
                  Liên hệ được chia sẻ:{" "}
                  {detail.rfq.contacts
                    .map((contact) => `${contact.full_name} (${contact.phone})`)
                    .join(", ")}
                </p>
              ) : detail.rfq.contacts_withheld_reason ? (
                <p className="mt-2 border-t border-line pt-2 text-[11px] leading-relaxed text-muted">
                  {detail.rfq.contacts_withheld_reason}
                </p>
              ) : (
                <p className="mt-2 border-t border-line pt-2 text-[11px] text-muted">
                  Chưa có thành viên nào đồng ý chia sẻ thông tin liên hệ.
                </p>
              )}
            </Card>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Tổng giá trị (VND)" htmlFor="quote-total" required>
                <Input
                  id="quote-total"
                  type="number"
                  min={1}
                  value={quoteForm.total_price}
                  onChange={(event) =>
                    setQuoteForm((current) => ({ ...current, total_price: event.target.value }))
                  }
                  required
                />
              </Field>
              <Field label="Công suất hệ thống (kWp)" htmlFor="quote-capacity" required>
                <Input
                  id="quote-capacity"
                  type="number"
                  min={0.1}
                  step={0.1}
                  value={quoteForm.system_capacity_kwp}
                  onChange={(event) =>
                    setQuoteForm((current) => ({ ...current, system_capacity_kwp: event.target.value }))
                  }
                  required
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Thương hiệu tấm pin" htmlFor="quote-panel-brand" required>
                <Input
                  id="quote-panel-brand"
                  value={quoteForm.panel_brand}
                  onChange={(event) =>
                    setQuoteForm((current) => ({ ...current, panel_brand: event.target.value }))
                  }
                  required
                />
              </Field>
              <Field label="Model tấm pin" htmlFor="quote-panel-model" required>
                <Input
                  id="quote-panel-model"
                  value={quoteForm.panel_model}
                  onChange={(event) =>
                    setQuoteForm((current) => ({ ...current, panel_model: event.target.value }))
                  }
                  required
                />
              </Field>
              <Field label="Thương hiệu inverter" htmlFor="quote-inverter-brand" required>
                <Input
                  id="quote-inverter-brand"
                  value={quoteForm.inverter_brand}
                  onChange={(event) =>
                    setQuoteForm((current) => ({ ...current, inverter_brand: event.target.value }))
                  }
                  required
                />
              </Field>
              <Field label="Model inverter" htmlFor="quote-inverter-model" required>
                <Input
                  id="quote-inverter-model"
                  value={quoteForm.inverter_model}
                  onChange={(event) =>
                    setQuoteForm((current) => ({ ...current, inverter_model: event.target.value }))
                  }
                  required
                />
              </Field>
            </div>

            <Field label="Thông số thiết bị" htmlFor="quote-specs" hint="Không bắt buộc nhưng nên có.">
              <Textarea
                id="quote-specs"
                rows={2}
                value={quoteForm.equipment_specs}
                onChange={(event) =>
                  setQuoteForm((current) => ({ ...current, equipment_specs: event.target.value }))
                }
              />
            </Field>

            <Field
              label="Phạm vi thi công"
              htmlFor="quote-scope"
              hint="Tối thiểu 10 ký tự. Nêu rõ khảo sát, thiết kế, thi công, đấu nối, nghiệm thu."
              required
            >
              <Textarea
                id="quote-scope"
                rows={3}
                value={quoteForm.installation_scope}
                onChange={(event) =>
                  setQuoteForm((current) => ({ ...current, installation_scope: event.target.value }))
                }
                required
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Bảo hành thiết bị (tháng)" htmlFor="quote-eq-warranty" required>
                <Input
                  id="quote-eq-warranty"
                  type="number"
                  min={0}
                  max={600}
                  value={quoteForm.equipment_warranty_months}
                  onChange={(event) =>
                    setQuoteForm((current) => ({
                      ...current,
                      equipment_warranty_months: event.target.value,
                    }))
                  }
                  required
                />
              </Field>
              <Field label="Bảo hành lắp đặt (tháng)" htmlFor="quote-inst-warranty" required>
                <Input
                  id="quote-inst-warranty"
                  type="number"
                  min={0}
                  max={600}
                  value={quoteForm.installation_warranty_months}
                  onChange={(event) =>
                    setQuoteForm((current) => ({
                      ...current,
                      installation_warranty_months: event.target.value,
                    }))
                  }
                  required
                />
              </Field>
            </div>

            <Field
              label="Điều kiện bảo trì"
              htmlFor="quote-maintenance"
              hint="Thiếu trường này báo giá sẽ bị đánh dấu chưa đầy đủ."
            >
              <Textarea
                id="quote-maintenance"
                rows={2}
                value={quoteForm.maintenance_terms}
                onChange={(event) =>
                  setQuoteForm((current) => ({ ...current, maintenance_terms: event.target.value }))
                }
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Thời gian thi công (ngày)" htmlFor="quote-schedule">
                <Input
                  id="quote-schedule"
                  type="number"
                  min={1}
                  value={quoteForm.estimated_schedule_days}
                  onChange={(event) =>
                    setQuoteForm((current) => ({
                      ...current,
                      estimated_schedule_days: event.target.value,
                    }))
                  }
                />
              </Field>
              <Field label="Hiệu lực báo giá đến" htmlFor="quote-validity" required>
                <Input
                  id="quote-validity"
                  type="date"
                  value={quoteForm.validity_date}
                  onChange={(event) =>
                    setQuoteForm((current) => ({ ...current, validity_date: event.target.value }))
                  }
                  required
                />
              </Field>
            </div>

            <Field
              label="Loại trừ và phí phát sinh"
              htmlFor="quote-exclusions"
              hint="Ví dụ: gia cố mái, thay tủ điện, chi phí đấu nối. Thiếu trường này bị đánh dấu."
            >
              <Textarea
                id="quote-exclusions"
                rows={2}
                value={quoteForm.exclusions}
                onChange={(event) =>
                  setQuoteForm((current) => ({ ...current, exclusions: event.target.value }))
                }
              />
            </Field>

            <Field
              label="Tài liệu kèm theo"
              htmlFor="quote-documents"
              hint="Mỗi dòng một tài liệu. Chỉ ghi tên tài liệu, không tải tệp trong bản MVP."
            >
              <Textarea
                id="quote-documents"
                rows={3}
                value={quoteForm.supporting_documents}
                onChange={(event) =>
                  setQuoteForm((current) => ({
                    ...current,
                    supporting_documents: event.target.value,
                  }))
                }
              />
            </Field>

            <Alert tone="info">
              Báo giá được hiển thị cho thành viên nhóm cùng với trạng thái xác minh hồ sơ của bạn.
              Không đưa ra cam kết giảm giá hay số liệu thị trường không kiểm chứng được.
            </Alert>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDetail(null)}
                className={buttonClass("secondary", "md")}
              >
                Hủy
              </button>
              <button type="submit" disabled={saving} className={buttonClass("primary", "md")}>
                {saving ? "Đang gửi…" : detail.my_quote ? "Lưu thay đổi" : "Gửi báo giá"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={verificationOpen}
        onClose={() => setVerificationOpen(false)}
        title="Gửi hồ sơ xác minh"
        description="Bản MVP chỉ ghi nhận tên tài liệu, không tải tệp lên. Quản trị viên sẽ đối chiếu thủ công."
      >
        <form className="space-y-4" onSubmit={submitVerification} noValidate>
          {verificationError ? <Alert tone="danger">{verificationError}</Alert> : null}

          <Field
            label="Danh sách tài liệu"
            htmlFor="verification-documents"
            hint="Mỗi dòng một tài liệu. Tối thiểu 1 dòng."
            required
          >
            <Textarea
              id="verification-documents"
              rows={4}
              value={documents}
              onChange={(event) => setDocuments(event.target.value)}
              placeholder={"Giấy phép kinh doanh\nHồ sơ năng lực\nChứng chỉ hành nghề"}
              required
            />
          </Field>

          <Alert tone="warning">
            Không nhập số liệu không có thật. Trạng thái xác minh là kết quả đối chiếu hồ sơ, không
            phải cam kết chất lượng thi công.
          </Alert>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setVerificationOpen(false)}
              className={buttonClass("secondary", "md")}
            >
              Hủy
            </button>
            <button type="submit" disabled={saving} className={buttonClass("primary", "md")}>
              {saving ? "Đang gửi…" : "Gửi hồ sơ"}
            </button>
          </div>
        </form>
      </Modal>

      <p className="mt-8 text-xs leading-relaxed text-muted">
        Bản MVP dùng dữ liệu minh họa.{" "}
        <Link href="/privacy" className="font-medium text-brand-700 hover:text-brand-900">
          Chính sách quyền riêng tư
        </Link>
      </p>
    </div>
  );
}

export default function EpcPage() {
  return (
    <RequireAuth role="epc">
      <EpcDashboard />
    </RequireAuth>
  );
}
