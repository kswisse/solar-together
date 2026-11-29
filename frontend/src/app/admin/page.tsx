"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ClipboardList, Gavel, ShieldCheck, Users } from "lucide-react";

import { RequireAuth } from "@/components/auth";
import { Tabs } from "@/components/pagination";
import {
  Alert,
  Badge,
  Card,
  DemoBadge,
  EmptyState,
  Spinner,
  StatusBadge,
  buttonClass,
} from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { VERIFICATION_LABEL, formatDateTime, formatVnd } from "@/lib/format";
import type { AuditEntry, Complaint, EpcProfile, Group, Quote } from "@/lib/types";

interface Overview {
  users: { total: number; customers: number; epcs: number; admins: number; suspended: number };
  groups: {
    total: number;
    gathering: number;
    receiving_quotes: number;
    comparing: number;
    by_status: Record<string, number>;
  };
  quotes: { total: number; missing_information: number };
  pending_verifications: number;
  open_complaints: number;
}

interface EpcRow {
  id: number;
  user_id: number;
  full_name: string;
  email: string;
  status: string;
  created_at: string;
  quote_count: number;
  profile: EpcProfile;
}

interface ListResult<T> {
  items: T[];
  total: number;
  limited: boolean;
}

interface UserRow {
  id: number;
  full_name: string;
  email: string;
  role: string;
  status: string;
  created_at: string;
  is_demo: boolean;
}

interface GroupRow extends Group {
  creator: { id: number; full_name: string; email: string } | null;
}

interface QuoteRow {
  quote: Quote;
  group: { id: number; name: string };
  rfq_id: number;
}

interface ComplaintRow extends Complaint {
  reporter: { id: number; full_name: string; email: string } | null;
}

type Tab = "overview" | "epcs" | "users" | "groups" | "quotes" | "complaints" | "audit";

export default function AdminPage() {
  return (
    <RequireAuth role="admin">
      <AdminDashboard />
    </RequireAuth>
  );
}

function AdminDashboard() {
  const [tab, setTab] = useState<Tab>("overview");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [epcs, setEpcs] = useState<EpcRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [quotes, setQuotes] = useState<QuoteRow[]>([]);
  const [complaints, setComplaints] = useState<ComplaintRow[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [totals, setTotals] = useState<Record<string, { shown: number; total: number }>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [reviewNote, setReviewNote] = useState<Record<number, string>>({});
  const [complaintNote, setComplaintNote] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [o, e, u, g, q, c, a] = await Promise.all([
        api<Overview>("/admin/overview"),
        api<ListResult<EpcRow>>("/admin/epcs"),
        api<ListResult<UserRow>>("/admin/users"),
        api<ListResult<GroupRow>>("/admin/groups"),
        api<ListResult<QuoteRow>>("/admin/quotes"),
        api<ListResult<ComplaintRow>>("/admin/complaints"),
        api<{ items: AuditEntry[] }>("/admin/audit-log"),
      ]);
      setOverview(o);
      setEpcs(e.items);
      setUsers(u.items);
      setGroups(g.items);
      setQuotes(q.items);
      setComplaints(c.items);
      setAudit(a.items);
      setTotals({
        users: { shown: u.items.length, total: u.total },
        groups: { shown: g.items.length, total: g.total },
        quotes: { shown: q.items.length, total: q.total },
        complaints: { shown: c.items.length, total: c.total },
      });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Không tải được dữ liệu quản trị.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(key: string, action: () => Promise<void>, message: string) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(message);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Thao tác không thành công.");
    } finally {
      setBusy(null);
    }
  }

  function reviewEpc(epc: EpcRow, decision: "approved" | "rejected") {
    const note = reviewNote[epc.id]?.trim() ?? "";
    if (note.length < 5) {
      setError("Vui lòng nhập lý do xét duyệt (ít nhất 5 ký tự).");
      return Promise.resolve();
    }
    const revoking = decision === "rejected" && epc.profile.verification_status === "verified";
    return run(
      `epc-${epc.id}`,
      () =>
        api(`/admin/epcs/${epc.id}/review`, {
          method: "POST",
          body: JSON.stringify({ decision, note }),
        }).then(() => undefined),
      revoking
        ? "Đã thu hồi xác minh của nhà cung cấp."
        : decision === "approved"
          ? "Đã xác minh hồ sơ nhà cung cấp."
          : "Đã từ chối hồ sơ xác minh.",
    );
  }

  function setUserStatus(row: UserRow, status: "active" | "suspended") {
    return run(
      `user-${row.id}`,
      () =>
        api(`/admin/users/${row.id}/status`, {
          method: "PATCH",
          body: JSON.stringify({ status }),
        }).then(() => undefined),
      status === "suspended" ? `Đã tạm khóa ${row.email}.` : `Đã kích hoạt lại ${row.email}.`,
    );
  }

  function resolveComplaint(row: ComplaintRow) {
    return run(
      `complaint-${row.id}`,
      () =>
        api(`/admin/complaints/${row.id}`, {
          method: "PATCH",
          body: JSON.stringify({ admin_note: complaintNote[row.id]?.trim() || null }),
        }).then(() => undefined),
      "Đã đánh dấu khiếu nại là đã xử lý.",
    );
  }

  const pendingEpcs = epcs.filter((row) => row.profile.verification_status === "pending");
  const openComplaints = complaints.filter((row) => row.status === "open");
  const truncationNote = (key: string) => {
    const entry = totals[key];
    if (!entry || entry.total <= entry.shown) return null;
    return (
      <p className="text-[11px] text-muted">
        Hiển thị {entry.shown} trên {entry.total}. Danh sách quản trị giới hạn 200 bản ghi gần nhất.
      </p>
    );
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">Quản trị</p>
          <h1 className="text-3xl font-semibold text-brand-950">Bảng điều khiển vận hành</h1>
          <p className="text-sm leading-relaxed text-muted">
            Mọi hành động dưới đây được kiểm tra quyền ở máy chủ và ghi vào nhật ký kiểm toán.
          </p>
        </div>
        <Badge tone="brand">
          <ShieldCheck size={12} aria-hidden />
          Quyền quản trị
        </Badge>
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
            { id: "overview", label: "Tổng quan" },
            { id: "epcs", label: "Xác minh EPC", count: pendingEpcs.length },
            { id: "users", label: "Người dùng", count: users.length },
            { id: "groups", label: "Nhóm", count: groups.length },
            { id: "quotes", label: "Báo giá", count: quotes.length },
            { id: "complaints", label: "Khiếu nại", count: openComplaints.length },
            { id: "audit", label: "Nhật ký kiểm toán" },
          ]}
          active={tab}
          onChange={(id) => setTab(id as Tab)}
        />
      </div>

      {loading ? (
        <Spinner label="Đang tải dữ liệu quản trị…" />
      ) : tab === "overview" && overview ? (
        <div className="mt-5 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Khách hàng", value: overview.users.customers },
              { label: "Nhà cung cấp EPC", value: overview.users.epcs },
              { label: "Hồ sơ chờ xác minh", value: overview.pending_verifications },
              { label: "Khiếu nại đang mở", value: overview.open_complaints },
              { label: "Nhóm mua chung", value: overview.groups.total },
              { label: "Báo giá đã nhận", value: overview.quotes.total },
              { label: "Báo giá thiếu thông tin", value: overview.quotes.missing_information },
              { label: "Quản trị viên", value: overview.users.admins },
            ].map((item) => (
              <Card key={item.label} className="p-4">
                <p className="text-[11px] uppercase tracking-wide text-muted">{item.label}</p>
                <p className="tabular mt-1 text-2xl font-semibold text-brand-900">{item.value}</p>
              </Card>
            ))}
          </div>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-ink">Nhóm theo trạng thái</h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(overview.groups.by_status).map(([status, count]) => (
                <li key={status} className="flex items-center justify-between rounded-md bg-canvas px-3 py-2 text-[13px]">
                  <StatusBadge status={status as Group["status"]} />
                  <span className="tabular font-medium text-ink">{count}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Alert tone="info" title="Giới hạn của bản MVP">
            Bản demo dùng dữ liệu minh họa. Các hành động quản trị dưới đây thay đổi dữ liệu thật
            trong cơ sở dữ liệu demo, không phải thao tác trên hệ thống thật.
          </Alert>
        </div>
      ) : tab === "epcs" ? (
        <div className="mt-5 space-y-3">
          {epcs.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck size={22} aria-hidden />}
              title="Chưa có nhà cung cấp nào"
              description="Nhà cung cấp đăng ký qua trang Đăng ký. Hồ sơ gửi xác minh sẽ xuất hiện ở đây."
            />
          ) : (
            epcs.map((row) => (
              <Card key={row.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">{row.profile.company_name}</h2>
                    <p className="mt-0.5 text-xs text-muted">
                      {row.full_name} · {row.email} · đăng ký {formatDateTime(row.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={row.profile.is_verified ? "success" : "neutral"}>
                      {VERIFICATION_LABEL[row.profile.verification_status]}
                    </Badge>
                    {row.email.includes("@demo.") ? <DemoBadge label="Tài khoản demo" /> : null}
                  </div>
                </div>

                {row.profile.verification_documents && row.profile.verification_documents.length > 0 ? (
                  <div className="mt-3 rounded-md bg-canvas px-3 py-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                      Tài liệu đã gửi
                    </p>
                    <ul className="mt-1 list-disc pl-4 text-[12px] text-ink-soft">
                      {row.profile.verification_documents.map((document) => (
                        <li key={document}>{document}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="mt-3 text-[12px] text-muted">Chưa gửi tài liệu xác minh.</p>
                )}

                {row.profile.verification_note ? (
                  <div className="mt-2 rounded-md bg-canvas px-3 py-2 text-[12px] leading-relaxed text-ink-soft">
                    <p>
                      <span className="font-medium text-ink">Lý do quyết định:</span>{" "}
                      {row.profile.verification_note}
                    </p>
                    <p className="mt-1 text-muted">
                      Người duyệt:{" "}
                      {row.profile.reviewed_by
                        ? `${row.profile.reviewed_by.full_name} (${row.profile.reviewed_by.email})`
                        : "không xác định"}
                      {" · "}
                      Thời điểm: {formatDateTime(row.profile.reviewed_at)}
                    </p>
                  </div>
                ) : null}

                {row.profile.verification_status === "unverified" ? (
                  <p className="mt-3 border-t border-line pt-3 text-[12px] text-muted">
                    Nhà cung cấp chưa gửi hồ sơ xác minh.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2 border-t border-line pt-3">
                    <label htmlFor={`note-${row.id}`} className="text-[12px] font-medium text-ink">
                      Lý do xét duyệt (bắt buộc, lưu vào nhật ký kiểm toán)
                    </label>
                    <textarea
                      id={`note-${row.id}`}
                      rows={2}
                      value={reviewNote[row.id] ?? ""}
                      onChange={(event) =>
                        setReviewNote((current) => ({ ...current, [row.id]: event.target.value }))
                      }
                      className="w-full rounded-md border border-line-strong bg-white px-3 py-2 text-[13px] text-ink"
                      placeholder="Ví dụ: Đã đối chiếu giấy phép kinh doanh số … với hồ sơ gửi kèm."
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void reviewEpc(row, "approved")}
                        disabled={busy === `epc-${row.id}`}
                        className={buttonClass("primary", "sm")}
                      >
                        <CheckCircle2 size={14} aria-hidden />
                        {row.profile.verification_status === "verified" ? "Xác nhận lại" : "Xác minh"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void reviewEpc(row, "rejected")}
                        disabled={busy === `epc-${row.id}`}
                        className={buttonClass("secondary", "sm")}
                      >
                        {row.profile.verification_status === "verified"
                          ? "Thu hồi xác minh"
                          : "Từ chối"}
                      </button>
                    </div>
                  </div>
                )}
              </Card>
            ))
          )}
        </div>
      ) : tab === "users" ? (
        <div className="mt-5 space-y-2">
          {truncationNote("users")}
          <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line bg-white">
          <table className="w-full min-w-[640px] text-left text-[13px]">
            <thead className="border-b border-line bg-canvas text-xs uppercase tracking-wide text-muted">
              <tr>
                <th scope="col" className="px-4 py-2.5">Người dùng</th>
                <th scope="col" className="px-4 py-2.5">Vai trò</th>
                <th scope="col" className="px-4 py-2.5">Trạng thái</th>
                <th scope="col" className="px-4 py-2.5 text-right">Hành động</th>
              </tr>
            </thead>
            <tbody>
              {users.map((row) => (
                <tr key={row.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-ink">{row.full_name}</p>
                    <p className="text-[11px] text-muted">{row.email}</p>
                  </td>
                  <td className="px-4 py-2.5 text-ink-soft">{row.role}</td>
                  <td className="px-4 py-2.5">
                    <Badge tone={row.status === "active" ? "success" : "danger"}>
                      {row.status === "active"
                        ? "Đang hoạt động"
                        : row.status === "pending_deletion"
                          ? "Chờ xóa dữ liệu"
                          : "Tạm khóa"}
                    </Badge>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {row.role === "admin" ? (
                      <span className="text-[11px] text-muted">Không áp dụng</span>
                    ) : row.status === "pending_deletion" ? (
                      <span className="text-[11px] text-muted">
                        Xử lý theo quy trình xóa dữ liệu thủ công
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          void setUserStatus(row, row.status === "active" ? "suspended" : "active")
                        }
                        disabled={busy === `user-${row.id}`}
                        className={buttonClass("secondary", "sm")}
                      >
                        {row.status === "active" ? "Tạm khóa" : "Kích hoạt"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      ) : tab === "groups" ? (
        <div className="mt-5 space-y-3">
          {truncationNote("groups")}
          {groups.map((group) => (
            <Card key={group.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-ink">
                    <Link href={`/groups/${group.id}`} className="hover:text-brand-800">
                      {group.name}
                    </Link>
                  </h2>
                  <p className="mt-0.5 text-xs text-muted">
                    {[group.district, group.province].filter(Boolean).join(", ")} ·{" "}
                    {group.member_count}/{group.target_members} thành viên ·{" "}
                    {group.quote_count} báo giá
                  </p>
                  {group.creator ? (
                    <p className="mt-0.5 text-[11px] text-muted">
                      Người tạo: {group.creator.full_name} ({group.creator.email})
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={group.status} />
                  {group.is_demo ? <DemoBadge /> : null}
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : tab === "quotes" ? (
        <div className="mt-5 space-y-3">
          {truncationNote("quotes")}
          {quotes.length === 0 ? (
            <EmptyState
              icon={<ClipboardList size={22} aria-hidden />}
              title="Chưa có báo giá"
              description="Báo giá do nhà cung cấp gửi cho các yêu cầu báo giá của nhóm sẽ xuất hiện ở đây."
            />
          ) : (
            quotes.map((row) => (
              <Card key={row.quote.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">{row.quote.epc_name}</h2>
                    <p className="mt-0.5 text-xs text-muted">
                      Nhóm: {row.group.name} · {formatVnd(row.quote.total_price)} · gửi{" "}
                      {formatDateTime(row.quote.created_at)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={row.quote.epc_is_verified ? "success" : "neutral"}>
                      {row.quote.epc_is_verified ? "EPC đã xác minh" : "EPC chưa xác minh"}
                    </Badge>
                    <Badge tone={row.quote.completeness === 100 ? "brand" : "warning"}>
                      {row.quote.completeness}% đầy đủ
                    </Badge>
                  </div>
                </div>
                {row.quote.missing_fields.length > 0 ? (
                  <p className="mt-2 text-[12px] text-warning">
                    Thiếu: {row.quote.missing_fields.join(", ")}.
                  </p>
                ) : null}
              </Card>
            ))
          )}
        </div>
      ) : tab === "complaints" ? (
        <div className="mt-5 space-y-3">
          {truncationNote("complaints")}
          {complaints.length === 0 ? (
            <EmptyState
              icon={<Gavel size={22} aria-hidden />}
              title="Không có khiếu nại"
              description="Khiếu nại do khách hàng hoặc nhà cung cấp gửi sẽ xuất hiện ở đây để xử lý."
            />
          ) : (
            complaints.map((row) => (
              <Card key={row.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">{row.subject}</h2>
                    <p className="mt-0.5 text-xs text-muted">
                      {row.reporter ? `${row.reporter.full_name} (${row.reporter.email})` : "Không rõ người gửi"}{" "}
                      · {formatDateTime(row.created_at)}
                    </p>
                  </div>
                  <Badge tone={row.status === "resolved" ? "success" : "warning"}>
                    {row.status === "resolved" ? "Đã xử lý" : "Đang mở"}
                  </Badge>
                </div>
                <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-ink-soft">
                  {row.body}
                </p>
                {row.admin_note ? (
                  <p className="mt-2 rounded-md bg-brand-50 px-3 py-2 text-[12px] text-brand-800">
                    Phản hồi: {row.admin_note}
                  </p>
                ) : null}

                {row.status === "open" ? (
                  <div className="mt-3 space-y-2 border-t border-line pt-3">
                    <label htmlFor={`complaint-${row.id}`} className="text-[12px] font-medium text-ink">
                      Ghi chú xử lý
                    </label>
                    <textarea
                      id={`complaint-${row.id}`}
                      rows={2}
                      value={complaintNote[row.id] ?? ""}
                      onChange={(event) =>
                        setComplaintNote((current) => ({ ...current, [row.id]: event.target.value }))
                      }
                      className="w-full rounded-md border border-line-strong bg-white px-3 py-2 text-[13px] text-ink"
                      placeholder="Mô tả hành động đã thực hiện."
                    />
                    <button
                      type="button"
                      onClick={() => void resolveComplaint(row)}
                      disabled={busy === `complaint-${row.id}`}
                      className={buttonClass("primary", "sm")}
                    >
                      Đánh dấu đã xử lý
                    </button>
                  </div>
                ) : null}
              </Card>
            ))
          )}
        </div>
      ) : (
        <div className="mt-5 overflow-x-auto rounded-[var(--radius-card)] border border-line bg-white">
          {audit.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<Users size={22} aria-hidden />}
                title="Chưa có bản ghi kiểm toán"
                description="Các hành động quan trọng như xác minh EPC, đổi trạng thái nhóm và gửi RFQ sẽ được ghi lại ở đây."
              />
            </div>
          ) : (
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <thead className="border-b border-line bg-canvas text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th scope="col" className="px-4 py-2.5">Thời điểm</th>
                  <th scope="col" className="px-4 py-2.5">Hành động</th>
                  <th scope="col" className="px-4 py-2.5">Đối tượng</th>
                  <th scope="col" className="px-4 py-2.5">Người thực hiện</th>
                </tr>
              </thead>
              <tbody>
                {audit.map((entry) => (
                  <tr key={entry.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-2.5 text-muted">{formatDateTime(entry.created_at)}</td>
                    <td className="px-4 py-2.5 font-mono text-[12px] text-ink">{entry.action}</td>
                    <td className="px-4 py-2.5 text-ink-soft">
                      {entry.entity_type}
                      {entry.entity_id ? ` #${entry.entity_id}` : ""}
                    </td>
                    <td className="px-4 py-2.5 text-ink-soft">
                      {entry.actor ? `${entry.actor.full_name} (${entry.actor.role})` : "Hệ thống"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
