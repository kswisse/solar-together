"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Home, ShieldCheck } from "lucide-react";

import { useAuth } from "@/components/auth";
import { Alert, Card, Field, Input, buttonClass, cn } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { DEMO_FORM_NOTE, DEMO_MODE } from "@/lib/demo";
import type { Me } from "@/lib/types";

type Role = "customer" | "epc";

export default function RegisterPage() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [role, setRole] = useState<Role>("customer");
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    company_name: "",
    phone: "",
  });
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!consent) {
      setError("Bạn cần đồng ý với chính sách quyền riêng tư để tạo tài khoản.");
      return;
    }
    setSubmitting(true);
    try {
      await api<Me>("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          password: form.password,
          role,
          company_name: role === "epc" ? form.company_name.trim() : undefined,
          phone: form.phone.trim() || undefined,
          consent_privacy: true,
        }),
      });
      await refresh();
      router.replace(role === "epc" ? "/epc" : "/account");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Không tạo được tài khoản.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <div className="mb-6 space-y-1">
        <h1 className="text-2xl font-semibold text-ink">Tạo tài khoản</h1>
        <p className="text-sm text-muted">
          Chọn vai trò phù hợp. Vai trò được kiểm tra ở máy chủ cho mọi thao tác quan trọng.
        </p>
      </div>

      <form className="space-y-5" onSubmit={onSubmit} noValidate>
        {error ? <Alert tone="danger">{error}</Alert> : null}

        {DEMO_MODE ? (
          <Alert tone="warning" title="Bản trình diễn công khai không mở đăng ký">
            {DEMO_FORM_NOTE} Hãy đăng nhập bằng một trong các tài khoản demo có sẵn.
          </Alert>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setRole("customer")}
            aria-pressed={role === "customer"}
            className={cn(
              "flex gap-3 rounded-[var(--radius-card)] border p-4 text-left transition-colors",
              role === "customer"
                ? "border-brand-600 bg-brand-50"
                : "border-line bg-white hover:border-line-strong",
            )}
          >
            <Home size={18} className="mt-0.5 shrink-0 text-brand-700" aria-hidden />
            <span>
              <span className="block text-sm font-semibold text-ink">Khách hàng</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                Hộ gia đình, cửa hàng, doanh nghiệp nhỏ hoặc SME muốn lắp điện mặt trời.
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setRole("epc")}
            aria-pressed={role === "epc"}
            className={cn(
              "flex gap-3 rounded-[var(--radius-card)] border p-4 text-left transition-colors",
              role === "epc"
                ? "border-brand-600 bg-brand-50"
                : "border-line bg-white hover:border-line-strong",
            )}
          >
            <Building2 size={18} className="mt-0.5 shrink-0 text-brand-700" aria-hidden />
            <span>
              <span className="block text-sm font-semibold text-ink">Nhà cung cấp EPC</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                Đơn vị khảo sát, thiết kế và thi công. Cần gửi hồ sơ để được xác minh.
              </span>
            </span>
          </button>
        </div>

        <Card className="space-y-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={role === "epc" ? "Người đại diện" : "Họ và tên"} htmlFor="full_name" required>
              <Input
                id="full_name"
                value={form.full_name}
                onChange={(event) => update("full_name", event.target.value)}
                autoComplete="name"
                required
              />
            </Field>
            <Field label="Email" htmlFor="email" required>
              <Input
                id="email"
                type="email"
                value={form.email}
                onChange={(event) => update("email", event.target.value)}
                autoComplete="email"
                required
              />
            </Field>
          </div>

          {role === "epc" ? (
            <Field
              label="Tên công ty"
              htmlFor="company_name"
              hint="Tên hiển thị trên báo giá. Hồ sơ mới ở trạng thái “Chưa xác minh”."
              required
            >
              <Input
                id="company_name"
                value={form.company_name}
                onChange={(event) => update("company_name", event.target.value)}
                required
              />
            </Field>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Mật khẩu" htmlFor="password" hint="Tối thiểu 8 ký tự." required>
              <Input
                id="password"
                type="password"
                value={form.password}
                onChange={(event) => update("password", event.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </Field>
            <Field
              label="Số điện thoại"
              htmlFor="phone"
              hint="Không bắt buộc. Chỉ chia sẻ với EPC khi bạn chủ động đồng ý trong nhóm."
            >
              <Input
                id="phone"
                value={form.phone}
                onChange={(event) => update("phone", event.target.value)}
                autoComplete="tel"
                inputMode="tel"
              />
            </Field>
          </div>
        </Card>

        <label className="flex items-start gap-3 text-sm leading-relaxed text-ink-soft">
          <input
            type="checkbox"
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
            className="mt-1 h-4 w-4 rounded border-line-strong text-brand-700"
            required
          />
          <span>
            Tôi đồng ý với{" "}
            <Link href="/privacy" className="font-medium text-brand-700 hover:text-brand-900">
              chính sách quyền riêng tư
            </Link>{" "}
            và hiểu rằng tham gia nhóm mua chung không tạo ra nghĩa vụ mua hàng.
          </span>
        </label>

        <button
          type="submit"
          disabled={submitting || DEMO_MODE}
          className={buttonClass("primary", "lg", "w-full")}
        >
          <ShieldCheck size={17} aria-hidden />
          {DEMO_MODE
            ? "Đăng ký đang tắt trong bản trình diễn"
            : submitting
              ? "Đang tạo tài khoản…"
              : "Tạo tài khoản"}
        </button>

        <p className="text-center text-sm text-muted">
          Đã có tài khoản?{" "}
          <Link href="/login" className="font-medium text-brand-700 hover:text-brand-900">
            Đăng nhập
          </Link>
        </p>
      </form>

      <p className="mt-6 text-center text-xs leading-relaxed text-muted">
        Bản MVP dùng dữ liệu minh họa. Không nhập thông tin cá nhân thật của người khác.
      </p>
    </div>
  );
}
