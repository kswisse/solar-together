"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, KeyRound } from "lucide-react";

import { useAuth } from "@/components/auth";
import { Alert, Card, Field, Input, Spinner, buttonClass } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { DEMO_MODE } from "@/lib/demo";

const DEMO_ACCOUNTS = [
  { label: "Khách hàng", email: "customer1@demo.solartogether.vn", admin: false },
  { label: "Khách hàng (đang tham gia nhóm)", email: "customer2@demo.solartogether.vn", admin: false },
  {
    label: "Nhà cung cấp EPC (hồ sơ minh họa đã duyệt)",
    email: "epc1@demo.solartogether.vn",
    admin: false,
  },
  { label: "Nhà cung cấp EPC (chờ duyệt)", email: "epc2@demo.solartogether.vn", admin: false },
  { label: "Quản trị viên", email: "admin@demo.solartogether.vn", admin: true },
].filter((account) => !DEMO_MODE || !account.admin);

function LoginForm() {
  const { login } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const me = await login(email.trim(), password);
      const next = params.get("next");
      if (next && next.startsWith("/")) {
        router.replace(next);
      } else if (me.role === "admin") {
        router.replace("/admin");
      } else if (me.role === "epc") {
        router.replace("/epc");
      } else {
        router.replace("/account");
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Không đăng nhập được.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_0.85fr]">
      <Card className="p-6 sm:p-8">
        <div className="mb-6 space-y-1">
          <h1 className="text-2xl font-semibold text-ink">Đăng nhập</h1>
          <p className="text-sm text-muted">
            Dùng tài khoản của bạn để quản lý nhóm, báo giá và bản ước tính.
          </p>
        </div>

        <form className="space-y-4" onSubmit={onSubmit} noValidate>
          {error ? <Alert tone="danger">{error}</Alert> : null}

          <Field label="Email" htmlFor="email" required>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </Field>

          <Field label="Mật khẩu" htmlFor="password" required>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Field>

          <button type="submit" disabled={submitting} className={buttonClass("primary", "md", "w-full")}>
            {submitting ? "Đang đăng nhập…" : "Đăng nhập"}
            {!submitting ? <ArrowRight size={16} aria-hidden /> : null}
          </button>
        </form>

        <p className="mt-5 text-sm text-muted">
          Chưa có tài khoản?{" "}
          <Link href="/register" className="font-medium text-brand-700 hover:text-brand-900">
            Đăng ký
          </Link>
        </p>
      </Card>

      <Card className="h-fit border-brand-200 bg-brand-50 p-6">
        <div className="flex items-center gap-2">
          <KeyRound size={16} className="text-brand-700" aria-hidden />
          <h2 className="text-sm font-semibold text-brand-900">Tài khoản demo</h2>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-ink-soft">
          {DEMO_MODE
            ? "Tài khoản dùng chung cho trình diễn. Mật khẩu chung: "
            : "Đây là tài khoản minh họa cho bản MVP. Mật khẩu chung: "}{" "}
          <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-ink">
            Demo@123456
          </code>
        </p>
        <ul className="mt-4 space-y-2">
          {DEMO_ACCOUNTS.map((account) => (
            <li key={account.email}>
              <button
                type="button"
                onClick={() => {
                  setEmail(account.email);
                  setPassword("Demo@123456");
                }}
                className="w-full rounded-md border border-brand-200 bg-white px-3 py-2 text-left transition-colors hover:border-brand-600"
              >
                <span className="block text-[13px] font-medium text-ink">{account.label}</span>
                <span className="block truncate text-[11px] text-muted">{account.email}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          Nhấn vào một tài khoản để điền vào biểu mẫu. Không có dữ liệu khách hàng thật trong hệ
          thống demo.
          {DEMO_MODE
            ? " Tài khoản quản trị không được công bố trong bản trình diễn công khai."
            : ""}
        </p>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<Spinner label="Đang tải biểu mẫu đăng nhập…" />}>
      <LoginForm />
    </Suspense>
  );
}
