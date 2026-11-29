import Link from "next/link";

import { Alert, Card } from "@/components/ui";

export const metadata = { title: "Điều khoản sử dụng" };

const SECTIONS = [
  {
    title: "1. Solar Together là gì",
    body: [
      "Solar Together là nền tảng phần mềm giúp khách hàng có nhu cầu điện mặt trời mái nhà tập hợp nhu cầu theo khu vực, chuẩn hóa yêu cầu và nhận báo giá từ nhiều nhà cung cấp EPC để tự so sánh.",
      "Nền tảng chỉ cung cấp công cụ tổ chức thông tin và so sánh. Nền tảng không phải nhà thầu, không phải đại lý bán thiết bị và không phải đơn vị tư vấn đầu tư.",
    ],
  },
  {
    title: "2. Những gì nền tảng không làm",
    body: [
      "Không thi công, không lắp đặt, không bảo trì công trình.",
      "Không bán, không phân phối và không sở hữu thiết bị điện mặt trời.",
      "Không thu tiền góp vốn, không huy động vốn, không tạo quỹ chung và không chia lợi nhuận đầu tư.",
      "Không tạo đồng sở hữu công trình và không chia sẻ sản lượng điện giữa các thành viên.",
      "Không ký hợp đồng thay khách hàng và không đại diện cho bất kỳ bên nào trong hợp đồng EPC.",
    ],
  },
  {
    title: "3. Quan hệ hợp đồng",
    body: [
      "Mỗi khách hàng tự ký hợp đồng riêng với nhà cung cấp mình chọn. Không có hợp đồng tập thể, không có hợp đồng đại diện nhóm và không có nghĩa vụ mua chung.",
      "Tham gia nhóm chỉ là bày tỏ quan tâm. Việc tham gia không tạo nghĩa vụ thanh toán và có thể rút lại trước khi nhóm gửi yêu cầu báo giá.",
      "Solar Together không phải một bên của hợp đồng EPC và không chịu trách nhiệm về chất lượng, tiến độ, bảo hành hay tranh chấp phát sinh giữa khách hàng và nhà cung cấp.",
    ],
  },
  {
    title: "4. Không có cam kết về giá, chất lượng hay hiệu quả",
    body: [
      "Nền tảng không cam kết một mức giảm giá, một mức tiết kiệm hay một tỷ lệ hoàn vốn cụ thể nào. Mua chung có thể tạo lợi thế đàm phán nhưng kết quả phụ thuộc vào từng nhà cung cấp và từng công trình.",
      "Nền tảng không xếp hạng, không chấm điểm và không bảo đảm nhà cung cấp nào là tốt nhất. Báo giá có giá thấp nhất không đồng nghĩa với phương án tốt nhất.",
      "Trạng thái “đã xác minh” chỉ có nghĩa là quản trị viên đã đối chiếu hồ sơ do nhà cung cấp gửi. Đây không phải chứng nhận chất lượng thi công hay bảo đảm năng lực kỹ thuật.",
    ],
  },
  {
    title: "5. Dữ liệu minh họa và giới hạn của phép tính",
    body: [
      "Mọi con số trong Solar Check và mọi báo giá trong bản demo là dữ liệu minh họa. Nền tảng không công bố bức xạ mặt trời, giá điện hay giá thi công như số liệu thị trường.",
      "Kết quả ước tính không phải thiết kế kỹ thuật, không phải báo giá và không phải khuyến nghị đầu tư. Cần khảo sát thực tế và báo giá chính thức trước khi ra quyết định.",
      "Khi dữ liệu đầu vào không đủ, nền tảng không đưa ra con số ước tính và yêu cầu bổ sung thông tin hoặc khảo sát từ đơn vị chuyên môn.",
    ],
  },
  {
    title: "6. Trách nhiệm của người dùng",
    body: [
      "Cung cấp thông tin đúng và không đăng thông tin cá nhân của người khác khi chưa được phép.",
      "Không dùng nền tảng để đưa ra cam kết giảm giá, số liệu thị trường không kiểm chứng được hoặc thông tin sai lệch về nhà cung cấp.",
      "Nhà cung cấp chịu trách nhiệm về tính chính xác của hồ sơ xác minh và nội dung báo giá mình gửi.",
    ],
  },
  {
    title: "7. Tài khoản và chấm dứt",
    body: [
      "Tài khoản bị tạm khóa khi có dấu hiệu vi phạm. Quản trị viên có thể khôi phục hoặc giữ nguyên trạng thái khóa.",
      "Bạn có thể yêu cầu xóa dữ liệu trong trang tài khoản. Yêu cầu này khóa tài khoản ngay lập tức; việc xóa dữ liệu được xử lý theo thời hạn lưu trữ pháp lý áp dụng.",
    ],
  },
  {
    title: "8. Giới hạn trách nhiệm",
    body: [
      "Nền tảng được cung cấp “nguyên trạng” cho mục đích trình diễn sản phẩm. Trong phạm vi pháp luật cho phép, Solar Together không chịu trách nhiệm cho thiệt hại phát sinh từ quyết định mua bán giữa khách hàng và nhà cung cấp.",
      "Bản MVP này chưa được rà soát pháp lý đầy đủ. Trước khi vận hành thương mại, các điều khoản cần được luật sư tại Việt Nam xem xét, bao gồm quy định về bảo vệ dữ liệu cá nhân và hoạt động xúc tiến thương mại.",
    ],
  },
];

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-semibold text-brand-950">Điều khoản sử dụng</h1>
      <p className="mt-2 text-sm text-muted">
        Áp dụng cho bản MVP Solar Together. Cập nhật lần cuối: 2026.
      </p>

      <div className="mt-6">
        <Alert tone="warning" title="Bản nháp cần rà soát pháp lý">
          Đây là bản điều khoản minh họa cho một dự án MVP, chưa được luật sư rà soát. Không dùng làm
          điều khoản chính thức khi vận hành thương mại.
        </Alert>
      </div>

      <div className="mt-8 space-y-6">
        {SECTIONS.map((section) => (
          <Card key={section.title} className="p-5">
            <h2 className="text-base font-semibold text-ink">{section.title}</h2>
            <div className="mt-2 space-y-2 text-sm leading-relaxed text-ink-soft">
              {section.body.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </Card>
        ))}
      </div>

      <p className="mt-8 text-sm text-muted">
        Xem thêm{" "}
        <Link href="/privacy" className="font-medium text-brand-700 hover:text-brand-900">
          chính sách quyền riêng tư
        </Link>
        .
      </p>
    </div>
  );
}
