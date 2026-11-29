"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Calculator, FileWarning, ShieldAlert, Trash2, Users } from "lucide-react";

import { RequireAuth, useAuth } from "@/components/auth";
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
  StatusBadge,
  Textarea,
  buttonClass,
} from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { formatDate, formatDateTime, formatVnd } from "@/lib/format";
import type { Assessment, Complaint, Group, GroupPage } from "@/lib/types";

type Tab = "groups" | "assessments" | "complaints" | "data";

function AccountContent() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("groups");

  const [groups, setGroups] = useState<Group[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [complaintForm, setComplaintForm] = useState({ subject: "", body: "", related_group_id: "" });
  const [deletionConfirm, setDeletionConfirm] = useState("");
  const [deletionDone, setDeletionDone] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [groupData, assessmentData, complaintData] = await Promise.all([
        api<GroupPage>("/groups?mine=true&page_size=50"),
        api<Assessment[]>("/assessments"),
        api<{ items: Complaint[] }>("/account/complaints"),
      ]);
      setGroups(groupData.items);
      setAssessments(assessmentData);
      setComplaints(complaintData.items);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Không tải được dữ liệu tài khoản.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function deleteAssessment(id: number) {
    setBusy(`assessment-${id}`);
    setError(null);
    try {
      await api(`/assessments/${id}`, { method: "DELETE" });
      setNotice("Đã xóa bản ước tính.");
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Không xóa được bản ước tính.");
    } finally {
      setBusy(null);
    }
  }

  async function createComplaint(event: React.FormEvent) {
    event.preventDefault();
    setBusy("complaint");
    setError(null);
    try {
      await api("/complaints", {
        method: "POST",
        body: JSON.stringify({
          subject: complaintForm.subject.trim(),
          body: complaintForm.body.trim(),
          related_group_id: complaintForm.related_group_id
            ? Number(complaintForm.related_group_id)
            : null,
        }),
      });
      setComplaintForm({ subject: "", body: "", related_group_id: "" });
      setNotice("Đã gửi khiếu nại. Quản trị viên sẽ xem xét và phản hồi trong hệ thống.");
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Không gửi được khiếu nại.");
    } finally {
      setBusy(null);
    }
  }

  async function requestDeletion(event: React.FormEvent) {
    event.preventDefault();
    setBusy("deletion");
    setError(null);
    try {
      await api("/account/deletion-request", { method: "POST" });
      // Do not clear the client session here: signing out would unmount this page and
      // the visitor would never read the confirmation. The account is already locked
      // server-side, so every later request (and any reload) is rejected with 401.
      setDeletionDone(true);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Không gửi được yêu cầu xóa dữ liệu.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="max-w-2xl space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">Tài khoản</p>
        <h1 className="text-3xl font-semibold text-brand-950">{user?.full_name}</h1>
        <p className="text-sm text-muted">
          {user?.email}
          {user?.phone ? ` · ${user.phone}` : ""}
        </p>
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

      <div className="mt-6">
        <Tabs
          tabs={[
            { id: "groups", label: "Nhóm của tôi", count: groups.length },
            { id: "assessments", label: "Bản ước tính", count: assessments.length },
            { id: "complaints", label: "Khiếu nại", count: complaints.length },
            { id: "data", label: "Dữ liệu cá nhân" },
          ]}
          active={tab}
          onChange={(id) => setTab(id as Tab)}
        />
      </div>

      {loading ? (
        <Spinner label="Đang tải dữ liệu tài khoản…" />
      ) : tab === "groups" ? (
        <div className="mt-5 space-y-3">
          {groups.length === 0 ? (
            <EmptyState
              icon={<Users size={22} aria-hidden />}
              title="Bạn chưa tham gia nhóm nào"
              description="Tìm một nhóm ở khu vực của bạn, hoặc tự tạo nhóm đầu tiên cho khu phố. Tham gia là bày tỏ quan tâm, không phải cam kết mua."
              action={
                <Link href="/groups" className={buttonClass("primary", "sm")}>
                  Xem nhóm đang mở
                </Link>
              }
            />
          ) : (
            groups.map((group) => (
              <Card key={group.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">
                      <Link href={`/groups/${group.id}`} className="hover:text-brand-800">
                        {group.name}
                      </Link>
                    </h2>
                    <p className="mt-0.5 text-xs text-muted">
                      {[group.district, group.province].filter(Boolean).join(", ")} ·{" "}
                      {group.member_count}/{group.target_members} thành viên
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={group.status} />
                    {group.is_demo ? <DemoBadge /> : null}
                    {group.is_creator ? <Badge tone="brand">Người tạo nhóm</Badge> : null}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                  <Link href={`/groups/${group.id}`} className={buttonClass("secondary", "sm")}>
                    Xem nhóm
                  </Link>
                  {group.has_rfq ? (
                    <Link href={`/groups/${group.id}/compare`} className={buttonClass("ghost", "sm")}>
                      So sánh báo giá
                    </Link>
                  ) : null}
                </div>
              </Card>
            ))
          )}
        </div>
      ) : tab === "assessments" ? (
        <div className="mt-5 space-y-3">
          {assessments.length === 0 ? (
            <EmptyState
              icon={<Calculator size={22} aria-hidden />}
              title="Chưa có bản ước tính nào"
              description="Chạy Solar Check để xem công suất đề xuất, sản lượng, chi phí tham chiếu và thời gian hoàn vốn — kèm toàn bộ giả định."
              action={
                <Link href="/solar-check" className={buttonClass("primary", "sm")}>
                  Chạy Solar Check
                </Link>
              }
            />
          ) : (
            assessments.map((assessment) => {
              const results = assessment.calculated_results?.results;
              return (
                <Card key={assessment.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-ink">
                        Bản ước tính #{assessment.id} · {assessment.province}
                      </h2>
                      <p className="mt-0.5 text-xs text-muted">
                        Tạo lúc {formatDateTime(assessment.created_at)} ·{" "}
                        {assessment.estimate_status === "ok" ? "Đủ dữ liệu" : "Chưa đủ dữ liệu"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteAssessment(assessment.id)}
                      disabled={busy === `assessment-${assessment.id}`}
                      className={buttonClass("ghost", "sm", "text-danger hover:bg-danger-soft")}
                    >
                      <Trash2 size={14} aria-hidden />
                      Xóa
                    </button>
                  </div>

                  {results ? (
                    <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3 text-[13px] sm:grid-cols-4">
                      <div>
                        <dt className="text-muted">Công suất</dt>
                        <dd className="tabular font-medium text-ink">
                          {results.capacity_kwp.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} kWp
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted">Sản lượng/năm</dt>
                        <dd className="tabular font-medium text-ink">
                          {results.annual_production_kwh.toLocaleString("vi-VN")} kWh
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted">Tiết kiệm/năm</dt>
                        <dd className="tabular font-medium text-ink">
                          {formatVnd(results.annual_savings_vnd)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted">Hoàn vốn đơn giản</dt>
                        <dd className="tabular font-medium text-ink">
                          {results.simple_payback_years
                            ? `${results.simple_payback_years.toLocaleString("vi-VN", {
                                maximumFractionDigits: 1,
                              })} năm`
                            : "—"}
                        </dd>
                      </div>
                    </dl>
                  ) : (
                    <p className="mt-3 border-t border-line pt-3 text-[13px] text-muted">
                      Bản ước tính này chưa đủ dữ liệu để tính kết quả.
                    </p>
                  )}

                  <p className="mt-3 text-[11px] leading-relaxed text-muted">
                    Dữ liệu minh họa – cần xác minh bằng khảo sát và báo giá thực tế.
                  </p>
                </Card>
              );
            })
          )}
        </div>
      ) : tab === "complaints" ? (
        <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:items-start">
          <div className="space-y-3">
            {complaints.length === 0 ? (
              <EmptyState
                icon={<FileWarning size={22} aria-hidden />}
                title="Chưa có khiếu nại nào"
                description="Nếu một báo giá thiếu thông tin hoặc một nhóm xử lý chưa đúng, bạn có thể gửi khiếu nại để quản trị viên xem xét."
              />
            ) : (
              complaints.map((complaint) => (
                <Card key={complaint.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h2 className="text-sm font-semibold text-ink">{complaint.subject}</h2>
                    <Badge tone={complaint.status === "resolved" ? "success" : "warning"}>
                      {complaint.status === "resolved" ? "Đã xử lý" : "Đang mở"}
                    </Badge>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-muted">
                    {complaint.body}
                  </p>
                  {complaint.admin_note ? (
                    <p className="mt-3 rounded-md bg-brand-50 px-3 py-2 text-[12px] leading-relaxed text-brand-800">
                      Phản hồi của quản trị viên: {complaint.admin_note}
                    </p>
                  ) : null}
                  <p className="mt-2 text-[11px] text-muted">Gửi lúc {formatDateTime(complaint.created_at)}</p>
                </Card>
              ))
            )}
          </div>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-ink">Gửi khiếu nại</h2>
            <form className="mt-3 space-y-3" onSubmit={createComplaint} noValidate>
              <Field label="Tiêu đề" htmlFor="complaint-subject" required>
                <Input
                  id="complaint-subject"
                  value={complaintForm.subject}
                  onChange={(event) =>
                    setComplaintForm((current) => ({ ...current, subject: event.target.value }))
                  }
                  minLength={5}
                  required
                />
              </Field>
              <Field label="Nội dung" htmlFor="complaint-body" required>
                <Textarea
                  id="complaint-body"
                  rows={5}
                  value={complaintForm.body}
                  onChange={(event) =>
                    setComplaintForm((current) => ({ ...current, body: event.target.value }))
                  }
                  minLength={10}
                  required
                />
              </Field>
              <Field label="Nhóm liên quan" htmlFor="complaint-group" hint="Không bắt buộc.">
                <select
                  id="complaint-group"
                  value={complaintForm.related_group_id}
                  onChange={(event) =>
                    setComplaintForm((current) => ({
                      ...current,
                      related_group_id: event.target.value,
                    }))
                  }
                  className="h-10 w-full rounded-md border border-line-strong bg-white px-3 text-sm text-ink"
                >
                  <option value="">Không gắn nhóm cụ thể</option>
                  {groups.map((group) => (
                    <option key={group.id} value={group.id}>
                      {group.name}
                    </option>
                  ))}
                </select>
              </Field>
              <button
                type="submit"
                disabled={busy === "complaint"}
                className={buttonClass("primary", "md", "w-full")}
              >
                {busy === "complaint" ? "Đang gửi…" : "Gửi khiếu nại"}
              </button>
            </form>
          </Card>
        </div>
      ) : (
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-ink">Quyền đối với dữ liệu của bạn</h2>
            <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-muted">
              <li>· Bạn có thể xóa từng bản ước tính bất kỳ lúc nào (trừ khi đang gắn với nhóm).</li>
              <li>· Thông tin liên hệ chỉ được chia sẻ với nhà cung cấp khi bạn chủ động bật.</li>
              <li>· Yêu cầu xóa dữ liệu sẽ khóa tài khoản ngay lập tức.</li>
              <li>
                · Chi tiết được mô tả trong{" "}
                <Link href="/privacy" className="font-medium text-brand-700 hover:text-brand-900">
                  chính sách quyền riêng tư
                </Link>
                .
              </li>
            </ul>
          </Card>

          <Card className="border-danger/20 p-5">
            <div className="flex items-center gap-2">
              <ShieldAlert size={16} className="text-danger" aria-hidden />
              <h2 className="text-sm font-semibold text-danger">Yêu cầu xóa dữ liệu</h2>
            </div>

            {deletionDone ? (
              <div className="space-y-3">
                <Alert tone="warning" title="Đã ghi nhận yêu cầu">
                  Tài khoản đã bị khóa và phiên đăng nhập không còn dùng được. Trong bản MVP, việc
                  xóa dữ liệu được quản trị viên xử lý thủ công theo thời hạn lưu trữ pháp lý.
                </Alert>
                <Link href="/" className={buttonClass("secondary", "md")}>
                  Về trang chủ
                </Link>
              </div>
            ) : (
              <form className="mt-3 space-y-3" onSubmit={requestDeletion} noValidate>
                <p className="text-[13px] leading-relaxed text-muted">
                  Hành động này khóa tài khoản ngay lập tức và không thể hoàn tác từ phía bạn. Gõ{" "}
                  <code className="rounded bg-canvas px-1 py-0.5 font-mono text-[11px]">XOA</code> để
                  xác nhận.
                </p>
                <Field label="Xác nhận" htmlFor="deletion-confirm">
                  <Input
                    id="deletion-confirm"
                    value={deletionConfirm}
                    onChange={(event) => setDeletionConfirm(event.target.value)}
                    placeholder="XOA"
                  />
                </Field>
                <button
                  type="submit"
                  disabled={deletionConfirm !== "XOA" || busy === "deletion"}
                  className={buttonClass("danger", "md", "w-full")}
                >
                  <AlertTriangle size={15} aria-hidden />
                  {busy === "deletion" ? "Đang gửi…" : "Gửi yêu cầu xóa dữ liệu"}
                </button>
              </form>
            )}
          </Card>

          <Card className="p-5 lg:col-span-2">
            <h2 className="text-sm font-semibold text-ink">Thông tin hồ sơ</h2>
            <dl className="mt-3 grid gap-3 text-[13px] sm:grid-cols-2">
              <div>
                <dt className="text-muted">Họ và tên</dt>
                <dd className="font-medium text-ink">{user?.full_name}</dd>
              </div>
              <div>
                <dt className="text-muted">Email</dt>
                <dd className="text-ink">{user?.email}</dd>
              </div>
              <div>
                <dt className="text-muted">Số điện thoại</dt>
                <dd className="text-ink">{user?.phone || "Chưa cung cấp"}</dd>
              </div>
              <div>
                <dt className="text-muted">Ngày tạo tài khoản</dt>
                <dd className="text-ink">{formatDate(user?.created_at)}</dd>
              </div>
            </dl>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function AccountPage() {
  return (
    <RequireAuth role="customer">
      <AccountContent />
    </RequireAuth>
  );
}
