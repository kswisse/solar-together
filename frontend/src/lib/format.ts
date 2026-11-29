import type { CustomerType, GroupStatus } from "./types";

export function formatVnd(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${Math.round(value).toLocaleString("vi-VN")} ₫`;
}

export function formatNumber(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined) return "—";
  return value.toLocaleString("vi-VN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function daysLeft(value: string | null | undefined): number | null {
  if (!value) return null;
  const target = new Date(value).getTime();
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - Date.now()) / 86_400_000);
}

export const CUSTOMER_TYPE_LABEL: Record<CustomerType, string> = {
  household: "Hộ gia đình",
  shop: "Cửa hàng",
  small_business: "Doanh nghiệp nhỏ",
  sme: "SME",
};

export const GROUP_STATUS_LABEL: Record<GroupStatus, string> = {
  gathering: "Đang tập hợp nhu cầu",
  normalizing: "Đang chuẩn hóa yêu cầu",
  receiving_quotes: "Đang nhận báo giá",
  comparing: "Đang so sánh báo giá",
  closed: "Đã kết thúc",
  cancelled: "Đã hủy",
};

export const GROUP_STATUS_TONE: Record<
  GroupStatus,
  "brand" | "solar" | "info" | "neutral" | "danger"
> = {
  gathering: "brand",
  normalizing: "brand",
  receiving_quotes: "solar",
  comparing: "info",
  closed: "neutral",
  cancelled: "danger",
};

export const VERIFICATION_LABEL: Record<string, string> = {
  unverified: "Chưa xác minh",
  pending: "Đang xác minh",
  verified: "Đã xác minh",
  rejected: "Từ chối xác minh",
};

export const GROUP_STATUS_ORDER: GroupStatus[] = [
  "gathering",
  "normalizing",
  "receiving_quotes",
  "comparing",
  "closed",
];
