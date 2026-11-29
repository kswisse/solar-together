# VISUAL QA REPORT — Solar Together

Ngày kiểm tra: 29/11/2026. Đây là báo cáo QA giao diện trên ứng dụng thật đang chạy bằng Docker,
không phải kiểm tra tĩnh. Mọi con số dưới đây là output của lần chạy cuối cùng trên máy này.
Những gì chưa kiểm tra được ghi rõ là chưa kiểm tra.

---

## A. Môi trường và trình duyệt

| Hạng mục | Giá trị |
|---|---|
| Hệ điều hành | Windows 11, Git Bash |
| Docker / Compose | Docker 29.7.2, Compose v5.5.0 |
| Frontend | Next.js 15.1.6 (App Router), React 19, Tailwind CSS v4, chạy trong container `solar-together-frontend-1` |
| Backend | FastAPI + SQLAlchemy, container `solar-together-backend-1`, PostgreSQL 16.16 |
| Trình duyệt | Playwright 1.63.0, Chromium **153.0.8010.12** (channel `chromium`, chế độ headless mới) |
| Frontend URL | `http://localhost:3000` (kiểm tra từ `NEXT_PUBLIC_API_URL` và `docker-compose.yml`) |
| API URL | `http://localhost:8000`, health `200 {"status":"ok"}` |
| Dữ liệu | Database demo hiện có, **không reset, không xóa**. Dữ liệu test do bộ E2E tự thêm vào vẫn còn |
| Tài khoản dùng để kiểm tra | `customer1`, `customer2`, `epc1`, `admin` (`@demo.solartogether.vn`), mật khẩu `Demo@123456` |

Cả ba service đều `healthy` trước và sau khi kiểm tra. Frontend chỉ được rebuild image, không đổi
`docker-compose.yml`, không đổi biến môi trường, không đổi schema hay dữ liệu.

Bộ công cụ QA mới (chạy lại được, chỉ đọc dữ liệu):

```bash
cd frontend
node e2e/visual-audit.mjs      # 70 lượt tải trang + 16 tương tác + screenshot
node e2e/visual-sections.mjs   # 36 ảnh mobile dạng từng khung nhìn
npx playwright test            # 13 test hành trình hiện có
```

---

## B. Các route đã kiểm tra

Mỗi route được tải ở cả 5 kích thước màn hình (14 × 5 = **70 lượt tải trang**).

| Nhóm | Route | Vai trò | HTTP | Kết quả |
|---|---|---|---|---|
| Công khai | `/` | khách | 200 | Đạt |
| Công khai | `/solar-check` | khách | 200 | Đạt |
| Công khai | `/groups` | khách | 200 | Đạt |
| Công khai | `/login` | khách | 200 | Đạt |
| Công khai | `/register` | khách | 200 | Đạt |
| Công khai | `/terms` | khách | 200 | Đạt |
| Công khai | `/privacy` | khách | 200 | Đạt |
| Công khai | `/this-page-does-not-exist` | khách | **404** | Đúng: trang 404 tùy biến, không lộ stack trace |
| Khách hàng | `/account` | customer1 | 200 | Đạt |
| Khách hàng | `/groups/1` | customer1 (thành viên + người tạo) | 200 | Đạt |
| Khách hàng | `/groups/3` | customer2 (thành viên + người tạo, đã có RFQ/báo giá) | 200 | Đạt |
| Khách hàng | `/groups/3/compare` | customer2 | 200 | Đạt |
| EPC | `/epc` | epc1 (đã xác minh) | 200 | Đạt |
| Quản trị | `/admin` | admin | 200 | Đạt |

Kiểm tra quyền bằng trình duyệt: customer1 mở `/admin` → hiện “Bạn không có quyền truy cập trang
này”, không lộ dữ liệu quản trị. Trong lần chạy thử đầu, customer1 mở `/groups/3/compare` (không
phải thành viên) → API trả 403 và giao diện hiện lỗi có kiểm soát; đây là hành vi đúng, không phải
lỗi. Các ảnh và số liệu cuối dùng customer2 cho nhóm 3.

---

## C. Kích thước màn hình đã kiểm tra

| Tên | Kích thước | Ghi chú |
|---|---|---|
| Desktop | 1440 × 900 | Thanh điều hướng đầy đủ |
| Laptop | 1366 × 768 | Thanh điều hướng đầy đủ |
| Tablet | 768 × 1024 | Dùng menu thu gọn sau khi sửa (xem D1) |
| Mobile | 390 × 844 | Menu thu gọn |
| Small mobile | 360 × 800 | Menu thu gọn |

Tại cả 70 lượt tải: `document.scrollWidth <= viewport + 1` (không tràn ngang), 0 phần tử text bị
cắt, 0 field thiếu label, 0 button không có tên truy cập, 0 ID trùng, 0 ảnh thiếu `alt`, mỗi trang
có đúng một `h1`.

---

## D. Kết quả kiểm tra tương tác

### D.1 Bộ audit giao diện: **16/16 đạt**

| # | Tương tác | Kết quả thực tế |
|---|---|---|
| 1 | Click điều hướng header → `/groups`, `/solar-check` | Đúng route |
| 2 | Mở menu mobile, đọc link, click và kiểm tra menu đóng | 2 link công khai, điều hướng đúng, menu đóng |
| 3 | Solar Check: bỏ trống tỉnh/thành → submit | Hiện đúng “Vui lòng nhập tỉnh/thành phố để xác định khu vực.” |
| 4 | Solar Check: không nhập hóa đơn/sản lượng | Hiện trạng thái “Chưa đủ dữ liệu”, không bịa số |
| 5 | Solar Check: 3.000.000 VND / 900 kWh / 50% / 40 m² | 8,0 kWp; có công thức, giả định, giới hạn, nhãn dữ liệu minh họa |
| 6 | Lọc nhóm theo “Hà Nội”, rồi “Xóa bộ lọc” | Lọc đúng, reset về rỗng |
| 7 | Mở modal tạo nhóm ở desktop | Modal 768×782 trong viewport 1440×900; focus vào dialog; Shift+Tab vẫn trong dialog; Escape đóng |
| 8 | Trang nhóm 1: panel lựa chọn thành viên, nút trạng thái | Panel hiện đúng; không có nút trạng thái trùng lặp |
| 9 | So sánh: bấm “Theo tổng giá” | `aria-pressed=true`; bảng rộng 1102px trong khung cuộn; hiện tuyên bố “Giá thấp nhất không đồng nghĩa…” |
| 10 | So sánh trên mobile: cuộn ngang bảng | Bảng 720px trong khung 356px, cuộn được `scrollLeft=364`, trang không tràn |
| 11 | Nhóm đang `comparing`: nút kết thúc và nút hủy | Mở đúng “Kết thúc nhóm này?” và “Hủy nhóm này?”; bấm “Quay lại” không đổi trạng thái |
| 12 | Bàn phím: Tab đầu tiên | Focus vào “Bỏ qua điều hướng”; Enter → `#main-content` |
| 13 | EPC mở “Sửa báo giá” | Modal có 15 input/textarea, 10 trường bắt buộc; đóng bằng Escape |
| 14 | Admin mở tab “Xác minh EPC” | Thấy trạng thái đã xác minh, “Người duyệt:”, 2 ô lý do xét duyệt |
| 15 | Customer mở `/admin` | Bị chặn ở giao diện |
| 16 | Account: các tab | “Nhóm của tôi”, “Bản ước tính”, “Khiếu nại”, “Dữ liệu cá nhân” đều hiện và bấm được |

### D.2 Bộ E2E hiện có: **13/13 đạt** (21,9 giây)

Đăng ký (validation đồng ý, trạng thái rỗng) → đăng xuất/sai mật khẩu/đăng nhập → Solar Check →
tạo nhóm → tài khoản thứ hai tham gia → chuyển trạng thái + RFQ → EPC gửi báo giá → so sánh →
chặn quyền admin → yêu cầu xóa dữ liệu → admin xác minh EPC → loading state → tablet/mobile.

### D.3 Chưa thao tác (có lý do)

- **Không gửi báo giá mới** và **không sửa báo giá**: sẽ làm thay đổi dữ liệu demo và bảng so sánh.
  Form đã được mở và kiểm tra trường bắt buộc; validation máy chủ đã có test backend.
- **Không thực hiện hủy/kết thúc nhóm**, rời nhóm, bật chia sẻ liên hệ, gửi khiếu nại, khóa/mở tài
  khoản: chỉ mở và đóng hộp thoại xác nhận để tránh thay đổi dữ liệu demo. Các luồng này có test
  backend/E2E riêng.
- Không kiểm tra Firefox/WebKit/Safari, không dùng trình đọc màn hình, không chạy Lighthouse/axe.
- Không kiểm tra xóa tài khoản trên tài khoản demo dùng chung; E2E dùng tài khoản dùng một lần.

---

## E. Ảnh chụp

Tổng cộng **126 ảnh** trong repo:

| Thư mục | Số lượng | Nội dung |
|---|---|---|
| `frontend/e2e/screenshots/visual/` | 72 | 70 ảnh full-page (14 route × 5 viewport) + 2 ảnh trạng thái tương tác (kết quả Solar Check, modal tạo nhóm) |
| `frontend/e2e/screenshots/visual/mobile/` | 36 | Từng khung nhìn 390×844, đủ lớn để đọc chữ (ảnh full-page mobile quá dài) |
| `frontend/e2e/screenshots/` | 18 | Ảnh của bộ E2E, được tạo lại bởi lần chạy 13/13 |

Ảnh quan trọng:

- `home-home-desktop.png`, `home-home-mobile.png`
- `groups-groups-desktop.png`, `groups-groups-mobile.png`
- `solar-check-solar-check-desktop.png`, `interaction-solar-check-result-desktop.png`
- `login-login-desktop.png`, `register-register-desktop.png`
- `group-gathering-groups-1-desktop.png`, `group-quotes-groups-3-desktop.png`
- `compare-groups-3-compare-desktop.png`, `...-mobile.png`
- `epc-epc-desktop.png`, `admin-admin-desktop.png`, `admin-admin-tablet.png`
- `account-account-desktop.png`
- `mobile/group-quotes-1-y-u-c-u-b-o-gi-c-a-nh-m.png` (thẻ tổng hợp sau khi sửa)
- `mobile/compare-2-b-o-gi-c-n-thi-u-th-ng-tin.png` (cột tiêu chí dính khi cuộn ngang)
- `mobile/admin-0-top.png`, `mobile/account-0-top.png` (tab xuống dòng, không bị che)

Ảnh “trước khi sửa” của từng lỗi không được giữ lại: thư mục ảnh bị ghi đè bởi lần audit cuối.
Báo cáo chỉ dùng ảnh trạng thái cuối để chứng minh kết quả; mô tả lỗi dựa trên quan sát trực tiếp
và số đo ghi lại trong quá trình kiểm tra.

---

## F. Console và network

Tổng hợp 70 lượt tải trang:

| Loại | Số lượng | Nguồn | Đánh giá |
|---|---|---|---|
| HTTP 401 `GET /api/auth/me` | 40 | `AuthProvider` kiểm tra phiên trên mọi trang khi chưa đăng nhập | **Dự kiến**. Không phải lỗi chức năng, nhưng làm console bẩn. Xem R1 |
| Console “Failed to load resource … 401” | 40 | Hệ quả của 401 ở trên | Dự kiến |
| HTTP 404 `/this-page-does-not-exist` | 5 | Chính route 404 được kiểm tra | Đúng: trả 404 thật |
| Console “Failed to load resource … 404” | 5 | Hệ quả của route 404 | Dự kiến |
| `requestfailed` `net::ERR_ABORTED` trên `?_rsc=` | 33 | Next.js hủy prefetch RSC khi điều hướng | Không ảnh hưởng người dùng |
| Lỗi JavaScript / pageerror | **0** | — | Đạt |
| Hydration warning | **0** | — | Đạt |
| HTTP 5xx | **0** | — | Đạt |
| Asset/ảnh 404 | **0** | — | Đạt |
| CORS / redirect bất thường | **0** | — | Đạt |

Không có yêu cầu API lặp bất thường, không có request nào bị treo. Trong lần chạy thử đầu có 403
từ `/groups/3/quotes` khi customer1 (không phải thành viên) mở bảng so sánh — đúng phân quyền,
sau đó bài kiểm tra được chuyển sang customer2.

Không tắt hay che bất kỳ console error nào.

---

## G. Lỗi phát hiện và mức độ

Không có **P0** hoặc **P1**. Không có luồng nghiệp vụ cốt lõi nào bị chặn.

### G.1 Đã sửa

| ID | Mức | Trang / viewport | Hiện tượng và cách tái hiện | Kỳ vọng | Nguyên nhân | Cách sửa | Bằng chứng |
|---|---|---|---|---|---|---|---|
| D1 | P2 | Tất cả trang, header @ 768×1024 | Mở bất kỳ trang khi đăng nhập admin: nav và nút “Đăng xuất” xuống 2 dòng, logo bị chèn ép | Header một dòng, không chen chữ | Nav desktop bật từ `md` (768px) trong khi nội dung cần ~800px | Chuyển nav/khối người dùng sang `lg` (1024px); tablet dùng menu thu gọn; giảm gap ở md | `admin-admin-tablet.png` (sau sửa); `scrollWidth = 768` |
| D2 | P2 | `/groups/1`, `/groups/3` @ 390, 360 | Khối “Nhu cầu tổng hợp” chia 3 cột: nhãn xuống 3 dòng, số tiền `2.800.000 ₫` / `6.033.333 ₫` sát mép, số lớn sẽ xuống dòng | Nhãn và số đọc rõ, không sát mép | `grid-cols-3` cố định ở mọi kích thước | Mobile xếp nhãn/số thành từng hàng; ≥640px mới 3 cột | `mobile/group-quotes-1-…png` |
| D3 | P2 | `/account`, `/admin` @ 390, 768 | Tab cuối bị cắt khỏi màn hình, không có dấu hiệu cuộn; đo được admin `scrollWidth 817` / `clientWidth 720` tại 768 | Mọi tab nhìn thấy hoặc có chỉ báo cuộn rõ | `overflow-x-auto` giấu tab, không có affordance | Cho thanh tab `flex-wrap` — tab xuống dòng, tất cả hiện | `mobile/admin-0-top.png`, `mobile/account-0-top.png`, `admin-admin-tablet.png` |
| D4 | P2 | `/groups/3/compare` @ 390 | Cuộn ngang bảng làm cột “Tiêu chí” biến mất, chỉ còn các con số | Giữ nhãn tiêu chí khi cuộn ngang | Không có cột dính | Cột đầu `sticky left-0` (z-index, border, rộng 128px mobile / 176px desktop) | `mobile/compare-2-…png`; đo `scrollLeft=364`, trang không tràn |
| D5 | P2 | `/groups/3` @ desktop (người tạo) | Nhóm `comparing` không có nút chuyển sang `closed` dù API cho phép; nhóm kẹt vĩnh viễn ở bước so sánh | Có hành động kết thúc hợp lệ | UI loại trừ `comparing` khỏi nút chuyển trạng thái | Hiện nút “Chuyển sang: Đã kết thúc” cho `comparing` | Tương tác #11: hộp thoại “Kết thúc nhóm này?” |
| D6 | P2 | `/groups/1`, `/groups/3` @ desktop | Bấm “Hủy nhóm” hủy ngay, không xác nhận, không hoàn tác | Phải xác nhận trước hành động không thể hoàn tác | Thiếu bước xác nhận | Modal xác nhận cho Hủy và Kết thúc nhóm; nút “Quay lại” không đổi dữ liệu | Tương tác #11: `cancelTitle`, `stillComparing=true` |
| D7 | P2 | Mọi modal, bàn phím | Focus không vào dialog; Shift+Tab từ dialog nhảy ra sau overlay; đóng không trả focus | Focus bị giữ trong dialog và trả về nút mở | Modal chỉ xử lý Escape, không quản lý focus | Focus dialog khi mở, trap Tab/Shift+Tab, lưu và trả focus khi đóng | Tương tác #7: `focusInDialog=true`, `shiftedStaysInside=true` |
| D8 | P2 | Mọi trang có badge “Dữ liệu minh họa”, “Đang nhận báo giá” | Chữ 11px màu `#c98a06` trên `#fef7e6` chỉ đạt **~2,8:1**, dưới ngưỡng AA 4,5:1 | Tương phản ≥ 4,5:1 | Dùng `solar-600` cho chữ trên nền vàng nhạt | Đổi sang `warning` `#a15c07` → **~4,8:1** | Ảnh mobile: chữ badge đậm hơn, vẫn giữ tông vàng |
| D9 | P3 | `/groups` @ 390, 360 | “Xóa bộ lọc” là mục tiêu 58×16px | Vùng bấm ≥ 24px | Link text nhỏ | `inline-flex min-h-9` → cao 36px | Ảnh `groups-groups-mobile.png` |
| D10 | P3 | Form toàn site | Placeholder dùng `muted/60` ≈ **2,5:1** trên trắng | ≥ 4,5:1 | Giảm opacity | Dùng `placeholder:text-muted` ≈ **5,4:1** | Ảnh form đăng ký/Solar Check |
| D11 | P3 | Tất cả trang | Không có cách bỏ qua nav bằng bàn phím | Có skip link | Thiếu | Thêm “Bỏ qua điều hướng” + `main#main-content` | Tương tác #12: Tab đầu tiên, hash `#main-content` |
| D12 | P3 | Header khi đăng nhập | Tên dài có thể đẩy nav; bản sửa đầu tiên cắt mất tên admin ở desktop (audit bắt được) | Tên dài được cắt gọn, tên ngắn không bị cắt | Thiếu ràng buộc + giới hạn quá hẹp | `max-w-[176px] lg:max-w-[240px] truncate`, gap tablet 8px; audit cuối 0 text bị cắt | `admin-admin-desktop.png`, `admin-admin-tablet.png` |
| D13 | P3 | Form lỗi | Alert đỏ không được công bố cho trình đọc màn hình | Lỗi được thông báo | Thiếu live region | `role="alert"` cho alert `danger` | Mã nguồn `ui.tsx` |

### G.2 Còn lại (không sửa trong phạm vi này)

| ID | Mức | Vấn đề | Lý do không sửa |
|---|---|---|---|
| R1 | P3 | Mỗi trang công khai gọi `/auth/me` và nhận 401, sinh console error | Đúng thiết kế kiểm tra phiên; sửa cần đổi hợp đồng API (`200 {user:null}`) — ngoài phạm vi QA giao diện |
| R2 | P3 | `ERR_ABORTED` cho prefetch RSC khi chuyển trang | Hành vi của Next.js, không ảnh hưởng người dùng |
| R3 | P3 | Link chữ ở footer/thẻ có chiều cao 19–21px | Thuộc ngoại lệ inline/spacing của WCAG 2.5.8; sửa sẽ đổi nhịp bố cục |
| R4 | P3 | Tagline logo 10px | Chữ thương hiệu phụ, tương phản đạt; cố ý nhỏ |
| R5 | P3 | Header bảng so sánh không dính khi cuộn dọc 15 dòng | Cần khung cuộn dọc cố định — thay đổi bố cục lớn hơn phạm vi |
| R6 | P3 | Form báo giá EPC dựa vào 422 của máy chủ thay vì báo lỗi từng trường tại chỗ | Muốn kiểm tra submit phải ghi dữ liệu; validation máy chủ đã có test |
| R7 | P3 | Dữ liệu demo bị bộ E2E làm đầy: 13 nhóm, 10 nhóm “Nhóm kiểm thử” ở trang 1, 31 người dùng | **Không xóa/reset theo yêu cầu.** Trước khi trình diễn nên chạy `docker compose exec backend python -m app.seed --reset` |
| R8 | P3 | Tên truy cập của tab nối liền nhãn + số (“Nhóm của tôi1”) | Ảnh hưởng trình đọc màn hình; sửa nhỏ nhưng ngoài phạm vi hình ảnh |
| R9 | P3 | Mọi trang dùng chung `title` mặc định (chỉ 3 title khác nhau cho 14 route) | Metadata/SEO nằm ngoài yêu cầu QA giao diện |
| R10 | — | Chỉ kiểm tra Chromium; chưa có audit axe/Lighthouse/screen reader | Giới hạn công cụ, ghi nhận trung thực |

---

## H. Các sửa đổi đã thực hiện

Không thay đổi kiến trúc, API, schema, công thức tài chính, giả định tính toán hay nội dung pháp lý.

| File | Thay đổi |
|---|---|
| `frontend/src/components/site-header.tsx` | Nav desktop chuyển từ `md` sang `lg`; gap tablet 8px; tên người dùng truncate theo breakpoint |
| `frontend/src/components/ui.tsx` | Badge `solar` dùng màu chữ đạt AA; placeholder đủ tương phản; alert `danger` có `role="alert"` |
| `frontend/src/components/pagination.tsx` | Thanh tab `flex-wrap`, không còn tab bị giấu |
| `frontend/src/components/modal.tsx` | Focus vào dialog, trap Tab/Shift+Tab, trả focus khi đóng, giữ Escape và khóa cuộn |
| `frontend/src/app/layout.tsx` | Skip link + `main#main-content` |
| `frontend/src/app/groups/[id]/page.tsx` | Khối tổng hợp responsive; mở nút kết thúc nhóm cho `comparing`; modal xác nhận Hủy/Kết thúc |
| `frontend/src/app/groups/[id]/compare/page.tsx` | Cột “Tiêu chí” dính khi cuộn ngang, rộng 128px trên mobile |
| `frontend/src/app/groups/page.tsx` | “Xóa bộ lọc” có vùng bấm 36px |
| `frontend/e2e/visual-audit.mjs` | **Mới**: audit 70 lượt tải + 16 tương tác + JSON + screenshot |
| `frontend/e2e/visual-sections.mjs` | **Mới**: 36 ảnh mobile dạng khung nhìn |

Không có thay đổi backend. Không có dependency mới.

---

## I. Kết quả regression

| Kiểm tra | Lệnh | Kết quả |
|---|---|---|
| TypeScript | `cd frontend && npx tsc --noEmit` | **exit 0** (chạy lại sau thay đổi cuối) |
| Production build | `cd frontend && npm run build` | **exit 0**, 13 route, không cảnh báo chặn |
| E2E hiện có | `cd frontend && npx playwright test` | **13 passed (21,9s)** trên image frontend cuối |
| Audit giao diện | `node e2e/visual-audit.mjs` | **70 trang**, **16/16 tương tác**, 0 tràn ngang, 0 text cắt, 0 field thiếu label, 0 button vô danh, 0 ID trùng |
| Backend | `cd backend && .venv/Scripts/python.exe -m pytest -q` | **71 passed, 1 warning (58,91s)**. Không sửa backend; suite PostgreSQL 71 passed trước đó vẫn là mốc tham chiếu |
| Docker | `docker compose up -d --build frontend` + `ps` | Frontend/backend/db đều `healthy`; `/` trả 200 |

Ghi nhận trung thực về một lần chạy E2E trung gian: sau 9 test đạt, test 10 (yêu cầu xóa dữ liệu)
thất bại; lần chạy lại ngay sau đó và lần chạy cuối đều **13/13**. Log backend không có 429, trace
của lần lỗi bị xóa bởi lần chạy sau nên **không xác định được nguyên nhân**; không thể khẳng định
đó là flake hay lỗi thật. Trạng thái cuối cùng đã được kiểm chứng bằng hai lần chạy đầy đủ.

---

## J. Giới hạn còn lại

1. **Dữ liệu demo đang bị nhiễu** bởi các lần chạy E2E (13 nhóm, 31 người dùng, 10 nhóm “Nhóm kiểm
   thử” chiếm trang đầu). Không xóa theo yêu cầu; cần `seed --reset` trước khi trình diễn.
2. Chưa kiểm tra Firefox/WebKit/Safari; chỉ Chromium 153.
3. Chưa chạy axe/Lighthouse, chưa kiểm tra bằng trình đọc màn hình thật; các kiểm tra a11y ở đây là
   heuristic (heading, label, tên button, tương phản, bàn phím cơ bản).
4. Không thao tác ghi dữ liệu: chưa gửi báo giá mới, chưa hủy/kết thúc nhóm thật, chưa rời nhóm,
   chưa bật chia sẻ liên hệ, chưa gửi khiếu nại, chưa khóa/mở tài khoản.
5. Bảng so sánh dài 15 dòng: cột tiêu chí đã dính, nhưng tên nhà cung cấp ở header bảng vẫn trôi
   khỏi màn hình khi cuộn dọc trên mobile (R5).
6. Thông báo 401 trong console khi chưa đăng nhập vẫn còn (R1); không ảnh hưởng chức năng.
7. Các điểm chặn phi giao diện trong `AUDIT.md` §G vẫn nguyên: chưa đặt lại mật khẩu/xác thực email,
   `SECRET_KEY` mặc định của Compose, xóa dữ liệu thủ công chưa có runbook, chứng từ EPC chỉ là nhãn,
   pháp lý chưa rà soát. Báo cáo này **không** thay đổi kết luận đó.
8. Ảnh “trước khi sửa” không được lưu (xem §E).

---

## K. Kết luận mức sẵn sàng

**UI ready for competition demonstration — có điều kiện.**

Căn cứ:

- 70/70 lượt tải trang ở 5 kích thước: không tràn ngang, không cắt chữ, không field thiếu label,
  không button vô danh, không ID trùng, mỗi trang một `h1`.
- 16/16 tương tác giao diện đạt, gồm các luồng từng lỗi: Solar Check, lọc nhóm, modal, so sánh,
  phân quyền, EPC, admin, tài khoản, bàn phím.
- 13/13 test E2E hiện có đạt trên image cuối.
- 0 lỗi JavaScript, 0 hydration warning, 0 HTTP 5xx, 0 asset hỏng.
- Toàn bộ P2 tìm thấy đã được sửa và kiểm chứng lại; các P3 còn lại không chặn trình diễn.

Điều kiện trước khi trình diễn:

1. Chạy `docker compose exec backend python -m app.seed --reset` để xóa nhóm/người dùng do E2E
   thêm vào (thao tác này **chưa** được thực hiện vì yêu cầu không xóa dữ liệu demo).
2. Trình diễn trên desktop 1440×900 hoặc mobile 390×844; tablet 768×1024 đã đạt nhưng dùng menu thu gọn.
3. Không trình diễn như pilot thật: các điểm chặn B1–B4, B10 trong `AUDIT.md` vẫn còn.

Không đạt “Ready for controlled pilot” và không đạt “Public production” vì lý do phi giao diện đã
ghi trong `AUDIT.md` §G/H.
