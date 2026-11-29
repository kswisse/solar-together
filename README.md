# Solar Together

Nền tảng mua chung và so sánh báo giá điện mặt trời mái nhà theo cộng đồng — bản MVP.

Khách hàng tập hợp nhu cầu theo khu vực, chuẩn hóa yêu cầu, nhận báo giá từ nhiều nhà cung cấp
EPC và tự so sánh. **Đây là nền tảng phần mềm**: không thi công, không bán thiết bị, không góp
vốn, không đồng sở hữu công trình và không bán điện. Mỗi khách hàng ký hợp đồng riêng với nhà
cung cấp mình chọn.

> **BẢN TRÌNH DIỄN CÔNG KHAI — KHÔNG DÀNH CHO KHÁCH HÀNG THẬT.**
> Website công khai của dự án là một bản trình diễn cho cuộc thi khởi nghiệp. Toàn bộ tài khoản,
> nhóm, báo giá và nhà cung cấp trong đó là dữ liệu giả lập. Không nhập số điện thoại, hóa đơn
> điện hoặc bất kỳ thông tin cá nhân thật nào. Không có giao dịch, không có thanh toán và không
> có hoạt động mua bán nào được thực hiện.

**URL bản trình diễn:** _chưa triển khai tại thời điểm viết tài liệu này — xem
[RENDER_DEPLOYMENT.md](RENDER_DEPLOYMENT.md) để tạo nó (miễn phí) và điền URL thật vào đây._

## Stack

| Layer | Công nghệ |
|---|---|
| Frontend | Next.js 15 (App Router), TypeScript, Tailwind CSS v4, Lucide |
| Backend | FastAPI, SQLAlchemy 2, Alembic, Pydantic v2 |
| Database | PostgreSQL 16 (production) / SQLite (dev + tests) |
| Auth | JWT HS256 trong cookie httpOnly `st_token`, SameSite=Lax, 8 giờ |

## Kiến trúc triển khai công khai

```
Trình duyệt
   │  HTTPS (TLS do nền tảng cấp)
   ▼
Render · solar-together-frontend      Next.js 15 standalone, Docker, gói Free, Singapore
   │  fetch + cookie, chỉ origin frontend được CORS cho phép
   ▼
Render · solar-together-backend       FastAPI + Alembic (migration chạy trước khi nhận traffic)
   │  psycopg2, sslmode=require, pool nhỏ
   ▼
Neon PostgreSQL · aws-ap-southeast-1  gói Free, dữ liệu tồn tại lâu dài
```

Không dùng Render Postgres vì bản Free tự xóa sau 30 ngày. Chi tiết từng bước, biến môi trường
và quy trình rollback: [RENDER_DEPLOYMENT.md](RENDER_DEPLOYMENT.md). Checklist trước khi trình
diễn: [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md).

## Ảnh chụp giao diện thật

Chụp từ bản chạy thật (Playwright, Chromium) tại `frontend/e2e/screenshots/`:

| Trang | Ảnh |
|---|---|
| Solar Check — kết quả và giả định | `05-solar-check-result.png` |
| Chi tiết nhóm (desktop) | `06-group-detail-desktop.png` |
| Bảng điều khiển EPC | `08-epc-dashboard.png` |
| So sánh báo giá | `09-compare-desktop.png` |
| Chặn quyền quản trị | `10-permission-denied.png` |
| Quản trị — xác minh EPC | `11-admin-epc-verification.png` |
| Chi tiết nhóm (tablet / mobile) | `13-group-detail-tablet.png`, `14-group-detail-mobile.png` |
| So sánh báo giá (mobile) | `15-compare-mobile.png` |

## Cấu trúc

```
solar-together/
├── MASTERPLAN.md          # kế hoạch gốc + bảng deviations
├── AUDIT.md               # báo cáo kiểm tra cuối (A–H)
├── docker-compose.yml
├── .env.example
├── backend/
│   ├── app/
│   │   ├── assumptions.py # toàn bộ số liệu + công thức ước tính (nguồn duy nhất)
│   │   ├── models.py      # 11 bảng, CHECK constraints
│   │   ├── serializers.py # ranh giới riêng tư
│   │   ├── routers/       # auth, assessments, groups, quotes, epc, admin, account
│   │   └── seed.py        # dữ liệu demo
│   ├── alembic/versions/
│   └── tests/             # 71 test (pytest)
└── frontend/
    └── src/app/           # /, /solar-check, /groups, /groups/[id], /compare, /epc, /admin, /account, /login, /register, /terms, /privacy
```

## Chạy local

Yêu cầu: Python 3.12+, Node 20+, (tuỳ chọn) PostgreSQL 16.

**Backend**

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate            # Windows
pip install -r requirements.txt

# Dev nhanh với SQLite (không cần Postgres):
set DATABASE_URL=sqlite+pysqlite:///./solar.db
python -m alembic upgrade head
python -m app.seed                 # dữ liệu demo
python -m uvicorn app.main:app --reload --port 8000
```

API docs: http://localhost:8000/docs

**Frontend**

```bash
cd frontend
npm install
npm run dev                        # http://localhost:3000
```

Frontend gọi API ở `http://localhost:8000` (đổi bằng `NEXT_PUBLIC_API_URL`). Dùng `localhost` cho
cả hai phía — không trộn `127.0.0.1`, vì cookie `SameSite=Lax` sẽ không được gửi.

## Chạy bằng Docker

```bash
copy .env.example .env
docker compose up --build
docker compose exec backend python -m app.seed
```

Sau đó mở http://localhost:3000. Migration chạy tự động khi container backend khởi động.

## Tài khoản demo

Mật khẩu chung của các tài khoản công khai: `Demo@123456`

| Vai trò | Email | Công khai? |
|---|---|---|
| Khách hàng | `customer1@demo.solartogether.vn` … `customer6@demo.solartogether.vn` | Có |
| EPC (hồ sơ minh họa đã duyệt) | `epc1@demo.solartogether.vn` | Có |
| EPC (chờ duyệt) | `epc2@demo.solartogether.vn` | Có |
| Quản trị viên | `admin@demo.solartogether.vn` | **Không** — xem bên dưới |

Tài khoản demo là **tài khoản dùng chung cho trình diễn**, không chứa dữ liệu khách hàng thật và
có thể bị người khác sửa dữ liệu.

**Quản trị viên trên bản công khai:** khi chạy seed với `DEMO_MODE=true`, mật khẩu admin được sinh
ngẫu nhiên (hoặc lấy từ `DEMO_ADMIN_PASSWORD`) và **không được in ra**. Không có thông tin đăng
nhập quản trị nào xuất hiện trên website, trong README hay trong log. Trang `/login` cũng ẩn mục
quản trị khi `NEXT_PUBLIC_DEMO_MODE=true`.

Mọi dữ liệu demo (nhóm, báo giá, nhà cung cấp) là hư cấu và được gắn nhãn trong giao diện. Giá
trong báo giá demo hiển thị kèm nhãn “Giá minh họa – không phải báo giá thực tế.”

## Quy tắc nghiệp vụ được backend cưỡng chế

- Chỉ tài khoản `customer` tạo nhóm và tham gia nhóm; EPC không tạo nhóm, không tham gia nhóm.
- Tham gia nhóm chỉ ở trạng thái `gathering`/`normalizing`; người tạo nhóm không thể rời nhóm.
- Chuyển trạng thái theo máy trạng thái: `gathering → normalizing → receiving_quotes → comparing →
  closed|cancelled`; bước nhảy không hợp lệ trả 409.
- RFQ cần ≥ 2 thành viên quan tâm; tạo RFQ chuyển nhóm sang `receiving_quotes`.
- Chỉ EPC gửi báo giá; mỗi EPC một báo giá cho mỗi RFQ; chỉ sửa báo giá của mình và trước hạn.
- Chỉ thành viên nhóm hoặc người tạo nhóm xem được báo giá và nội dung RFQ.
- EPC chỉ thấy họ tên + số điện thoại của thành viên đã bật `share_contact_with_epc`.
- Số liệu tổng hợp của nhóm chỉ trả về khi có ≥ 3 thành viên có bản ước tính.
- Chỉ admin xác minh EPC, khóa/mở tài khoản, xử lý khiếu nại; admin không thể tự khóa mình.
- Xóa bản ước tính đang gắn với nhóm trả 409.
- Mọi hành động quản trị quan trọng ghi vào `audit_log`.

## Kiểm thử

```bash
cd backend
.venv\Scripts\python.exe -m pytest -q
```

Kết quả thực tế: **77 passed** trên PostgreSQL 16.16 (dùng database dùng một lần):

```bash
DATABASE_URL="postgresql+psycopg2://solar:solar@localhost:5432/solar_test" \
SECRET_KEY="pg-test-secret" .venv/Scripts/python.exe -m pytest -q
# 77 passed
```

Mặc định (không đặt `DATABASE_URL`) suite chạy trên SQLite và cũng drop/create toàn bộ bảng
mỗi test, nên chỉ trỏ vào database dùng một lần.

Frontend:

```bash
cd frontend
npx tsc --noEmit     # sạch
npm run build        # 13 route, build thành công
```

### Kiểm thử end-to-end (trình duyệt)

Yêu cầu stack Docker đang chạy (`docker compose up -d`), sau đó:

```bash
cd frontend
npx playwright test          # hoặc: npm run test:e2e
```

13 test đi hết hành trình: đăng ký → đăng nhập → Solar Check → tạo nhóm → tài khoản thứ hai
tham gia → tạo RFQ → EPC gửi báo giá → so sánh báo giá → chặn quyền admin → yêu cầu xóa dữ
liệu → admin xác minh EPC → trạng thái loading → layout tablet/mobile. Ảnh chụp thật được lưu
ở `frontend/e2e/screenshots/`.

Lưu ý: test ghi dữ liệu vào chính database demo. Sau khi chạy, làm sạch bằng
`docker compose exec backend python -m app.seed --reset` (lệnh này xóa toàn bộ dữ liệu demo
rồi tạo lại).

## Công thức ước tính

Toàn bộ nằm trong `backend/app/assumptions.py`. Mỗi lần tính, API trả về cả `assumptions`,
`steps` (công thức dạng chữ), `warnings` và `limitations` để giao diện hiển thị công khai. Không
có bức xạ, giá điện hay giá thi công nào được trình bày như số liệu thị trường — tất cả là giả
định minh họa, gắn nhãn “Dữ liệu minh họa – cần xác minh bằng khảo sát và báo giá thực tế.”

Khi thiếu dữ liệu đầu vào, API trả `status: "insufficient_data"` và không đưa ra con số ước tính.

## Bản trình diễn công khai (`DEMO_MODE`)

Bản công khai bật `DEMO_MODE=true` ở backend và `NEXT_PUBLIC_DEMO_MODE=true` ở frontend.
Đây **không chỉ là ẩn nút trên giao diện** — backend tự cưỡng chế:

| Hành vi | Khi `DEMO_MODE=true` |
|---|---|
| `POST /api/auth/register` | Trả 403, không ghi bản ghi nào. Tài khoản seed vẫn đăng nhập được |
| Số điện thoại trả về cho EPC | Bị che: `091•••78 (ẩn trong bản demo)` |
| Mật khẩu admin khi seed | Sinh ngẫu nhiên, không in ra, trừ khi đặt `DEMO_ADMIN_PASSWORD` |
| `SECRET_KEY` mặc định | Ứng dụng từ chối khởi động |
| `GET /api/meta` | Trả `demo_mode`, `registration_enabled`, nội dung cảnh báo |
| Giao diện | Banner toàn trang, ghi chú ở Solar Check / tạo nhóm / đăng ký, ẩn mục quản trị ở trang đăng nhập |

Chạy thử cục bộ ở chế độ demo:

```bash
# backend
DEMO_MODE=true SECRET_KEY="$(python -c 'import secrets; print(secrets.token_urlsafe(48))')" \
  .venv/Scripts/python.exe -m uvicorn app.main:app --port 8000
# frontend
NEXT_PUBLIC_DEMO_MODE=true npm run dev
```

### CI

`.github/workflows/ci.yml` chạy ba job: test backend trên PostgreSQL 16, typecheck + build
frontend, và Playwright E2E trên stack Docker. `render.yaml` đặt `autoDeployTrigger: checksPass`
nên Render chỉ triển khai khi các check này xanh.

## Giới hạn đã biết

- Bản MVP chưa có upload tệp; hồ sơ xác minh EPC chỉ là danh sách tên tài liệu.
- Chưa có email giao dịch, chưa có thông báo đẩy, chưa có thanh toán.
- Rate limit đăng nhập/đăng ký lưu trong bộ nhớ tiến trình — nhiều instance cần Redis hoặc rate
  limit ở gateway; sau reverse proxy phải cấu hình proxy tin cậy để không dùng chung một xô.
- Yêu cầu xóa dữ liệu khóa tài khoản ngay nhưng việc xóa bản ghi do admin xử lý thủ công, chưa
  có runbook và chưa có log xóa.
- Chưa có đặt lại mật khẩu và chưa xác thực email — người dùng quên mật khẩu sẽ không tự khôi
  phục được.
- Chưa có phân trang cho bảng quản trị (giới hạn 200 bản ghi mỗi danh sách, có hiển thị
  "Hiển thị N trên TOTAL" khi bị cắt).
- Chưa có i18n; toàn bộ giao diện tiếng Việt.
- Test end-to-end ghi vào database demo; chạy `--reset` sau khi kiểm thử.
- Chưa đặt header bảo mật (CSP, X-Frame-Options, Referrer-Policy) — nên thêm ở proxy.

## Lưu trữ và xóa dữ liệu (đề xuất vận hành — cần luật sư xác nhận)

| Dữ liệu | Thời hạn đề xuất | Hiện trạng |
|---|---|---|
| Tài khoản đang hoạt động | Trong thời gian tài khoản tồn tại | — |
| Tài khoản có yêu cầu xóa | Khóa ngay; xử lý trong 30 ngày | Thủ công, chưa tự động |
| Bản ghi đồng ý + nhật ký kiểm toán | 5 năm | Không xóa |
| Nhóm/RFQ/báo giá đã kết thúc | 2 năm | Không xóa |
| Khiếu nại | Sau xử lý + 2 năm | Không xóa |

Yêu cầu xóa dữ liệu hiện chỉ **khóa tài khoản** (`pending_deletion`), không xóa cứng bản ghi,
để không phá vỡ nhật ký kiểm toán và dữ liệu báo giá cần cho tranh chấp. Việc xóa dữ liệu cá
nhân phải do admin thực hiện theo quy trình được ghi lại.

## Ghi chú pháp lý cần rà soát trước khi vận hành

1. Điều khoản sử dụng và chính sách quyền riêng tư hiện là **bản nháp**, chưa được luật sư rà soát.
2. Tuân thủ **Luật số 91/2025/QH15** về bảo vệ dữ liệu cá nhân và **Nghị định 356/2025/NĐ-CP**:
   cần đầu mối liên hệ chính thức, quy trình xử lý yêu cầu trong thời hạn luật định và đánh
   giá tác động xử lý dữ liệu cá nhân. Nghị định 13/2023/NĐ-CP không còn là căn cứ chính
   trong tài liệu này.
3. Cần xác nhận mô hình “tập hợp nhu cầu + mời báo giá” không bị xếp vào hoạt động môi giới bất
   động sản, sàn thương mại điện tử hay xúc tiến thương mại có điều kiện công bố riêng.
4. Không được dùng thông điệp “giảm giá”, “bảo đảm chất lượng”, “hoàn vốn X năm” trong quảng cáo
   khi chưa có căn cứ kiểm chứng.
