import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Calculator,
  FileCheck2,
  FileSearch,
  Handshake,
  Home,
  Layers,
  ListChecks,
  Scale,
  ShieldCheck,
  Store,
  Users,
  Wallet,
} from "lucide-react";

import { Alert, Card, SectionHeading, buttonClass } from "@/components/ui";

const STEPS = [
  {
    title: "Đăng ký nhu cầu",
    body: "Cho biết loại công trình, khu vực, hóa đơn điện và diện tích mái. Bạn nhận một bản ước tính sơ bộ có ghi rõ giả định.",
  },
  {
    title: "Tham gia nhóm mua chung",
    body: "Chọn nhóm phù hợp ở cùng khu vực, hoặc tự tạo nhóm cho khu phố của bạn. Tham gia là bày tỏ quan tâm, không phải cam kết mua.",
  },
  {
    title: "Gửi yêu cầu báo giá",
    body: "Khi nhóm đủ thành viên, yêu cầu báo giá được chuẩn hóa và gửi tới các nhà cung cấp EPC.",
  },
  {
    title: "So sánh các phương án",
    body: "Báo giá được trình bày theo cùng một cấu trúc: chi phí, thiết bị, bảo hành, phạm vi và các khoản loại trừ.",
  },
  {
    title: "Tự lựa chọn nhà cung cấp",
    body: "Bạn quyết định cuối cùng và ký hợp đồng riêng với nhà cung cấp mình chọn. Nền tảng không chọn thay bạn.",
  },
];

const FEATURES = [
  {
    icon: Calculator,
    title: "Solar Check",
    body: "Ước tính công suất, sản lượng và thời gian hoàn vốn đơn giản — kèm toàn bộ giả định, công thức và giới hạn của phép tính.",
    href: "/solar-check",
    cta: "Chạy ước tính",
  },
  {
    icon: Users,
    title: "Solar Group",
    body: "Tổ chức khách hàng có nhu cầu tương đồng trong cùng khu vực thành một nhóm để chuẩn hóa yêu cầu trước khi mời báo giá.",
    href: "/groups",
    cta: "Xem nhóm đang mở",
  },
  {
    icon: Scale,
    title: "Solar Compare",
    body: "So sánh báo giá song song theo cùng bộ tiêu chí, phát hiện báo giá thiếu thông tin trước khi ra quyết định.",
    href: "/groups",
    cta: "Xem cách so sánh",
  },
];

const TRUST = [
  {
    icon: FileCheck2,
    title: "Hợp đồng riêng từng khách hàng",
    body: "Mỗi công trình có hợp đồng riêng giữa khách hàng và nhà cung cấp. Không có hợp đồng tập thể, không có đồng sở hữu.",
  },
  {
    icon: Handshake,
    title: "Khách hàng tự chọn nhà cung cấp",
    body: "Nền tảng không xếp hạng, không chấm điểm và không tự động chọn nhà cung cấp thay bạn.",
  },
  {
    icon: ListChecks,
    title: "Tiêu chí so sánh minh bạch",
    body: "Mọi báo giá được hiển thị theo cùng cấu trúc. Trường nào thiếu sẽ được đánh dấu rõ ràng.",
  },
  {
    icon: Wallet,
    title: "Không bắt buộc đầu tư",
    body: "Tham gia nhóm không tạo nghĩa vụ tài chính. Bạn có thể dừng ở bất kỳ bước nào trước khi ký hợp đồng.",
  },
  {
    icon: ShieldCheck,
    title: "Không hứa giảm giá",
    body: "Mua chung có thể tạo lợi thế đàm phán, nhưng nền tảng không cam kết một mức giảm giá cụ thể nào.",
  },
  {
    icon: BadgeCheck,
    title: "Xác minh nhà cung cấp có kiểm soát",
    body: "Chỉ quản trị viên mới có thể duyệt xác minh, sau khi xem hồ sơ. Nhà cung cấp chưa xác minh được ghi rõ trên từng báo giá.",
  },
];

function HeroIllustration() {
  return (
    <div className="relative">
      <div className="absolute -right-2 -top-3 h-16 w-16 rounded-full bg-solar-500/90 sm:h-20 sm:w-20" aria-hidden />
      <div className="absolute -right-1 -top-2 h-16 w-16 rounded-full bg-solar-400/40 blur-xl sm:h-20 sm:w-20" aria-hidden />

      <div className="relative rounded-[var(--radius-card)] border border-line bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
            Một khu phố
          </p>
          <p className="text-[11px] text-muted">3 nhóm nhu cầu</p>
        </div>

        <div className="rounded-md border border-dashed border-brand-200 bg-brand-50/60 p-4">
          <div className="grid grid-cols-3 items-end gap-3">
            {[
              { icon: Home, label: "Hộ gia đình", size: "h-16", panels: 4 },
              { icon: Store, label: "Cửa hàng", size: "h-20", panels: 6 },
              { icon: Layers, label: "SME", size: "h-24", panels: 8 },
            ].map((item) => (
              <div key={item.label} className="space-y-1.5">
                <div className={`${item.size} rounded-t-sm bg-brand-700`} />
                <div className="grid grid-cols-3 gap-0.5">
                  {Array.from({ length: item.panels }).map((_, index) => (
                    <span key={index} className="h-2 rounded-[1px] bg-solar-500/80" />
                  ))}
                </div>
                <p className="flex items-center gap-1 text-[10px] font-medium text-brand-900">
                  <item.icon size={11} aria-hidden />
                  {item.label}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 space-y-2 text-xs text-muted">
          <p className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-600" aria-hidden />
            Cùng khu vực, cùng phân khúc nhu cầu
          </p>
          <p className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-solar-500" aria-hidden />
            Một yêu cầu báo giá chung, nhiều báo giá độc lập
          </p>
          <p className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-900" aria-hidden />
            Mỗi công trình vẫn là một hợp đồng riêng
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div>
      <section className="border-b border-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:py-20">
          <div className="space-y-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-800">
              <span className="h-1.5 w-1.5 rounded-full bg-solar-500" aria-hidden />
              Một khu phố – Một cộng đồng xanh
            </p>

            <h1 className="text-4xl font-semibold leading-[1.1] text-brand-950 sm:text-5xl">
              Điện mặt trời dễ tiếp cận hơn khi chúng ta cùng mua.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-ink-soft sm:text-lg">
              Tập hợp nhu cầu, nhận báo giá từ nhiều nhà cung cấp và lựa chọn giải pháp điện mặt
              trời phù hợp với chi phí minh bạch hơn.
            </p>

            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href="/groups" className={buttonClass("primary", "lg")}>
                Khám phá nhóm mua chung
                <ArrowRight size={18} aria-hidden />
              </Link>
              <Link href="/solar-check" className={buttonClass("secondary", "lg")}>
                <Calculator size={18} aria-hidden />
                Tính toán hiệu quả đầu tư
              </Link>
            </div>

            <p className="text-xs leading-relaxed text-muted">
              Kết nối cộng đồng – Chia sẻ lợi ích – Lan tỏa giá trị xanh. Không cam kết giảm giá,
              không góp vốn chung, không đồng sở hữu công trình.
            </p>
          </div>

          <HeroIllustration />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <SectionHeading
          eyebrow="Quy trình"
          title="Năm bước, không bước nào ràng buộc bạn phải mua."
          description="Mỗi bước đều có thể dừng lại. Nghĩa vụ tài chính chỉ phát sinh khi bạn tự ký hợp đồng với nhà cung cấp."
        />

        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map((step, index) => (
            <li key={step.title} className="relative">
              <Card className="h-full p-4">
                <span className="tabular text-[11px] font-semibold text-brand-600">
                  BƯỚC {index + 1}
                </span>
                <h3 className="mt-1.5 text-[15px] font-semibold text-ink">{step.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{step.body}</p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-line bg-white">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <SectionHeading
            eyebrow="Ba công cụ"
            title="Đủ để ra quyết định, không thừa để gây nhiễu."
            description="Mỗi công cụ giải quyết đúng một việc. Không có điểm số nhà cung cấp, không có bảng xếp hạng mua bán."
          />

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {FEATURES.map((feature) => (
              <Card key={feature.title} className="flex h-full flex-col p-5">
                <span className="flex h-10 w-10 items-center justify-center rounded-md bg-brand-50 text-brand-700">
                  <feature.icon size={20} aria-hidden />
                </span>
                <h3 className="mt-4 text-base font-semibold text-ink">{feature.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{feature.body}</p>
                <Link
                  href={feature.href}
                  className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-900"
                >
                  {feature.cta}
                  <ArrowRight size={15} aria-hidden />
                </Link>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-brand-900 text-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_0.9fr] lg:items-center">
          <div className="space-y-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-solar-400">
              Chiến dịch cộng đồng
            </p>
            <h2 className="text-3xl font-semibold leading-tight sm:text-4xl">
              Một khu phố – Một cộng đồng xanh.
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-brand-100 sm:text-base">
              Cư dân trong cùng khu phố có thể cùng nhau chuẩn hóa nhu cầu, mời báo giá và chia sẻ
              kinh nghiệm đánh giá. Lợi ích lớn nhất là thông tin rõ ràng và tiếng nói chung khi làm
              việc với nhà cung cấp — không phải một mức giảm giá được hứa trước.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link href="/groups" className={buttonClass("solar", "md")}>
                Xem các nhóm đang mở
                <ArrowRight size={16} aria-hidden />
              </Link>
              <Link
                href="/register"
                className="inline-flex h-10 items-center justify-center rounded-md border border-white/25 px-4 text-sm font-medium text-white transition-colors hover:bg-white/10"
              >
                Tạo tài khoản để lập nhóm
              </Link>
            </div>
          </div>

          <div className="rounded-[var(--radius-card)] border border-white/15 bg-white/5 p-5">
            <p className="text-sm font-semibold text-white">Cộng đồng tham gia như thế nào?</p>
            <ul className="mt-3 space-y-3 text-sm leading-relaxed text-brand-100">
              <li className="flex gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-solar-400" aria-hidden />
                Một người trong khu phố đứng ra tạo nhóm và mô tả nhu cầu chung.
              </li>
              <li className="flex gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-solar-400" aria-hidden />
                Các hộ tham gia ghi rõ nhu cầu riêng, có thể chọn chia sẻ liên hệ với nhà cung cấp.
              </li>
              <li className="flex gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-solar-400" aria-hidden />
                Nhóm gửi một yêu cầu báo giá chuẩn hóa; từng hộ vẫn nhận và quyết định độc lập.
              </li>
            </ul>
            <p className="mt-4 border-t border-white/15 pt-3 text-xs leading-relaxed text-brand-200">
              Solar Together không thu tiền của cư dân, không đứng ra ký hợp đồng và không bảo đảm
              nhà cung cấp nào là tốt nhất.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <SectionHeading
          eyebrow="Niềm tin & minh bạch"
          title="Những gì nền tảng làm — và những gì nền tảng không làm."
          description="Các nguyên tắc dưới đây được ghi trong điều khoản sử dụng và được kiểm tra ở phía máy chủ, không chỉ hiển thị trên giao diện."
        />

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TRUST.map((item) => (
            <div key={item.title} className="flex gap-3 border-t border-line pt-4">
              <span className="mt-0.5 text-brand-600">
                <item.icon size={18} aria-hidden />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-ink">{item.title}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">{item.body}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <Alert tone="warning" title="Về các con số trên nền tảng">
            Mọi bản ước tính đều dùng dữ liệu minh họa và được ghi rõ: “Dữ liệu minh họa – cần xác
            minh bằng khảo sát và báo giá thực tế.” Nền tảng không công bố giá thị trường, không cam
            kết mức tiết kiệm và không thay thế khảo sát kỹ thuật.
          </Alert>
          <Alert tone="info" title="Dữ liệu demo trong bản này">
            Các nhóm, báo giá và nhà cung cấp mẫu đều là dữ liệu minh họa dùng để trình diễn quy
            trình. Không có doanh nghiệp, khách hàng hay báo giá thực tế nào trong bản demo.
          </Alert>
        </div>
      </section>

      <section className="border-t border-line bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <Card className="flex flex-col items-start gap-4 border-brand-200 bg-brand-50 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h2 className="text-xl font-semibold text-brand-950">
                Bắt đầu bằng một bản ước tính minh bạch.
              </h2>
              <p className="max-w-xl text-sm leading-relaxed text-ink-soft">
                Mất khoảng hai phút. Bạn sẽ thấy dữ liệu đầu vào, giả định, công thức và giới hạn
                của kết quả — trước khi quyết định có tham gia nhóm hay không.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link href="/solar-check" className={buttonClass("primary", "md")}>
                <FileSearch size={16} aria-hidden />
                Chạy Solar Check
              </Link>
              <Link href="/groups" className={buttonClass("secondary", "md")}>
                Xem nhóm mua chung
              </Link>
            </div>
          </Card>
        </div>
      </section>
    </div>
  );
}
