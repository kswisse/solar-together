import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line bg-white">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <p className="text-[13px] font-bold tracking-[0.12em] text-brand-900">SOLAR TOGETHER</p>
            <p className="text-sm leading-relaxed text-muted">
              Nền tảng mua chung và so sánh báo giá điện mặt trời mái nhà theo cộng đồng.
            </p>
            <p className="text-xs leading-relaxed text-muted">
              Solar Together là nền tảng phần mềm. Chúng tôi không thi công, không bán thiết bị và
              không thu tiền đầu tư của khách hàng.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink">Sản phẩm</p>
            <ul className="space-y-1.5 text-sm text-muted">
              <li>
                <Link href="/solar-check" className="hover:text-brand-700">
                  Solar Check — ước tính sơ bộ
                </Link>
              </li>
              <li>
                <Link href="/groups" className="hover:text-brand-700">
                  Solar Group — nhóm mua chung
                </Link>
              </li>
              <li>
                <Link href="/groups" className="hover:text-brand-700">
                  Solar Compare — so sánh báo giá
                </Link>
              </li>
              <li>
                <Link href="/register" className="hover:text-brand-700">
                  Đăng ký nhà cung cấp EPC
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink">Pháp lý</p>
            <ul className="space-y-1.5 text-sm text-muted">
              <li>
                <Link href="/privacy" className="hover:text-brand-700">
                  Chính sách quyền riêng tư
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-brand-700">
                  Điều khoản sử dụng
                </Link>
              </li>
              <li>
                <Link href="/account" className="hover:text-brand-700">
                  Yêu cầu xóa dữ liệu
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink">Liên hệ</p>
            <p className="text-sm leading-relaxed text-muted">
              Kênh liên hệ chính thức sẽ được công bố trước khi vận hành. Trong bản MVP này, vui
              lòng dùng mục <span className="text-ink">Khiếu nại</span> trong trang tài khoản.
            </p>
            <p className="text-xs leading-relaxed text-muted">
              Không có địa chỉ, số điện thoại hay mã số doanh nghiệp giả định nào được hiển thị.
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-line pt-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 Solar Together · Bản MVP minh họa cho mục đích đánh giá sản phẩm.</p>
          <p>Dữ liệu demo, báo giá và thông tin nhà cung cấp trên bản này là dữ liệu minh họa.</p>
        </div>
      </div>
    </footer>
  );
}
