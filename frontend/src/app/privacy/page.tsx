import Link from "next/link";

import { Alert, Card } from "@/components/ui";

export const metadata = { title: "Chính sách quyền riêng tư" };

const SECTIONS = [
  {
    title: "1. Dữ liệu chúng tôi thu thập",
    items: [
      "Thông tin tài khoản: họ tên, email, số điện thoại (không bắt buộc), vai trò và mật khẩu đã băm.",
      "Thông tin nhu cầu: loại khách hàng, tỉnh/thành, quận/huyện, hóa đơn điện, sản lượng tiêu thụ, tỷ lệ dùng điện ban ngày, diện tích mái và quyền sử dụng mái.",
      "Thông tin hoạt động: nhóm đã tham gia, bản ước tính đã lưu, báo giá đã nhận và khiếu nại đã gửi.",
      "Với nhà cung cấp EPC: tên công ty, mã số thuế, mô tả, khu vực hoạt động và danh sách tài liệu xác minh (bản MVP chỉ ghi tên tài liệu, không tải tệp).",
    ],
  },
  {
    title: "2. Mục đích sử dụng",
    items: [
      "Tạo và quản lý tài khoản, xác thực phiên đăng nhập.",
      "Tính toán ước tính sơ bộ theo bộ giả định công khai.",
      "Tổng hợp nhu cầu của nhóm ở dạng số liệu tổng hợp để mời báo giá.",
      "Gửi yêu cầu báo giá tới nhà cung cấp và hiển thị báo giá cho thành viên nhóm.",
      "Xử lý khiếu nại, xác minh hồ sơ nhà cung cấp và ghi nhật ký kiểm toán.",
    ],
  },
  {
    title: "3. Ranh giới chia sẻ thông tin",
    items: [
      "Nhà cung cấp EPC chỉ thấy số liệu tổng hợp của nhóm (số thành viên, tổng công suất tham chiếu, hóa đơn bình quân) khi nhóm có ít nhất 3 thành viên có bản ước tính.",
      "Nhà cung cấp chỉ thấy họ tên và số điện thoại của thành viên đã chủ động bật chia sẻ liên hệ. Mặc định là không chia sẻ.",
      "Danh sách nhóm công khai chỉ hiển thị số lượng thành viên, không hiển thị danh tính hay thông tin liên hệ.",
      "Quản trị viên thấy dữ liệu cần thiết để vận hành: hồ sơ xác minh, khiếu nại và nhật ký kiểm toán.",
    ],
  },
  {
    title: "4. Lưu trữ và bảo mật",
    items: [
      "Mật khẩu được băm bằng bcrypt sau khi băm trước SHA-256; hệ thống không lưu mật khẩu dạng rõ.",
      "Phiên đăng nhập dùng JWT trong cookie httpOnly, SameSite=Lax, thời hạn 8 giờ.",
      "Phân quyền được kiểm tra ở máy chủ cho mọi thao tác ghi, không chỉ ẩn nút trên giao diện.",
      "Bản MVP dùng SQLite cho môi trường phát triển và PostgreSQL cho triển khai; sao lưu và mã hóa dữ liệu lưu trữ cần được cấu hình khi vận hành thật.",
    ],
  },
  {
    title: "5. Quyền của bạn",
    items: [
      "Xem và xóa từng bản ước tính của mình (trừ bản đang gắn với nhóm).",
      "Bật hoặc tắt chia sẻ thông tin liên hệ với nhà cung cấp trong từng nhóm. Khi bật, hệ thống ghi lại thời điểm đồng ý; khi tắt, thời điểm đó được xóa và thông tin liên hệ không còn được trả cho nhà cung cấp.",
      "Rời nhóm trước khi nhóm gửi yêu cầu báo giá.",
      "Gửi yêu cầu xóa dữ liệu trong trang tài khoản; tài khoản bị khóa ngay lập tức.",
      "Yêu cầu truy cập hoặc chỉnh sửa dữ liệu qua đầu mối liên hệ chính thức (chưa được thiết lập trong bản MVP).",
    ],
  },
  {
    title: "6. Thời hạn lưu trữ",
    items: [
      "Dữ liệu tài khoản được giữ trong thời gian tài khoản còn hoạt động.",
      "Bản ghi đồng ý (thời điểm, phiên bản chính sách) và nhật ký kiểm toán được giữ để phục vụ truy vết vận hành và yêu cầu pháp lý.",
      "Khi có yêu cầu xóa, tài khoản bị khóa ngay; dữ liệu được xử lý thủ công bởi quản trị viên theo thời hạn lưu trữ pháp lý áp dụng. Bản MVP chưa có quy trình xóa tự động.",
    ],
  },
  {
    title: "7. Điểm cần hoàn thiện trước khi vận hành thật",
    items: [
      "Bổ sung đầu mối liên hệ chính thức về quyền riêng tư và quy trình xử lý yêu cầu trong thời hạn luật định.",
      "Rà soát tuân thủ Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và Nghị định 356/2025/NĐ-CP, cùng các văn bản hướng dẫn liên quan. Bản MVP chưa được luật sư rà soát và không tuyên bố tuân thủ.",
      "Thiết lập quy trình xóa dữ liệu tự động thay cho xử lý thủ công, kèm nhật ký xóa.",
      "Đánh giá tác động xử lý dữ liệu cá nhân và thông báo cho cơ quan có thẩm quyền theo quy định.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-semibold text-brand-950">Chính sách quyền riêng tư</h1>
      <p className="mt-2 text-sm text-muted">
        Áp dụng cho bản MVP Solar Together. Cập nhật lần cuối: 2026.
      </p>

      <div className="mt-6">
        <Alert tone="warning" title="Bản nháp cần rà soát pháp lý">
          Chính sách này mô tả đúng những gì mã nguồn đang làm, nhưng chưa được luật sư rà soát. Cần
          hoàn thiện trước khi vận hành thương mại.
        </Alert>
      </div>

      <div className="mt-8 space-y-6">
        {SECTIONS.map((section) => (
          <Card key={section.title} className="p-5">
            <h2 className="text-base font-semibold text-ink">{section.title}</h2>
            <ul className="mt-2 space-y-1.5 pl-4 text-sm leading-relaxed text-ink-soft">
              {section.items.map((item) => (
                <li key={item} className="list-disc">
                  {item}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      <p className="mt-8 text-sm text-muted">
        Xem thêm{" "}
        <Link href="/terms" className="font-medium text-brand-700 hover:text-brand-900">
          điều khoản sử dụng
        </Link>
        .
      </p>
    </div>
  );
}
