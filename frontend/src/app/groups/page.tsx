"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, Filter, MapPin, Plus, Users } from "lucide-react";

import { useAuth } from "@/components/auth";
import { Modal } from "@/components/modal";
import { Pagination } from "@/components/pagination";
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
  cn,
} from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { DEMO_FORM_NOTE, DEMO_MODE } from "@/lib/demo";
import { CUSTOMER_TYPE_LABEL, daysLeft, formatDate } from "@/lib/format";
import type { Group, GroupPage, GroupStatus } from "@/lib/types";

const JOINABLE: GroupStatus[] = ["gathering", "normalizing"];

const EMPTY_FORM = {
  name: "",
  province: "",
  district: "",
  customer_segment: "household",
  description: "",
  target_members: "6",
  deadline: "",
};

export default function GroupsPage() {
  const { user } = useAuth();
  const [filters, setFilters] = useState({ province: "", segment: "", status: "", mine: false });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<GroupPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (filters.province.trim()) params.set("province", filters.province.trim());
    if (filters.segment) params.set("customer_segment", filters.segment);
    if (filters.status) params.set("status", filters.status);
    if (filters.mine) params.set("mine", "true");
    params.set("page", String(page));
    return params.toString();
  }, [filters, page]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api<GroupPage>(`/groups?${query}`));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Không tải được danh sách nhóm.");
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    void load();
  }, [load]);

  async function quickJoin(group: Group) {
    setBusyId(group.id);
    setError(null);
    try {
      await api(`/groups/${group.id}/join`, {
        method: "POST",
        body: JSON.stringify({ share_contact_with_epc: false }),
      });
      setNotice(
        "Đã ghi nhận quan tâm. Đây không phải cam kết mua — bạn có thể rời nhóm bất kỳ lúc nào.",
      );
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Không tham gia được nhóm.");
    } finally {
      setBusyId(null);
    }
  }

  async function onCreate(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    setCreating(true);
    try {
      const created = await api<Group>("/groups", {
        method: "POST",
        body: JSON.stringify({
          name: form.name.trim(),
          province: form.province.trim(),
          district: form.district.trim() || null,
          customer_segment: form.customer_segment,
          description: form.description.trim(),
          target_members: Number(form.target_members) || 5,
          deadline: form.deadline || null,
        }),
      });
      setCreateOpen(false);
      setForm(EMPTY_FORM);
      window.location.href = `/groups/${created.id}`;
    } catch (caught) {
      setFormError(caught instanceof ApiError ? caught.message : "Không tạo được nhóm.");
    } finally {
      setCreating(false);
    }
  }

  function resetFilters() {
    setFilters({ province: "", segment: "", status: "", mine: false });
    setPage(1);
  }

  const isCustomer = user?.role === "customer";

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">Solar Group</p>
          <h1 className="text-3xl font-semibold text-brand-950 sm:text-4xl">Nhóm mua chung đang mở</h1>
          <p className="text-sm leading-relaxed text-muted sm:text-base">
            Tham gia nhóm là bày tỏ quan tâm, không phải cam kết mua. Mỗi thành viên vẫn nhận báo giá
            và ký hợp đồng riêng.
          </p>
        </div>

        {isCustomer ? (
          <button type="button" onClick={() => setCreateOpen(true)} className={buttonClass("primary", "md")}>
            <Plus size={16} aria-hidden />
            Tạo nhóm mới
          </button>
        ) : user ? (
          <p className="max-w-xs text-xs leading-relaxed text-muted">
            Chỉ tài khoản khách hàng mới có thể tạo nhóm mua chung.
          </p>
        ) : (
          <Link href="/login?next=/groups" className={buttonClass("secondary", "md")}>
            Đăng nhập để tạo nhóm
          </Link>
        )}
      </div>

      <Card className="mt-6 p-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
          <Filter size={14} aria-hidden />
          Bộ lọc
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Tỉnh / thành phố" htmlFor="filter-province">
            <Input
              id="filter-province"
              value={filters.province}
              onChange={(event) => {
                setPage(1);
                setFilters((current) => ({ ...current, province: event.target.value }));
              }}
              placeholder="Ví dụ: Hà Nội"
            />
          </Field>
          <Field label="Phân khúc" htmlFor="filter-segment">
            <Select
              id="filter-segment"
              value={filters.segment}
              onChange={(event) => {
                setPage(1);
                setFilters((current) => ({ ...current, segment: event.target.value }));
              }}
            >
              <option value="">Tất cả phân khúc</option>
              <option value="household">Hộ gia đình</option>
              <option value="shop">Cửa hàng</option>
              <option value="small_business">Doanh nghiệp nhỏ</option>
              <option value="sme">SME</option>
            </Select>
          </Field>
          <Field label="Trạng thái" htmlFor="filter-status">
            <Select
              id="filter-status"
              value={filters.status}
              onChange={(event) => {
                setPage(1);
                setFilters((current) => ({ ...current, status: event.target.value }));
              }}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="gathering">Đang tập hợp nhu cầu</option>
              <option value="normalizing">Đang chuẩn hóa yêu cầu</option>
              <option value="receiving_quotes">Đang nhận báo giá</option>
              <option value="comparing">Đang so sánh báo giá</option>
              <option value="closed">Đã kết thúc</option>
              <option value="cancelled">Đã hủy</option>
            </Select>
          </Field>
          <div className="flex flex-col justify-end gap-2">
            {isCustomer ? (
              <label className="flex items-center gap-2 text-sm text-ink-soft">
                <input
                  type="checkbox"
                  checked={filters.mine}
                  onChange={(event) => {
                    setPage(1);
                    setFilters((current) => ({ ...current, mine: event.target.checked }));
                  }}
                  className="h-4 w-4 rounded border-line-strong text-brand-700"
                />
                Chỉ nhóm tôi tham gia
              </label>
            ) : null}
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-9 items-center self-start text-xs font-medium text-brand-700 hover:text-brand-900"
            >
              Xóa bộ lọc
            </button>
          </div>
        </div>
      </Card>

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

      {loading ? (
        <Spinner label="Đang tải danh sách nhóm…" />
      ) : !data || data.items.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={<Users size={22} aria-hidden />}
            title="Chưa có nhóm nào khớp bộ lọc"
            description="Thử mở rộng khu vực hoặc bỏ bộ lọc trạng thái. Nếu khu vực của bạn chưa có nhóm, bạn có thể tự tạo nhóm đầu tiên."
            action={
              isCustomer ? (
                <button type="button" onClick={() => setCreateOpen(true)} className={buttonClass("primary", "sm")}>
                  Tạo nhóm đầu tiên
                </button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {data.items.map((group) => {
              const left = daysLeft(group.deadline);
              const joinable = JOINABLE.includes(group.status);
              const isMember = group.my_membership?.participation_status === "interested";
              return (
                <Card key={group.id} className="flex flex-col p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={group.status} />
                    {group.is_demo ? <DemoBadge /> : null}
                  </div>

                  <h2 className="mt-3 text-base font-semibold leading-snug text-ink">
                    <Link href={`/groups/${group.id}`} className="hover:text-brand-800">
                      {group.name}
                    </Link>
                  </h2>

                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                    <MapPin size={13} aria-hidden />
                    {[group.district, group.province].filter(Boolean).join(", ")}
                    <span className="text-line-strong">·</span>
                    {CUSTOMER_TYPE_LABEL[group.customer_segment]}
                  </p>

                  <p className="mt-2.5 line-clamp-2 flex-1 text-[13px] leading-relaxed text-muted">
                    {group.description}
                  </p>

                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted">Thành viên quan tâm</span>
                      <span className="tabular font-medium text-ink">
                        {group.member_count}/{group.target_members}
                      </span>
                    </div>
                    <Progress value={group.member_count} max={group.target_members} />
                  </div>

                  <div className="mt-3 flex items-center gap-1.5 text-xs text-muted">
                    <CalendarDays size={13} aria-hidden />
                    {group.deadline ? (
                      <span>
                        Hạn chót {formatDate(group.deadline)}
                        {left !== null && left >= 0 ? ` · còn ${left} ngày` : ""}
                      </span>
                    ) : (
                      <span>Chưa đặt hạn chót</span>
                    )}
                  </div>

                  <div className="mt-4 flex gap-2">
                    <Link href={`/groups/${group.id}`} className={buttonClass("secondary", "sm", "flex-1")}>
                      Xem chi tiết
                    </Link>
                    {isMember ? (
                      <span
                        className={cn(
                          "inline-flex h-9 items-center rounded-md border border-brand-200 bg-brand-50 px-3 text-[13px] font-medium text-brand-800",
                        )}
                      >
                        Đã tham gia
                      </span>
                    ) : isCustomer && joinable ? (
                      <button
                        type="button"
                        onClick={() => void quickJoin(group)}
                        disabled={busyId === group.id}
                        className={buttonClass("primary", "sm", "flex-1")}
                      >
                        {busyId === group.id ? "Đang gửi…" : "Quan tâm"}
                      </button>
                    ) : null}
                  </div>
                </Card>
              );
            })}
          </div>

          <div className="mt-6">
            <Pagination page={data.page} pages={data.pages} onChange={setPage} />
          </div>
          <p className="mt-3 text-xs text-muted">
            Hiển thị {data.items.length} trên {data.total} nhóm.
          </p>
        </>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Tạo nhóm mua chung"
        description="Nhóm mô tả nhu cầu chung của một khu vực. Người tạo không thể tự đặt ra mức giảm giá."
        wide
      >
        <form className="space-y-4" onSubmit={onCreate} noValidate>
          {formError ? <Alert tone="danger">{formError}</Alert> : null}
          {DEMO_MODE ? <Alert tone="warning">{DEMO_FORM_NOTE}</Alert> : null}

          <Field label="Tên nhóm" htmlFor="group-name" required>
            <Input
              id="group-name"
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Ví dụ: Cầu Giấy – Một khu phố xanh"
              minLength={5}
              required
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tỉnh / thành phố" htmlFor="group-province" required>
              <Input
                id="group-province"
                value={form.province}
                onChange={(event) => setForm((current) => ({ ...current, province: event.target.value }))}
                placeholder="Ví dụ: Hà Nội"
                required
              />
            </Field>
            <Field label="Quận / huyện" htmlFor="group-district">
              <Input
                id="group-district"
                value={form.district}
                onChange={(event) => setForm((current) => ({ ...current, district: event.target.value }))}
                placeholder="Ví dụ: Cầu Giấy"
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Phân khúc khách hàng" htmlFor="group-segment" required>
              <Select
                id="group-segment"
                value={form.customer_segment}
                onChange={(event) =>
                  setForm((current) => ({ ...current, customer_segment: event.target.value }))
                }
              >
                <option value="household">Hộ gia đình</option>
                <option value="shop">Cửa hàng</option>
                <option value="small_business">Doanh nghiệp nhỏ</option>
                <option value="sme">SME</option>
              </Select>
            </Field>
            <Field label="Số thành viên mong muốn" htmlFor="group-target" required>
              <Input
                id="group-target"
                type="number"
                min={2}
                max={200}
                value={form.target_members}
                onChange={(event) => setForm((current) => ({ ...current, target_members: event.target.value }))}
                required
              />
            </Field>
          </div>

          <Field
            label="Mô tả nhu cầu chung"
            htmlFor="group-description"
            hint="Nêu loại công trình, công suất dự kiến và điều kiện chung. Tối thiểu 20 ký tự."
            required
          >
            <Textarea
              id="group-description"
              value={form.description}
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              minLength={20}
              rows={4}
              required
            />
          </Field>

          <Field label="Hạn chót tham gia" htmlFor="group-deadline" hint="Không bắt buộc.">
            <Input
              id="group-deadline"
              type="date"
              value={form.deadline}
              onChange={(event) => setForm((current) => ({ ...current, deadline: event.target.value }))}
            />
          </Field>

          <Alert tone="info">
            Nhóm không cam kết giảm giá, không thu tiền và không đại diện ký hợp đồng. Người tạo nhóm
            chỉ điều phối việc chuẩn hóa yêu cầu.
          </Alert>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={buttonClass("secondary", "md")}>
              Hủy
            </button>
            <button type="submit" disabled={creating} className={buttonClass("primary", "md")}>
              {creating ? "Đang tạo…" : "Tạo nhóm"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
