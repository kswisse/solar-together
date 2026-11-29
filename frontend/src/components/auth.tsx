"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";

import { api } from "@/lib/api";
import type { Me, Role } from "@/lib/types";

import { Alert, Card, Spinner, buttonClass } from "./ui";

interface AuthState {
  user: Me | null;
  loading: boolean;
  refresh: () => Promise<void>;
  login: (email: string, password: string) => Promise<Me>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setUser(await api<Me>("/auth/me"));
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const me = await api<Me>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setUser(me);
    return me;
  }, []);

  const logout = useCallback(async () => {
    await api("/auth/logout", { method: "POST" });
    setUser(null);
  }, []);

  const value = useMemo<AuthState>(
    () => ({ user, loading, refresh, login, logout }),
    [user, loading, refresh, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth phải được dùng bên trong AuthProvider");
  return context;
}

const ROLE_LABEL: Record<Role, string> = {
  customer: "khách hàng",
  epc: "nhà cung cấp EPC",
  admin: "quản trị viên",
};

export function RequireAuth({
  role,
  children,
}: {
  role?: Role;
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [loading, user, router, pathname]);

  if (loading) return <Spinner label="Đang kiểm tra phiên đăng nhập…" />;

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <Spinner label="Đang chuyển tới trang đăng nhập…" />
      </div>
    );
  }

  if (role && user.role !== role) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-4 py-16">
        <Alert tone="danger" title="Bạn không có quyền truy cập trang này">
          Trang này chỉ dành cho {ROLE_LABEL[role]}. Bạn đang đăng nhập với vai trò{" "}
          {ROLE_LABEL[user.role]}.
        </Alert>
        <Card className="space-y-3 p-5">
          <p className="text-sm text-muted">
            Quyền truy cập được kiểm tra ở cả giao diện và máy chủ. Nếu bạn cho rằng đây là nhầm
            lẫn, hãy đăng nhập bằng tài khoản phù hợp.
          </p>
          <Link href="/" className={buttonClass("secondary", "md")}>
            Về trang chủ
          </Link>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
