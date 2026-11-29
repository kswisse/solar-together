import Link from "next/link";

import { buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg px-4 py-24 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">Lỗi 404</p>
      <h1 className="mt-2 text-2xl font-semibold text-brand-950">Không tìm thấy trang này</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Đường dẫn có thể đã đổi hoặc nội dung không còn tồn tại. Bạn có thể quay về trang chủ hoặc
        xem các nhóm mua chung đang mở.
      </p>
      <div className="mt-5 flex justify-center gap-2">
        <Link href="/" className={buttonClass("primary", "md")}>
          Về trang chủ
        </Link>
        <Link href="/groups" className={buttonClass("secondary", "md")}>
          Xem nhóm mua chung
        </Link>
      </div>
    </div>
  );
}
