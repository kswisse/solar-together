"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  FileText,
  Info,
  MapPin,
  Scale,
  Users,
} from "lucide-react";

import { useAuth } from "@/components/auth";
import { Modal } from "@/components/modal";
import {
  Alert,
  Card,
  DemoBadge,
  EmptyState,
  Field,
  Input,
  Progress,
  Select,
  Spinner,
  StatusBadge,
  Textarea,
  buttonClass,
} from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import {
  CUSTOMER_TYPE_LABEL,
  GROUP_STATUS_LABEL,
  GROUP_STATUS_ORDER,
  daysLeft,
  formatDate,
  formatDateTime,
  formatNumber,
  formatVnd,
} from "@/lib/format";
import type { Assessment, Group, GroupStatus, Quote, Rfq } from "@/lib/types";

const JOINABLE: GroupStatus[] = ["gathering", "normalizing"];

const RFQ_FORM = {
  requirements: "",
  required_documents: "Bảng khối lượng\nDatasheet thiết bị\nĐiều kiện bảo hành",
  submission_deadline: "",
};

export default function GroupDetailPage() {
  const params = useParams<{ id: string }>();
  const groupId = Number(params.id);
  const { user } = useAuth();

  const [group, setGroup] = useState<Group | null>(null);
  const [rfq, setRfq] = useState<Rfq | null>(null);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [rfqOpen, setRfqOpen] = useState(false);
  const [rfqForm, setRfqForm] = useState(RFQ_FORM);
  const [rfqError, setRfqError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"cancel" | "close" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const detail = await api<Group>(`/groups/${groupId}`);
      setGroup(detail);

      if (detail.has_rfq && user) {
        const [rfqData, quoteData] = await Promise.allSettled([
          api<Rfq>(`/groups/${groupId}/rfq`),
          api<{ items: Quote[] }>(`/groups/${groupId}/quotes`),
        ]);
        setRfq(rfqData.status === "fulfilled" ? rfqData.value : null);
        setQuotes(quoteData.status === "fulfilled" ? quoteData.value.items : []);
      } else {
        setRfq(null);
        setQuotes([]);
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Không tải được thông tin nhóm.");
    } finally {
      setLoading(false);
    }
  }, [groupId, user]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (user?.role !== "customer") return;
    api<Assessment[]>("/assessments")
      .then(setAssessments)
      .catch(() => setAssessments([]));
  }, [user]);

  const membership = group?.my_membership ?? null;
  const isMember = membership?.participation_status === "interested";
  const isCustomer = user?.role === "customer";
  const nextStatus = useMemo(() => {
    if (!group) return null;
    const index = GROUP_STATUS_ORDER.indexOf(group.status);
    if (index < 0 || index >= GROUP_STATUS_ORDER.length - 1) return null;
    return GROUP_STATUS_ORDER[index + 1];
  }, [group]);

  async function run(key: string, action: () => Promise<void>) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Thao tác không thành công.");
    } finally {
      setBusy(null);
    }
  }

  function join() {
    return run("join", async () => {
      await api(`/groups/${groupId}/join`, {
        method: "POST",
        body: JSON.stringify({ share_contact_with_epc: false }),
      });
      setNotice("Đã ghi nhận quan tâm. Đây không phải cam kết mua.");
      await load();
    });
  }

  function leave() {
    return run("leave", async () => {
      await api(`/groups/${groupId}/join`, { method: "DELETE" });
      setNotice("Bạn đã rời nhóm. Có thể tham gia lại khi nhóm còn ở bước tập hợp.");
      await load();
    });
  }

  function advance() {
    if (!nextStatus) return;
    return run("status", async () => {
      await api(`/groups/${groupId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setNotice(`Đã chuyển nhóm sang trạng thái: ${GROUP_STATUS_LABEL[nextStatus]}.`);
      await load();
    });
  }

  function cancelGroup() {
    return run("cancel", async () => {
      await api(`/groups/${groupId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "cancelled" }),
      });
      setNotice("Nhóm đã được hủy.");
      await load();
    });
  }

  function saveMembership(payload: { assessment_id?: number; share_contact_with_epc?: boolean }) {
    return run("membership", async () => {
      await api(`/groups/${groupId}/membership`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setNotice("Đã lưu lựa chọn của bạn trong nhóm.");
      await load();
    });
  }

  async function onCreateRfq(event: React.FormEvent) {
    event.preventDefault();
    setRfqError(null);
    setBusy("rfq");
    try {
      await api(`/groups/${groupId}/rfq`, {
        method: "POST",
        body: JSON.stringify({
          requirements: rfqForm.requirements.trim(),
          required_documents: rfqForm.required_documents
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean),
          submission_deadline: new Date(rfqForm.submission_deadline).toISOString(),
        }),
      });
      setRfqOpen(false);
      setRfqForm(RFQ_FORM);
      setNotice("Đã gửi yêu cầu báo giá. Nhà cung cấp đã xác minh có thể xem và gửi báo giá.");
      await load();
    } catch (caught) {
      setRfqError(caught instanceof ApiError ? caught.message : "Không tạo được yêu cầu báo giá.");
    } finally {
      setBusy(null);
    }
  }

  if (loading) return <Spinner label="Đang tải thông tin nhóm…" />;

  if (error && !group) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <Alert tone="danger" title="Không tải được nhóm">
          {error}
        </Alert>
        <Link href="/groups" className={buttonClass("secondary", "md", "mt-4")}>
          Về danh sách nhóm
        </Link>
      </div>
    );
  }

  if (!group) return null;

  const left = daysLeft(group.deadline);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Link href="/groups" className="text-sm font-medium text-brand-700 hover:text-brand-900">
        ← Danh sách nhóm
      </Link>

      <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4">
          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={group.status} />
              {group.is_demo ? <DemoBadge /> : null}
              {group.is_creator ? (
                <span className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[11px] font-medium text-muted">
                  Bạn tạo nhóm này
                </span>
              ) : null}
            </div>

            <h1 className="mt-3 text-2xl font-semibold text-brand-950 sm:text-3xl">{group.name}</h1>

            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
              <MapPin size={14} aria-hidden />
              {[group.district, group.province].filter(Boolean).join(", ")}
              <span className="text-line-strong">·</span>
              {CUSTOMER_TYPE_LABEL[group.customer_segment]}
              <span className="text-line-strong">·</span>
              <CalendarDays size={14} aria-hidden />
              {group.deadline ? (
                <span>
                  Hạn chót {formatDate(group.deadline)}
                  {left !== null && left >= 0 ? ` · còn ${left} ngày` : " · đã qua hạn"}
                </span>
              ) : (
                <span>Chưa đặt hạn chót</span>
              )}
            </p>

            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-ink-soft">
              {group.description}
            </p>

            <div className="mt-5 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-1.5 text-muted">
                  <Users size={14} aria-hidden />
                  Thành viên quan tâm
                </span>
                <span className="tabular font-medium text-ink">
                  {group.member_count}/{group.target_members}
                </span>
              </div>
              <Progress value={group.member_count} max={group.target_members} />
              <p className="text-[11px] leading-relaxed text-muted">
                Con số này chỉ là số người bày tỏ quan tâm. Mỗi người vẫn tự nhận báo giá và ký hợp
                đồng riêng.
              </p>
            </div>

            <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
              {isCustomer && !isMember && JOINABLE.includes(group.status) ? (
                <button
                  type="button"
                  onClick={() => void join()}
                  disabled={busy === "join"}
                  className={buttonClass("primary", "md")}
                >
                  {busy === "join" ? "Đang gửi…" : "Quan tâm nhóm này"}
                </button>
              ) : null}

              {isMember && !group.is_creator ? (
                <button
                  type="button"
                  onClick={() => void leave()}
                  disabled={busy === "leave"}
                  className={buttonClass("secondary", "md")}
                >
                  Rời nhóm
                </button>
              ) : null}

              {group.has_rfq ? (
                <Link href={`/groups/${groupId}/compare`} className={buttonClass("primary", "md")}>
                  <Scale size={16} aria-hidden />
                  So sánh báo giá
                </Link>
              ) : null}

              {group.can_manage && nextStatus ? (
                <button
                  type="button"
                  onClick={() => (nextStatus === "closed" ? setConfirm("close") : void advance())}
                  disabled={busy === "status"}
                  className={buttonClass("secondary", "md")}
                >
                  Chuyển sang: {GROUP_STATUS_LABEL[nextStatus]}
                </button>
              ) : null}

              {group.can_manage && group.status !== "cancelled" && group.status !== "closed" ? (
                <button
                  type="button"
                  onClick={() => setConfirm("cancel")}
                  disabled={busy === "cancel"}
                  className={buttonClass("ghost", "md")}
                >
                  Hủy nhóm
                </button>
              ) : null}

              {!user ? (
                <Link href={`/login?next=/groups/${groupId}`} className={buttonClass("secondary", "md")}>
                  Đăng nhập để tham gia
                </Link>
              ) : null}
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
          </Card>

          {group.aggregate ? (
            <Card className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-ink">Nhu cầu tổng hợp của nhóm</h2>
                <DemoBadge label="Tổng hợp minh họa" />
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-3 sm:gap-4">
                <div className="flex items-baseline justify-between gap-3 sm:block">
                  <p className="text-[11px] uppercase tracking-wide text-muted">Thành viên có ước tính</p>
                  <p className="tabular shrink-0 text-lg font-semibold text-brand-900 sm:mt-1">
                    {group.aggregate.members_with_assessment}
                  </p>
                </div>
                <div className="flex items-baseline justify-between gap-3 sm:block">
                  <p className="text-[11px] uppercase tracking-wide text-muted">Công suất tham chiếu</p>
                  <p className="tabular shrink-0 text-lg font-semibold text-brand-900 sm:mt-1">
                    {formatNumber(group.aggregate.total_estimated_capacity_kwp, 1)} kWp
                  </p>
                </div>
                <div className="flex items-baseline justify-between gap-3 sm:block">
                  <p className="text-[11px] uppercase tracking-wide text-muted">Hóa đơn bình quân</p>
                  <p className="tabular shrink-0 text-lg font-semibold text-brand-900 sm:mt-1">
                    {formatVnd(group.aggregate.average_monthly_bill)}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-muted">{group.aggregate.note}</p>
            </Card>
          ) : null}

          {group.has_rfq && rfq ? (
            <Card className="p-5">
              <div className="flex items-center gap-2">
                <FileText size={16} className="text-brand-700" aria-hidden />
                <h2 className="text-sm font-semibold text-ink">Yêu cầu báo giá của nhóm</h2>
              </div>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-soft">
                {rfq.requirements}
              </p>
              <dl className="mt-4 grid gap-3 border-t border-line pt-3 text-[13px] sm:grid-cols-2">
                <div>
                  <dt className="text-muted">Hạn nhận báo giá</dt>
                  <dd className="font-medium text-ink">{formatDateTime(rfq.submission_deadline)}</dd>
                </div>
                <div>
                  <dt className="text-muted">Tài liệu yêu cầu</dt>
                  <dd className="text-ink">{rfq.required_documents.join(", ") || "Không yêu cầu"}</dd>
                </div>
              </dl>
              {quotes.length > 0 ? (
                <div className="mt-4 border-t border-line pt-3">
                  <p className="text-[13px] text-muted">
                    Đã nhận <span className="font-medium text-ink">{quotes.length}</span> báo giá.{" "}
                    <Link href={`/groups/${groupId}/compare`} className="font-medium text-brand-700 hover:text-brand-900">
                      Mở bảng so sánh
                      <ArrowRight size={13} className="ml-1 inline" aria-hidden />
                    </Link>
                  </p>
                </div>
              ) : (
                <p className="mt-3 text-[13px] text-muted">
                  Chưa có báo giá nào. Nhà cung cấp đã đăng ký có thể xem yêu cầu này trong bảng điều
                  khiển EPC.
                </p>
              )}
            </Card>
          ) : null}

          {group.can_manage && !group.has_rfq ? (
            <Card className="p-5">
              <h2 className="text-sm font-semibold text-ink">Bước tiếp theo cho người tạo nhóm</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">
                Cần ít nhất 2 thành viên quan tâm trước khi gửi yêu cầu báo giá. Bạn có thể chuẩn hóa
                yêu cầu ở bước “Đang chuẩn hóa”, sau đó gửi RFQ.
              </p>
              <button
                type="button"
                onClick={() => setRfqOpen(true)}
                disabled={group.member_count < 2}
                className={buttonClass("primary", "md", "mt-3")}
              >
                Tạo yêu cầu báo giá
              </button>
              {group.member_count < 2 ? (
                <p className="mt-2 text-[11px] text-muted">
                  Cần thêm {2 - group.member_count} thành viên quan tâm.
                </p>
              ) : null}
            </Card>
          ) : null}
        </div>

        <div className="space-y-4">
          {isCustomer ? (
            <Card className="p-5">
              <h2 className="text-sm font-semibold text-ink">Lựa chọn của bạn trong nhóm</h2>
              {isMember && membership ? (
                <div className="mt-3 space-y-4">
                  <Field
                    label="Bản ước tính gắn với nhóm"
                    htmlFor="membership-assessment"
                    hint="Bản ước tính chỉ dùng để tổng hợp nhu cầu, không chia sẻ hóa đơn chi tiết cho nhà cung cấp."
                  >
                    <Select
                      id="membership-assessment"
                      value={membership.assessment_id ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (!value) return;
                        void saveMembership({ assessment_id: Number(value) });
                      }}
                    >
                      <option value="">Chưa gắn bản ước tính</option>
                      {assessments.map((assessment) => (
                        <option key={assessment.id} value={assessment.id}>
                          #{assessment.id} · {formatVnd(assessment.monthly_bill)}/tháng ·{" "}
                          {assessment.province}
                        </option>
                      ))}
                    </Select>
                  </Field>

                  <label className="flex items-start gap-3 text-[13px] leading-relaxed text-ink-soft">
                    <input
                      type="checkbox"
                      checked={membership.share_contact_with_epc}
                      onChange={(event) =>
                        void saveMembership({ share_contact_with_epc: event.target.checked })
                      }
                      className="mt-1 h-4 w-4 rounded border-line-strong text-brand-700"
                    />
                    <span>
                      Cho phép nhà cung cấp EPC nhận báo giá thấy số điện thoại của tôi. Mặc định là
                      không chia sẻ.
                    </span>
                  </label>

                  {assessments.length === 0 ? (
                    <Alert tone="info">
                      Bạn chưa có bản ước tính nào.{" "}
                      <Link href="/solar-check" className="font-medium underline">
                        Chạy Solar Check
                      </Link>{" "}
                      để tạo trước khi gắn vào nhóm.
                    </Alert>
                  ) : null}
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  <p className="text-[13px] leading-relaxed text-muted">
                    Bạn chưa tham gia nhóm này. Tham gia chỉ là bày tỏ quan tâm và có thể rời bất kỳ
                    lúc nào trước khi nhóm gửi yêu cầu báo giá.
                  </p>
                  {JOINABLE.includes(group.status) ? (
                    <button
                      type="button"
                      onClick={() => void join()}
                      disabled={busy === "join"}
                      className={buttonClass("primary", "sm")}
                    >
                      Tham gia nhóm
                    </button>
                  ) : (
                    <Alert tone="info">Nhóm đã qua bước tập hợp nên không nhận thành viên mới.</Alert>
                  )}
                </div>
              )}
            </Card>
          ) : null}

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-ink">Gợi ý bước tiếp theo</h2>
            <ul className="mt-3 space-y-2.5">
              {(group.next_actions ?? []).map((action) => (
                <li key={action} className="flex gap-2 text-[13px] leading-relaxed text-muted">
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-brand-600" aria-hidden />
                  {action}
                </li>
              ))}
              {(group.next_actions ?? []).length === 0 ? (
                <li className="text-[13px] text-muted">Chưa có gợi ý nào cho trạng thái hiện tại.</li>
              ) : null}
            </ul>
          </Card>

          <Card className="border-brand-200 bg-brand-50 p-5">
            <h2 className="text-sm font-semibold text-brand-900">Điều nhóm này không làm</h2>
            <ul className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-ink-soft">
              <li>· Không cam kết giảm giá hay mức tiết kiệm cụ thể.</li>
              <li>· Không thu tiền, không góp vốn, không đồng sở hữu công trình.</li>
              <li>· Không ký hợp đồng thay bất kỳ thành viên nào.</li>
              <li>· Không xếp hạng nhà cung cấp hay chọn nhà cung cấp thay bạn.</li>
            </ul>
          </Card>

          {quotes.length > 0 ? (
            <Card className="p-5">
              <h2 className="text-sm font-semibold text-ink">Báo giá đã nhận</h2>
              <p className="mt-1 text-[11px] text-muted">
                Bảng đầy đủ có đánh dấu trường còn thiếu.
              </p>
              <ul className="mt-3 divide-y divide-line">
                {quotes.map((quote) => (
                  <li key={quote.id} className="py-2.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[13px] font-medium text-ink">{quote.epc_name}</span>
                      <span className="tabular shrink-0 text-[13px] text-ink">
                        {formatVnd(quote.total_price)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {quote.epc_is_verified ? "Đã xác minh hồ sơ" : "Chưa xác minh hồ sơ"} ·{" "}
                      {quote.completeness}% trường bắt buộc
                      {quote.missing_fields.length > 0
                        ? ` · thiếu ${quote.missing_fields.length} mục`
                        : ""}
                    </p>
                  </li>
                ))}
              </ul>
              <Link
                href={`/groups/${groupId}/compare`}
                className={buttonClass("secondary", "sm", "mt-3 w-full")}
              >
                Mở bảng so sánh đầy đủ
              </Link>
            </Card>
          ) : (
            <EmptyState
              icon={<Info size={20} aria-hidden />}
              title="Chưa có báo giá"
              description="Khi nhóm gửi yêu cầu báo giá, các nhà cung cấp EPC đã đăng ký có thể phản hồi. Nền tảng không tự chọn nhà cung cấp."
            />
          )}
        </div>
      </div>

      <Modal
        open={rfqOpen}
        onClose={() => setRfqOpen(false)}
        title="Tạo yêu cầu báo giá"
        description="Yêu cầu này được gửi tới các nhà cung cấp EPC đã đăng ký. Nội dung nên mô tả nhu cầu chung, không nêu thông tin cá nhân."
        wide
      >
        <form className="space-y-4" onSubmit={onCreateRfq} noValidate>
          {rfqError ? <Alert tone="danger">{rfqError}</Alert> : null}

          <Field
            label="Nội dung yêu cầu"
            htmlFor="rfq-requirements"
            hint="Tối thiểu 20 ký tự. Nêu công suất dự kiến, loại mái, phạm vi công việc và yêu cầu bảo hành."
            required
          >
            <Textarea
              id="rfq-requirements"
              value={rfqForm.requirements}
              onChange={(event) =>
                setRfqForm((current) => ({ ...current, requirements: event.target.value }))
              }
              minLength={20}
              rows={6}
              required
            />
          </Field>

          <Field
            label="Tài liệu yêu cầu"
            htmlFor="rfq-documents"
            hint="Mỗi dòng một tài liệu."
          >
            <Textarea
              id="rfq-documents"
              value={rfqForm.required_documents}
              onChange={(event) =>
                setRfqForm((current) => ({ ...current, required_documents: event.target.value }))
              }
              rows={4}
            />
          </Field>

          <Field label="Hạn nhận báo giá" htmlFor="rfq-deadline" required>
            <Input
              id="rfq-deadline"
              type="datetime-local"
              value={rfqForm.submission_deadline}
              onChange={(event) =>
                setRfqForm((current) => ({ ...current, submission_deadline: event.target.value }))
              }
              required
            />
          </Field>

          <Alert tone="warning">
            Gửi yêu cầu báo giá sẽ chuyển nhóm sang trạng thái “Đang nhận báo giá” và đóng cổng tham
            gia mới.
          </Alert>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRfqOpen(false)}
              className={buttonClass("secondary", "md")}
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy === "rfq"}
              className={buttonClass("primary", "md")}
            >
              {busy === "rfq" ? "Đang gửi…" : "Gửi yêu cầu báo giá"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === "cancel" ? "Hủy nhóm này?" : "Kết thúc nhóm này?"}
      >
        <p className="text-sm leading-relaxed text-ink-soft">
          {confirm === "cancel"
            ? "Nhóm sẽ chuyển sang trạng thái Đã hủy. Thành viên không thể tham gia lại và nhóm không nhận thêm báo giá. Hành động này không thể hoàn tác."
            : "Nhóm sẽ chuyển sang trạng thái Đã kết thúc. Thông tin nhóm và báo giá đã nhận vẫn được giữ để đối chiếu."}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirm(null)}
            className={buttonClass("secondary", "md")}
          >
            Quay lại
          </button>
          <button
            type="button"
            disabled={busy === "cancel" || busy === "status"}
            onClick={() => {
              const action = confirm;
              setConfirm(null);
              if (action === "cancel") void cancelGroup();
              if (action === "close") void advance();
            }}
            className={buttonClass(confirm === "cancel" ? "danger" : "primary", "md")}
          >
            {confirm === "cancel" ? "Hủy nhóm" : "Kết thúc nhóm"}
          </button>
        </div>
      </Modal>
    </div>
  );
}
