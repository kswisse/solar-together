"use client";

import { useState } from "react";
import Link from "next/link";
import { Calculator, Info, Save, TriangleAlert } from "lucide-react";

import { useAuth } from "@/components/auth";
import {
  Alert,
  Card,
  DemoBadge,
  EmptyState,
  Field,
  Input,
  Select,
  buttonClass,
} from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { DEMO_FORM_NOTE, DEMO_MODE } from "@/lib/demo";
import { formatNumber, formatVnd } from "@/lib/format";
import type { Assessment, EstimateResult } from "@/lib/types";

const PROVINCE_SUGGESTIONS = [
  "Hà Nội",
  "TP. Hồ Chí Minh",
  "Đà Nẵng",
  "Hải Phòng",
  "Cần Thơ",
  "Huế",
];

const INITIAL_FORM = {
  customer_type: "household",
  province: "",
  district: "",
  monthly_bill: "",
  monthly_consumption_kwh: "",
  daytime_ratio: "",
  roof_area_m2: "",
  roof_authorization: "owned",
  timeframe: "3_6m",
};

function toNumber(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value.replace(/[^\d.]/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

export default function SolarCheckPage() {
  const { user } = useAuth();
  const [form, setForm] = useState(INITIAL_FORM);
  const [result, setResult] = useState<EstimateResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [savedId, setSavedId] = useState<number | null>(null);

  function update(key: keyof typeof INITIAL_FORM, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
    setSaveState("idle");
  }

  function buildPayload() {
    return {
      customer_type: form.customer_type,
      province: form.province.trim(),
      district: form.district.trim() || null,
      monthly_bill: toNumber(form.monthly_bill),
      monthly_consumption_kwh: toNumber(form.monthly_consumption_kwh),
      daytime_ratio: toNumber(form.daytime_ratio),
      roof_area_m2: toNumber(form.roof_area_m2),
      roof_authorization: form.roof_authorization,
      timeframe: form.timeframe,
    };
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!form.province.trim()) {
      setError("Vui lòng nhập tỉnh/thành phố để xác định khu vực.");
      return;
    }
    setLoading(true);
    try {
      setResult(await api<EstimateResult>("/assessments/estimate", {
        method: "POST",
        body: JSON.stringify(buildPayload()),
      }));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Không tính được ước tính.");
    } finally {
      setLoading(false);
    }
  }

  async function onSave() {
    setSaveState("saving");
    try {
      const saved = await api<Assessment>("/assessments", {
        method: "POST",
        body: JSON.stringify(buildPayload()),
      });
      setSavedId(saved.id);
      setSaveState("saved");
    } catch (caught) {
      setSaveState("idle");
      setError(caught instanceof ApiError ? caught.message : "Không lưu được bản ước tính.");
    }
  }

  const results = result?.results;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8 max-w-2xl space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">Solar Check</p>
        <h1 className="text-3xl font-semibold text-brand-950 sm:text-4xl">
          Ước tính sơ bộ, công khai từng giả định.
        </h1>
        <p className="text-sm leading-relaxed text-muted sm:text-base">
          Kết quả bên dưới là phép tính minh họa dựa trên dữ liệu bạn nhập và bộ giả định hiển thị
          công khai. Đây không phải thiết kế kỹ thuật, không phải báo giá và không phải khuyến nghị
          đầu tư.
        </p>
        {DEMO_MODE ? (
          <Alert tone="warning">{DEMO_FORM_NOTE}</Alert>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start">
        <Card className="p-5 sm:p-6">
          <h2 className="text-base font-semibold text-ink">Thông tin nhu cầu</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Chỉ cần hóa đơn hoặc sản lượng điện là có thể xem ước tính. Càng nhiều thông tin, cảnh
            báo càng ít.
          </p>

          <form className="mt-5 space-y-4" onSubmit={onSubmit} noValidate>
            {error ? <Alert tone="danger">{error}</Alert> : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Loại khách hàng" htmlFor="customer_type">
                <Select
                  id="customer_type"
                  value={form.customer_type}
                  onChange={(event) => update("customer_type", event.target.value)}
                >
                  <option value="household">Hộ gia đình</option>
                  <option value="shop">Cửa hàng</option>
                  <option value="small_business">Doanh nghiệp nhỏ</option>
                  <option value="sme">SME</option>
                </Select>
              </Field>

              <Field label="Tỉnh / thành phố" htmlFor="province" required>
                <Input
                  id="province"
                  list="province-suggestions"
                  value={form.province}
                  onChange={(event) => update("province", event.target.value)}
                  placeholder="Ví dụ: Hà Nội"
                  required
                />
                <datalist id="province-suggestions">
                  {PROVINCE_SUGGESTIONS.map((province) => (
                    <option key={province} value={province} />
                  ))}
                </datalist>
              </Field>
            </div>

            <Field label="Quận / huyện / phường" htmlFor="district" hint="Không bắt buộc.">
              <Input
                id="district"
                value={form.district}
                onChange={(event) => update("district", event.target.value)}
                placeholder="Ví dụ: Cầu Giấy"
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Hóa đơn điện trung bình"
                htmlFor="monthly_bill"
                hint="Đơn vị VND mỗi tháng."
              >
                <Input
                  id="monthly_bill"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={10000}
                  value={form.monthly_bill}
                  onChange={(event) => update("monthly_bill", event.target.value)}
                  placeholder="3000000"
                />
              </Field>

              <Field
                label="Sản lượng điện tiêu thụ"
                htmlFor="monthly_consumption_kwh"
                hint="kWh mỗi tháng, nếu biết."
              >
                <Input
                  id="monthly_consumption_kwh"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={10}
                  value={form.monthly_consumption_kwh}
                  onChange={(event) => update("monthly_consumption_kwh", event.target.value)}
                  placeholder="900"
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Tỷ lệ dùng điện ban ngày"
                htmlFor="daytime_ratio"
                hint="Nếu để trống, hệ thống dùng giả định 40%."
              >
                <Select
                  id="daytime_ratio"
                  value={form.daytime_ratio}
                  onChange={(event) => update("daytime_ratio", event.target.value)}
                >
                  <option value="">Chưa rõ (giả định 40%)</option>
                  <option value="0.2">Khoảng 20%</option>
                  <option value="0.35">Khoảng 35%</option>
                  <option value="0.5">Khoảng 50%</option>
                  <option value="0.65">Khoảng 65%</option>
                  <option value="0.8">Khoảng 80%</option>
                </Select>
              </Field>

              <Field label="Diện tích mái khả dụng" htmlFor="roof_area_m2" hint="m², nếu đã đo.">
                <Input
                  id="roof_area_m2"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={1}
                  value={form.roof_area_m2}
                  onChange={(event) => update("roof_area_m2", event.target.value)}
                  placeholder="40"
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Quyền sử dụng mái" htmlFor="roof_authorization">
                <Select
                  id="roof_authorization"
                  value={form.roof_authorization}
                  onChange={(event) => update("roof_authorization", event.target.value)}
                >
                  <option value="owned">Sở hữu mái nhà</option>
                  <option value="authorized">Được chủ nhà cho phép</option>
                  <option value="not_authorized">Chưa có sự cho phép</option>
                  <option value="unknown">Chưa xác định</option>
                </Select>
              </Field>

              <Field label="Thời gian dự kiến lắp đặt" htmlFor="timeframe">
                <Select
                  id="timeframe"
                  value={form.timeframe}
                  onChange={(event) => update("timeframe", event.target.value)}
                >
                  <option value="lt_3m">Trong 3 tháng tới</option>
                  <option value="3_6m">3–6 tháng tới</option>
                  <option value="6_12m">6–12 tháng tới</option>
                  <option value="gt_12m">Sau 12 tháng</option>
                  <option value="researching">Đang tìm hiểu</option>
                </Select>
              </Field>
            </div>

            <button type="submit" disabled={loading} className={buttonClass("primary", "md", "w-full")}>
              <Calculator size={16} aria-hidden />
              {loading ? "Đang tính…" : "Xem ước tính"}
            </button>
          </form>
        </Card>

        <div className="space-y-4">
          {result === null ? (
            <EmptyState
              icon={<Calculator size={22} aria-hidden />}
              title="Chưa có kết quả"
              description="Điền thông tin và bấm “Xem ước tính”. Bạn sẽ thấy công suất đề xuất, sản lượng, chi phí tham chiếu, thời gian hoàn vốn cùng toàn bộ giả định và giới hạn."
            />
          ) : null}

          {result && result.status === "insufficient_data" ? (
            <Alert tone="warning" title="Chưa đủ dữ liệu">
              {result.message}
            </Alert>
          ) : null}

          {result && results ? (
            <>
              <Card className="p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-ink">Kết quả ước tính</h2>
                  <DemoBadge label="Dữ liệu minh họa" />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted">
                      Công suất đề xuất
                    </p>
                    <p className="tabular mt-1 text-xl font-semibold text-brand-900">
                      {formatNumber(results.capacity_kwp, 1)} kWp
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      Giới hạn bởi {results.capacity_limited_by}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted">
                      Sản lượng ước tính
                    </p>
                    <p className="tabular mt-1 text-xl font-semibold text-brand-900">
                      {formatNumber(results.annual_production_kwh)} kWh
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">mỗi năm</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted">
                      Tiết kiệm ước tính
                    </p>
                    <p className="tabular mt-1 text-xl font-semibold text-brand-900">
                      {formatVnd(results.annual_savings_vnd)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">mỗi năm, trước suy giảm</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted">
                      Hoàn vốn đơn giản
                    </p>
                    <p className="tabular mt-1 text-xl font-semibold text-brand-900">
                      {results.simple_payback_years
                        ? `${formatNumber(results.simple_payback_years, 1)} năm`
                        : "—"}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">chưa chiết khấu</p>
                  </div>
                </div>

                <div className="mt-5 space-y-2 border-t border-line pt-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted">Suất đầu tư tham chiếu</span>
                    <span className="tabular font-medium text-ink">
                      {formatVnd(results.estimated_investment_vnd)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted">Giá điện bình quân dùng trong tính toán</span>
                    <span className="tabular font-medium text-ink">
                      {formatVnd(results.electricity_price_vnd_per_kwh)}/kWh
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted">Điện tự dùng ước tính</span>
                    <span className="tabular font-medium text-ink">
                      {formatNumber(results.self_consumed_kwh)} kWh/năm
                    </span>
                  </div>
                </div>

                <p className="mt-4 rounded-md bg-warning-soft px-3 py-2 text-[11px] leading-relaxed text-warning">
                  {result.label}
                </p>
              </Card>

              {result.warnings.length > 0 ? (
                <Alert tone="warning" title="Cảnh báo về dữ liệu đầu vào">
                  <ul className="list-disc space-y-1 pl-4">
                    {result.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </Alert>
              ) : null}

              <Card className="p-5">
                <h3 className="text-sm font-semibold text-ink">Công thức đã dùng</h3>
                <ol className="mt-3 space-y-2.5">
                  {result.steps.map((step, index) => (
                    <li key={step.label} className="text-[13px] leading-relaxed">
                      <p className="font-medium text-ink">
                        {index + 1}. {step.label}
                      </p>
                      <p className="text-muted">
                        {step.expression} → <span className="tabular text-brand-800">{step.result}</span>
                      </p>
                    </li>
                  ))}
                </ol>
              </Card>

              <Card className="p-5">
                <h3 className="text-sm font-semibold text-ink">Giả định sử dụng</h3>
                <ul className="mt-3 divide-y divide-line">
                  {result.assumptions.map((assumption) => (
                    <li key={assumption.key} className="py-2.5 text-[13px]">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="font-medium text-ink">{assumption.label}</span>
                        <span className="tabular shrink-0 text-brand-800">
                          {formatNumber(assumption.value, assumption.value < 1 ? 2 : 1)} {assumption.unit}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted">{assumption.note}</p>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card className="p-5">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                  <TriangleAlert size={15} className="text-warning" aria-hidden />
                  Giới hạn của kết quả
                </h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed text-muted">
                  {result.limitations.map((limitation) => (
                    <li key={limitation}>{limitation}</li>
                  ))}
                </ul>
              </Card>

              <Card className="p-5">
                <h3 className="text-sm font-semibold text-ink">Lưu và dùng cho nhóm mua chung</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">
                  Bản ước tính đã lưu có thể gắn vào nhóm khi bạn tham gia, để nhóm tổng hợp nhu cầu
                  mà không cần chia sẻ hóa đơn hay thông tin liên hệ của bạn.
                </p>

                {!user ? (
                  <div className="mt-3">
                    <Alert tone="info">
                      Bạn cần đăng nhập bằng tài khoản khách hàng để lưu kết quả.{" "}
                      <Link href="/login?next=/solar-check" className="font-medium underline">
                        Đăng nhập
                      </Link>
                    </Alert>
                  </div>
                ) : user.role !== "customer" ? (
                  <div className="mt-3">
                    <Alert tone="info">
                      Tài khoản nhà cung cấp EPC không thể lưu bản ước tính của khách hàng.
                    </Alert>
                  </div>
                ) : saveState === "saved" ? (
                  <div className="mt-3 space-y-2">
                    <Alert tone="success" title={`Đã lưu bản ước tính #${savedId}`}>
                      Bạn có thể xem lại trong trang tài khoản.
                    </Alert>
                    <div className="flex flex-wrap gap-2">
                      <Link href="/groups" className={buttonClass("primary", "sm")}>
                        Tìm nhóm mua chung
                      </Link>
                      <Link href="/account" className={buttonClass("secondary", "sm")}>
                        Xem bản ước tính của tôi
                      </Link>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void onSave()}
                    disabled={saveState === "saving"}
                    className={buttonClass("secondary", "md", "mt-3")}
                  >
                    <Save size={16} aria-hidden />
                    {saveState === "saving" ? "Đang lưu…" : "Lưu bản ước tính"}
                  </button>
                )}
              </Card>
            </>
          ) : null}

          <div className="flex items-start gap-2 rounded-md border border-line bg-white px-4 py-3 text-xs leading-relaxed text-muted">
            <Info size={15} className="mt-0.5 shrink-0 text-brand-600" aria-hidden />
            <p>
              Nền tảng không công bố bức xạ mặt trời, giá điện hay giá thi công như số liệu thị
              trường. Mọi con số ở trên đến từ bộ giả định minh họa hiển thị công khai.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
