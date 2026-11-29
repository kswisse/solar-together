# AUDIT — Solar Together (Stage 2, pre-pilot hardening)

Ngày kiểm tra: 29/11/2026. Mọi con số dưới đây là output thật của lần chạy cuối cùng
trên máy này, không phải dự kiến. Những mục chưa kiểm tra được ghi rõ là chưa kiểm tra.

Môi trường: Windows 11, Git Bash, Docker 29.7.2 / Compose v5.5.0, Node 24.18.0,
Python 3.12 (venv trong `backend/.venv`), Playwright 1.63.0 (Chromium).

---

## A. Docker và PostgreSQL

### A.1 Kết quả build và khởi chạy

```
docker compose build            → EXIT=0
  Image solar-together-backend  Built
  Image solar-together-frontend Built

docker compose up -d            → EXIT=0
  backend  Up (healthy)
  db       Up (healthy)
  frontend Up (healthy)
```

| Hạng mục | Cách kiểm tra | Kết quả |
|---|---|---|
| PostgreSQL 16 | `psql -tAc "select version();"` | `PostgreSQL 16.16 on x86_64-pc-linux-musl` |
| Backend image | `docker compose build backend` | Build thành công, `python:3.12-slim` |
| Frontend image | `docker compose build frontend` | Build thành công, `node:22-alpine`, output `standalone` |
| Biến môi trường | `docker compose config` + log backend | `DATABASE_URL`, `SECRET_KEY`, `FRONTEND_ORIGIN`, `COOKIE_SECURE` được inject đúng |
| Alembic migration | `docker compose exec backend alembic current` | `4c1d9a7b2e50 (head)`, chạy tự động lúc container start |
| Bảng đã tạo | `information_schema.tables` | 11 bảng nghiệp vụ + `alembic_version`; `group_members.contact_consent_at` là `timestamp with time zone` |
| Seed | `docker compose exec backend python -m app.seed` | `Seeded demo data`; 9 users, 3 groups, 3 quotes, 2 RFQs |
| Backend ↔ frontend | `curl localhost:8000/api/health` → 200; `curl localhost:3000/` → 200; đăng nhập qua UI trong Playwright | Thông suốt (xem §B) |
| Persistence sau restart | `docker compose restart db` rồi đếm lại | Vẫn 9 users / 3 groups — dữ liệu nằm trong volume `db_data` |
| Healthcheck | `docker compose ps` | Cả 3 service `healthy`; backend dùng `/api/health`, frontend dùng `wget http://127.0.0.1:3000/` |

Backend log trong lúc chạy cho thấy healthcheck gọi `/api/health` đều đặn 200. Các request
`GET /health` trả 404 là do healthcheck của image base dò nhầm path; healthcheck khai báo
trong Compose dùng đúng `/api/health` nên trạng thái vẫn `healthy`.

### A.2 Test backend trên PostgreSQL (không dùng SQLite)

Tạo database dùng một lần `solar_test` trong container `db`, rồi chạy toàn bộ suite với
`DATABASE_URL` trỏ vào PostgreSQL:

```
cd backend
DATABASE_URL="postgresql+psycopg2://solar:solar@localhost:5432/solar_test" \
SECRET_KEY="pg-test-secret" .venv/Scripts/python.exe -m pytest -q

71 passed, 1 warning in 79.26s
```

`conftest.py` dùng `os.environ.setdefault` nên PostgreSQL chỉ cần override qua biến môi
trường, không sửa file. Suite drop/create toàn bộ bảng mỗi test, vì vậy chỉ dùng database
dùng một lần.

---

## B. Kiểm thử trình duyệt

Bộ test: `frontend/e2e/pilot.spec.ts` (13 test, chạy tuần tự, mỗi tài khoản một session
riêng), cấu hình `frontend/playwright.config.ts`.

```
cd frontend && npx playwright test
13 passed (22.0s)
```

Chạy trên stack Docker thật (`localhost:3000` + `localhost:8000` + PostgreSQL), không mock
API, không seed trực tiếp bằng SQL: mọi bước đều thao tác qua giao diện.

| # | Hành trình | Bằng chứng |
|---|---|---|
| 1 | Đăng ký: bỏ trống đồng ý → lỗi; đồng ý → tạo tài khoản; trạng thái rỗng của tài khoản mới | `01`, `02`, `03` |
| 2 | Đăng xuất, sai mật khẩu → lỗi, đăng nhập đúng → vào tài khoản | `04` |
| 3 | Solar Check: đầu vào 0 → `insufficient_data`; đầu vào hợp lệ → công thức, giả định, nhãn minh họa; lưu bản ước tính (POST 201) | `05` |
| 4 | Tạo nhóm mua chung, chuyển tới trang nhóm, thấy 1/6 thành viên | `06` |
| 5 | Tài khoản thứ hai đăng ký, tham gia nhóm, thấy 2/6 và nút "Rời nhóm"; không có nút quản lý của người tạo | `07` |
| 6 | Người tạo chuyển `gathering → normalizing`, tạo RFQ, nhóm sang `receiving_quotes` | (ảnh `13`/`14` chụp trạng thái sau RFQ) |
| 7 | EPC đăng nhập, mở RFQ của nhóm, gửi báo giá đầy đủ, thấy xác nhận và báo giá trong "Báo giá của tôi" | `08` |
| 8 | Khách hàng mở trang so sánh, thấy báo giá, thấy tuyên bố không xếp hạng | `09` |
| 9 | Khách hàng mở `/admin` → bị chặn ở giao diện | `10` |
| 10 | Yêu cầu xóa dữ liệu: khóa tài khoản, đăng nhập lại bị từ chối, admin thấy "Chờ xóa dữ liệu" | `17`, `18` |
| 11 | Admin xác minh EPC kèm lý do bắt buộc, thấy người duyệt + thời điểm, nhật ký kiểm toán có bản ghi | `11` |
| 12 | Trạng thái loading của admin khi API bị làm chậm 2,5 giây | `12` |
| 13 | Layout tablet (768×1024) và mobile (390×844); bảng so sánh không đẩy trang ngang | `13`, `14`, `15`, `16` |

Ảnh chụp thật nằm trong `frontend/e2e/screenshots/` (18 ảnh, sinh bởi lần chạy cuối).

Đã xem trực tiếp các ảnh `06` (desktop), `11` (admin), `14` (mobile nhóm), `15` (mobile so
sánh): bố cục đúng, không tràn khung, footer/header ổn định, bảng so sánh cuộn ngang trong
khung thay vì phá layout trang.

### B.1 Đã kiểm tra

Đăng ký, đăng nhập, đăng xuất, validation form (đồng ý quyền riêng tư, sai mật khẩu), trạng
thái rỗng, trạng thái loading, chặn quyền, tạo bản ước tính, tạo nhóm, tham gia nhóm, chuyển
trạng thái nhóm, tạo RFQ, EPC gửi báo giá, so sánh báo giá, admin xác minh EPC, yêu cầu xóa
dữ liệu, ba kích thước màn hình.

### B.2 Chưa kiểm tra (ghi nhận trung thực)

- Không bấm thử: rời nhóm, bật/tắt chia sẻ liên hệ sau khi đã tham gia, sắp xếp bảng so sánh,
  gửi khiếu nại, admin khóa/mở tài khoản, trang `/terms`, `/privacy` trên trình duyệt.
  Các luồng này có test backend tương ứng nhưng chưa có test giao diện.
- Không kiểm tra bằng trình duyệt thật khác Chromium (Firefox/WebKit/Safari).
- Không đo hiệu năng, không chạy Lighthouse hay audit accessibility.
- Test e2e ghi dữ liệu vào chính database demo. Sau nhiều lần chạy, dữ liệu demo bị tích tụ
  (xem §G). Dùng `python -m app.seed --reset` để làm sạch.

---

## C. Bảo mật

| # | Hạng mục | Phát hiện | Mức | Trạng thái |
|---|---|---|---|---|
| S1 | Băm mật khẩu | bcrypt cost 12 trên SHA-256 pre-hash (tránh giới hạn 72 byte với tiếng Việt) | — | Đạt |
| S2 | Phiên | JWT HS256 8 giờ trong cookie `httpOnly`, `SameSite=Lax`, `secure` theo env; mỗi request kiểm tra lại `status` của user | — | Đạt |
| S3 | Phân quyền | `require_customer/epc/admin` + kiểm tra sở hữu trong handler; đã kiểm chứng bằng test backend và test trình duyệt (khách hàng mở `/admin` bị chặn) | — | Đạt |
| S4 | CORS | Đúng một origin từ `FRONTEND_ORIGIN`, `allow_credentials=True`, không wildcard | — | Đạt |
| S5 | CSRF | API chỉ nhận JSON, cookie `SameSite=Lax`, CORS chặn cross-origin có preflight; không có CSRF token | Thấp | Chấp nhận cho mô hình hiện tại; cần token hoặc kiểm tra `Origin` nếu sau này thêm form HTML/subdomain tin cậy |
| S6 | Injection | Toàn bộ truy vấn qua ORM/SQLAlchemy, không có `text()`/SQL thô nào trong `backend/app` | — | Đạt |
| S7 | XSS | 0 lần `dangerouslySetInnerHTML`; React escape mặc định | — | Đạt |
| S8 | Bí mật | `SECRET_KEY` từ env; `check_secret_key()` **raise** nếu vẫn là placeholder mà `COOKIE_SECURE=true`, cảnh báo nếu không | Cao (nếu deploy nguyên trạng) | Đã có guard; `docker-compose.yml` vẫn dùng secret dev mặc định → phải đặt `SECRET_KEY` thật trước khi mở cho người dùng |
| S9 | Rate limiting | Trong tiến trình: login 5/phút/email+IP, register 10/phút/IP; khóa theo `request.client.host` | Trung bình | Chấp nhận cho 1 process; xem C.1 |
| S10 | Thu hồi token | Không có denylist; token sống tới 8 giờ. Giảm nhẹ: khóa/`pending_deletion` bị từ chối ở mọi request | Thấp | Ghi nhận; cần store chia sẻ nếu nhiều instance |
| S11 | Dữ liệu nhạy cảm | Số điện thoại không nằm trong payload công khai; liên hệ EPC chỉ trả khi thành viên đồng ý **và** RFQ còn mở **và** chưa quá hạn | — | Đạt, có test |
| S12 | Hành động quản trị | Ghi `audit_logs`; không tự khóa mình; không đổi trạng thái admin khác; tài khoản `pending_deletion` trả 409 | — | Đạt |
| S13 | Log | Chỉ access log của uvicorn (method/path/status), không log body, mật khẩu hay token; không có `console.log` ở frontend | — | Đạt |
| S14 | Khôi phục tài khoản | **Không có chức năng quên/đặt lại mật khẩu, không xác thực email** | Cao | Chặn pilot thật: người dùng quên mật khẩu sẽ mất tài khoản |
| S15 | Header bảo mật | Chưa đặt `X-Frame-Options`, `Referrer-Policy`, CSP | Thấp | Ghi nhận; thêm ở reverse proxy hoặc `next.config` trước production |

### C.1 Rate limit trong bộ nhớ: có chấp nhận được không?

Có, cho giai đoạn một tiến trình cục bộ:

- Bộ đếm nằm trong RAM của tiến trình backend. Với một container backend duy nhất, nó chặn
  được dò mật khẩu cơ bản và spam đăng ký — đúng mục tiêu của pilot có kiểm soát.
- Nhược điểm đã biết: (1) reset khi restart; (2) mỗi worker/instance có bộ đếm riêng nên
  giới hạn thực tế nhân lên theo số worker; (3) sau reverse proxy, `request.client.host` là
  IP proxy nên mọi người dùng chung một xô → cần đọc `X-Forwarded-For` với danh sách proxy
  tin cậy, hoặc khóa theo tài khoản.

Điều kiện bắt buộc trước khi chạy nhiều worker/instance: chuyển sang store chia sẻ (Redis)
hoặc rate limit ở tầng gateway. **Chưa** thêm Redis ở bước này vì chưa có nhu cầu đo được:
hệ thống đang chạy một process và test tải chưa chứng minh cần thiết.

---

## D. Dữ liệu cá nhân và quyền riêng tư

Khung pháp lý được dùng trong tài liệu và giao diện: **Luật số 91/2025/QH15** và
**Nghị định 356/2025/NĐ-CP**. README chỉ còn nhắc Nghị định 13/2023/NĐ-CP để nói rằng văn bản
đó không còn là căn cứ chính.
Đây là mô tả kỹ thuật, **không phải tuyên bố tuân thủ pháp luật**.

### D.1 Những gì đã có trong mã

| Yêu cầu | Cách đáp ứng | Bằng chứng |
|---|---|---|
| Đồng ý trước khi chia sẻ với EPC | Mặc định `share_contact_with_epc = false`; chỉ thành viên bật mới xuất hiện trong danh sách liên hệ | `test_epc_only_sees_contacts_of_consenting_members` |
| Bằng chứng đồng ý + thời điểm | `group_members.contact_consent_at` ghi khi bật, xóa khi tắt; trả về trong `membership_public` và danh sách liên hệ EPC | `test_contact_consent_records_and_clears_a_timestamp`, `test_contacts_carry_the_consent_timestamp` |
| Đồng ý chính sách khi đăng ký | `customer_profiles.consent_privacy_at` + bản ghi `audit_logs` action `privacy.consent_recorded` với `policy_version` cho **mọi** vai trò | `test_privacy_consent_is_recorded_for_every_role` |
| Giới hạn mục đích | Dữ liệu nhóm công khai chỉ có số đếm; số liệu tổng hợp chỉ trả khi ≥ 3 thành viên có bản ước tính | `test_public_group_payload_exposes_no_member_pii` |
| Thu hẹp dữ liệu | Không CMND/CCCD, không địa chỉ nhà, không số tài khoản, không mã khách hàng điện lực; điện thoại tùy chọn | `models.py` |
| Kiểm soát truy cập | Xem §C mục S3, S11 | test backend + trình duyệt |
| Rút lại đồng ý | Tắt checkbox trong nhóm → `contact_consent_at` về `null`, liên hệ biến mất khỏi API EPC ngay | test backend |
| Yêu cầu xóa dữ liệu | `POST /api/account/deletion-request` khóa tài khoản ngay, ghi audit, xóa cookie; admin thấy trạng thái "Chờ xóa dữ liệu" và API từ chối kích hoạt lại | test backend + `e2e` test 10 |
| Chia sẻ bên thứ ba | Chỉ EPC, chỉ khi đồng ý, chỉ khi RFQ mở và chưa quá hạn; đóng/quá hạn → `contacts_withheld_reason` | `test_contacts_are_withheld_after_the_group_leaves_receiving_quotes`, `test_contacts_are_withheld_after_the_deadline` |
| Audit trail | Đăng ký/đồng ý, tạo nhóm, đổi trạng thái, tạo RFQ, gửi/sửa báo giá, xác minh EPC, khóa tài khoản, xử lý khiếu nại, yêu cầu xóa | `audit.py` + `audit_logs` |

### D.2 Chính sách lưu trữ (đề xuất vận hành — cần luật sư xác nhận)

| Loại dữ liệu | Thời hạn đề xuất | Cơ chế hiện tại |
|---|---|---|
| Tài khoản đang hoạt động | Trong thời gian tài khoản tồn tại | — |
| Tài khoản có yêu cầu xóa | Khóa ngay; xử lý dữ liệu trong 30 ngày | Thủ công bởi admin (chưa tự động) |
| Bản ghi đồng ý + nhật ký kiểm toán | Giữ lại để truy vết (đề xuất 5 năm) | Không xóa |
| Báo giá, RFQ, nhóm đã kết thúc | Giữ để đối chiếu khi có tranh chấp (đề xuất 2 năm) | Không xóa |
| Khiếu nại | Giữ tới khi xử lý xong + 2 năm | Không xóa |

Chưa có job tự động thanh lọc. Xóa dữ liệu cá nhân khỏi tài khoản `pending_deletion` hiện là
thao tác thủ công, **chưa có runbook và chưa có log xóa** — đây là việc phải làm trước pilot
thật.

### D.3 Vấn đề cần luật sư rà soát

1. Đầu mối liên hệ chính thức về quyền riêng tư và thời hạn phản hồi yêu cầu.
2. Đánh giá tác động xử lý dữ liệu cá nhân (DPIA) và nghĩa vụ thông báo/đăng ký theo
   Luật 91/2025/QH15 và Nghị định 356/2025/NĐ-CP.
3. Căn cứ pháp lý và thời hạn lưu trữ cụ thể cho từng bảng (bảng ở D.2 chỉ là đề xuất).
4. Chuyển dữ liệu xuyên biên giới nếu dùng hạ tầng ngoài Việt Nam.
5. Mô hình "tập hợp nhu cầu + mời báo giá" có bị xếp vào môi giới/sàn TMĐT/xúc tiến thương
   mại hay không.
6. Quyền truy cập và **chỉnh sửa** dữ liệu: hiện người dùng chỉ xem được dữ liệu của mình,
   chưa tự sửa được họ tên/số điện thoại (xem §G).
7. Nội dung điều khoản/chính sách hiện là bản nháp, chưa qua luật sư.

---

## E. Kiểm toán phép tính

Toàn bộ nằm trong `backend/app/assumptions.py`; frontend chỉ gọi
`POST /api/assessments/estimate` và hiển thị, **không có công thức riêng** (đã kiểm tra
`solar-check/page.tsx` chỉ có `toNumber` để parse input).

### E.1 Biến đầu vào

| Biến | Đơn vị | Bắt buộc | Giới hạn (Pydantic) |
|---|---|---|---|
| `monthly_bill` | VND/tháng | Một trong hai | 0 … 10.000.000.000 |
| `monthly_consumption_kwh` | kWh/tháng | Một trong hai | 0 … 1.000.000 |
| `daytime_ratio` | tỷ lệ 0–1 | Không | 0 … 1 |
| `roof_area_m2` | m² | Không | 0 … 100.000 |

### E.2 Giả định (toàn bộ là số minh họa, trả về trong `assumptions[]`)

| Khóa | Giá trị | Đơn vị | Ý nghĩa |
|---|---|---|---|
| `specific_yield_kwh_per_kwp_day` | 3,8 | kWh/kWp/ngày | Sản lượng minh họa |
| `system_cost_vnd_per_kwp` | 15.000.000 | VND/kWp | Suất đầu tư minh họa |
| `roof_area_m2_per_kwp` | 5,0 | m²/kWp | Diện tích mái trên mỗi kWp |
| `default_electricity_price_vnd_per_kwh` | 2.500 | VND/kWh | Chỉ dùng khi thiếu hóa đơn hoặc sản lượng |
| `default_daytime_ratio` | 0,4 | tỷ lệ | Chỉ dùng khi người dùng để trống |

Không có bức xạ, giá điện, giá thi công hay tỷ lệ suy giảm nào được trình bày như số liệu
thị trường; mọi kết quả mang nhãn `LABEL`.

### E.3 Công thức và kiểm tra đơn vị

1. `giá điện = monthly_bill / monthly_consumption_kwh` → VND/kWh (chỉ khi cả hai > 0; ngược
   lại dùng 2.500 và ghi `price_source = "assumption"`).
2. `sản lượng = monthly_bill / giá điện` → kWh/tháng (chỉ khi thiếu sản lượng).
3. `công suất theo nhu cầu = (sản lượng / 30) / 3,8` → (kWh/ngày) / (kWh/kWp/ngày) = kWp.
4. `công suất theo mái = roof_area_m2 / 5,0` → m² / (m²/kWp) = kWp.
5. `công suất = min(hai giá trị trên)`, làm tròn lên bội số 0,5 kWp, sàn 0,5 kWp.
6. `sản lượng năm = công suất × 3,8 × 365` → kWp × kWh/kWp/ngày × ngày = kWh/năm.
7. `điện tự dùng = min(sản lượng năm, sản lượng tháng × 12 × tỷ lệ ban ngày)` → kWh/năm.
8. `tiết kiệm = điện tự dùng × giá điện` → kWh × VND/kWh = VND/năm.
9. `đầu tư = công suất × 15.000.000` → kWp × VND/kWp = VND.
10. `hoàn vốn đơn giản = đầu tư / tiết kiệm` → năm; `null` nếu tiết kiệm = 0.

Đơn vị nhất quán ở cả 10 bước. Không chiết khấu, không suy giảm, không bán điện dư — đã ghi
trong `LIMITATIONS`.

### E.4 Trường hợp biên (test tự động)

| Trường hợp | Kỳ vọng | Test |
|---|---|---|
| Đầu vào cơ sở 3.000.000 VND / 900 kWh / 0,4 / 40 m² | 8,0 kWp; 11.096 kWh/năm; 4.320 kWh tự dùng; 14.400.000 VND/năm; 120.000.000 VND; 8,3 năm | `test_base_case_matches_hand_calculation` |
| Mái 10 m² | 2,0 kWp, giới hạn bởi diện tích mái | `test_roof_area_limits_capacity...` |
| Chỉ có hóa đơn | dùng 2.500 VND/kWh, suy ra 1.200 kWh, 10,5 kWp, 10,9 năm | `test_bill_only_uses_documented_defaults` |
| Không có dữ liệu | `insufficient_data`, `results = null`, `steps = []` | `test_missing_inputs...` |
| Mái = 0 | cảnh báo, không âm thầm bỏ qua | `test_zero_roof_area...` |
| Mái 1 m² (< mức tối thiểu 0,5 kWp) | 0,5 kWp **kèm cảnh báo vượt giới hạn mái** | `test_roof_smaller_than_minimum_system_is_disclosed` |
| Tỷ lệ ban ngày = 0 | tiết kiệm 0, hoàn vốn `null`, có cảnh báo | `test_zero_daytime_ratio...` |
| Tiêu thụ 5 kWh/tháng | cảnh báo bất thường + cảnh báo hoàn vốn > 25 năm | `test_implausibly_small_consumption...` |
| Nhiều mức mái | công suất luôn ≥ 0,5 và là bội số 0,5 | `test_capacity_is_always_a_positive_multiple...` |

### E.5 Khoảng trống đã biết

- Chưa mô hình hóa suy giảm tấm pin, lãi vay, thuế, bảo trì, bán điện dư, giới hạn đồng hồ.
- Làm tròn lên 0,5 kWp có thể vượt nhu cầu thực (đã ghi trong `LIMITATIONS`).
- `specific_yield` không đổi theo vùng/khoảng thời gian; đây là giả định minh họa duy nhất.

---

## F. Xác minh EPC

### F.1 Trạng thái và chuyển đổi

`unverified → pending` (EPC gửi hồ sơ) → `verified` | `rejected` (admin quyết định).
Hồ sơ `verified` có thể bị **thu hồi** bằng quyết định `rejected` mới. `unverified` không thể
bị xét duyệt (409). Mỗi lần quyết định đều ghi đè `reviewed_at`, `reviewed_by`, ghi chú và
thêm một dòng audit `epc_verification.reviewed` với `decision`, `note`, `from` và danh sách
tài liệu tại thời điểm duyệt.

### F.2 Hiển thị

- `is_verified` chỉ `true` khi `verification_status == "verified"`.
- Báo giá hiển thị trạng thái của EPC (`epc_is_verified`), không có nhãn "đối tác tin cậy".
- Admin thấy: tài liệu đã gửi, lý do quyết định, người duyệt (tên + email), thời điểm duyệt.
- EPC thấy trạng thái của mình và ghi chú của admin.

### F.3 Bằng chứng đã chạy

- Test backend: duyệt thiếu lý do → 422; duyệt → `verified` + `reviewed_by`; duyệt lại sang
  `rejected` → đổi trạng thái + ghi audit.
- Test trình duyệt 11: admin nhập lý do, bấm xác minh, thấy "Người duyệt:" và bản ghi
  `epc_verification.reviewed` trong nhật ký.

### F.4 Giới hạn

- Nền tảng **không lưu tệp** chứng từ; EPC chỉ nhập **tên tài liệu**. Vì vậy "verified" nghĩa
  là "admin đã đối chiếu hồ sơ ngoài hệ thống và ghi lại lý do", không phải "hệ thống đã kiểm
  tra chứng từ". Cần object storage + quét mã độc + quy trình lưu vết trước pilot thật.
- Dữ liệu seed `epc1` ở trạng thái `verified` là **dữ liệu minh họa**, có badge "Tài khoản
  demo" trong admin và nhãn dữ liệu minh họa trong UI; không phải nhà cung cấp thật.
- Chưa có quy trình định kỳ rà soát lại hồ sơ đã xác minh.

---

## G. Điểm chặn còn lại

| # | Điểm chặn | Mức | Ghi chú |
|---|---|---|---|
| B1 | Chưa có đặt lại mật khẩu / xác thực email | Cao | Cần email giao dịch trước pilot thật |
| B2 | `SECRET_KEY` mặc định trong Compose | Cao | Guard đã raise khi `COOKIE_SECURE=true`; phải đặt secret thật + TLS |
| B3 | Xóa dữ liệu thủ công, chưa có runbook/log | Cao | Cần quy trình + thời hạn đã được duyệt |
| B4 | Chứng từ xác minh EPC chỉ là nhãn | Trung bình | Cần storage + scanning |
| B5 | Rate limit trong RAM, khóa theo IP | Trung bình | Đủ cho 1 process; cần Redis/gateway khi >1 |
| B6 | Không thu hồi được JWT trước hạn | Thấp | Cần store chia sẻ nếu nhiều instance |
| B7 | Người dùng chưa tự sửa được hồ sơ | Trung bình | Ảnh hưởng quyền chỉnh sửa dữ liệu |
| B8 | Chưa có phân trang admin | Thấp | 200 bản ghi gần nhất + `total`/`limited` trung thực; dưới ngưỡng này chưa cần |
| B9 | Test e2e ghi vào DB demo | Thấp | Chạy `python -m app.seed --reset` sau khi test |
| B10 | Chưa rà soát pháp lý (Luật 91/2025, NĐ 356/2025) | Cao | Ngoài phạm vi kỹ thuật |
| B11 | Header bảo mật chưa đặt | Thấp | Thêm ở proxy hoặc Next config |

---

## H. Phân loại mức sẵn sàng

| Mức | Kết luận | Căn cứ |
|---|---|---|
| **Local MVP** | Đạt | Build, test, chạy local và Docker đều xanh |
| **Controlled demonstration** | **Đạt** | 13/13 hành trình trình duyệt trên stack Docker thật, gồm đăng ký → báo giá → so sánh → xác minh EPC → yêu cầu xóa dữ liệu; dữ liệu có nhãn minh họa |
| **Controlled pilot with real users** | **Chưa đạt** | B1 (không đặt lại mật khẩu), B2 (secret/TLS), B3 (xóa dữ liệu), B4 (chứng từ), B10 (pháp lý) |
| **Public production** | **Chưa đạt** | Cộng thêm B5, B6, B7, B11 và yêu cầu vận hành/giám sát chưa có |

Không có tuyên bố production readiness nào dựa trên việc build thành công.

---

## I. Sai lệch so với `PRE_PILOT_PLAN.md`

| ID | Kế hoạch | Thực tế | Lý do |
|---|---|---|---|
| P1 | W9: thêm `.dockerignore` | Đã có sẵn từ trước | Không cần làm lại |
| P2 | W1–W8 | Đã có trong mã khi bắt đầu Stage 2 | Đã kiểm chứng lại bằng test thật, không tin báo cáo cũ |
| P3 | W10: Playwright journey | Đã thêm mới `frontend/e2e/pilot.spec.ts` + config + script `test:e2e` | Đây là phần còn thiếu thực sự |
| P4 | W7: cảnh báo mái quá nhỏ | Thêm cảnh báo khi diện tích mái < 0,5 kWp và test tương ứng | Phát hiện trong kiểm toán phép tính |
| P5 | Không nêu | Giới hạn 200 bản ghi cho danh sách EPC admin | Đồng nhất với các danh sách admin khác |
| P6 | Không nêu | Nhãn "Chờ xóa dữ liệu" thay vì "Tạm khóa" cho `pending_deletion` | Tránh hiểu sai khi vận hành |
| P7 | W11 | Chạy 71 test trên PostgreSQL 16.16 | Đạt |
| P8 | Không làm phân trang admin | Giữ nguyên, chỉ làm `total`/`limited` trung thực | Dưới 200 bản ghi, phân trang chưa cần |

---

## J. Chuẩn bị phát hành và bản trình diễn công khai

Đợt rà soát này chuẩn bị phát hành mã nguồn và một bản trình diễn công khai. Không thêm tính
năng sản phẩm mới; chỉ thêm các chốt an toàn bắt buộc cho một website công khai.

### J.1 Chế độ trình diễn do máy chủ cưỡng chế

| Kiểm soát | Nơi thực thi | Kiểm chứng |
|---|---|---|
| Từ chối đăng ký công khai | `POST /api/auth/register` trả 403 trước khi ghi bất kỳ bản ghi nào | `tests/test_demo_mode.py::test_registration_is_refused_in_demo_mode` |
| Công bố trạng thái demo | `GET /api/meta` trả `demo_mode`, `registration_enabled`, nội dung cảnh báo | 2 test |
| Che số điện thoại trước khi tới EPC | `demo.mask_phone` trong `GET /api/epc/rfqs/{id}` | Test tích hợp: `0912345678` → `091•••78 (ẩn trong bản demo)` |
| Không có admin dùng mật khẩu chung | `seed._admin_password()` sinh ngẫu nhiên khi `DEMO_MODE=true`, không in ra | Đọc mã + chạy seed |
| Từ chối khóa bí mật mặc định | `check_secret_key()` ném lỗi khi `DEMO_MODE=true` với khóa placeholder | Kiểm tra thủ công: `REFUSED` |
| Cảnh báo hiển thị | Banner toàn trang + ghi chú ở Solar Check, form tạo nhóm, trang đăng ký | Build với `NEXT_PUBLIC_DEMO_MODE=true` |

### J.2 Lỗi giao diện phát hiện trong quá trình phát hành

| ID | Mức | Mô tả | Nguyên nhân | Sửa |
|---|---|---|---|---|
| D14 | P2 | Sau khi gửi yêu cầu xóa dữ liệu, người dùng **không bao giờ đọc được** thông báo "Đã ghi nhận yêu cầu": trang gọi `logout()` ngay sau khi đặt cờ thành công, `RequireAuth` chuyển hướng sang `/login` và thông báo bị unmount | Cạnh tranh giữa `setDeletionDone(true)` và `logout()` | Bỏ `logout()`; tài khoản đã bị khóa ở máy chủ nên mọi request sau đó trả 401. Thêm nút "Về trang chủ" và câu giải thích phiên đã hết hiệu lực |

Lỗi này trước đây xuất hiện không ổn định (1 lần trong đợt Visual QA, "nguyên nhân chưa xác định").
Lần này tái hiện 2/2 lần và đã tìm ra nguyên nhân; sau khi sửa, 13/13 test E2E đạt.

### J.3 Kiểm thử lại sau thay đổi

| Kiểm tra | Kết quả |
|---|---|
| `pytest -q` (backend, gồm 6 test demo mode) | **77 passed**, 1 warning (62s) |
| `npx tsc --noEmit` | exit 0 |
| `npm run build` với `NEXT_PUBLIC_DEMO_MODE=true` | exit 0, 13 route |
| `npx playwright test` | **13 passed** (22.1s) sau khi sửa D14 |
| Docker Compose rebuild + health | backend/frontend healthy, `/` 200, `/api/health` 200 |

### J.4 Kiểm chứng trên GitHub và trên bản build demo thật

| Kiểm tra | Kết quả |
|---|---|
| GitHub Actions `CI` trên `main` (run 46252185095) | **3/3 job success**: Backend tests (PostgreSQL), Frontend typecheck and build, Playwright E2E (docker compose) |
| Lần chạy CI đầu tiên (run 46251447346) | Backend + Frontend success, E2E failure — nguyên nhân là route handler của test 12 còn ngủ sau khi test kết thúc (`Route is already handled!`). Đã sửa trong commit `bff39a3`; lần chạy sau xanh |
| Build `NEXT_PUBLIC_DEMO_MODE=true` chạy thật (container riêng, cổng 3101) | `/` chứa nguyên văn banner; `/register` hiện "Bản trình diễn công khai không mở đăng ký"; `/login` **không** chứa `admin@demo.solartogether.vn`; `/solar-check` hiện ghi chú dữ liệu giả lập |

### J.5 Điểm chặn còn lại cho bản công khai

| ID | Điểm chặn | Trạng thái |
|---|---|---|
| J1 | Chưa có môi trường Render/Neon thật | **Chưa triển khai** — cần tài khoản Render + Neon; xem `RENDER_DEPLOYMENT.md` |
| J2 | Chưa xác minh URL công khai, TLS, đăng nhập, CORS trên môi trường thật | **Chưa kiểm chứng** — không được tuyên bố đạt |
| J3 | Chưa có header bảo mật (CSP, X-Frame-Options, Referrer-Policy) | Giữ nguyên B11; nên đặt ở proxy |
| J4 | Rate limit trong bộ nhớ một tiến trình | Chấp nhận được với 1 instance Free; không dùng cho nhiều instance |
| J5 | Gói Free: cold start 30–60s, 512 MB RAM | Giới hạn của nền tảng, không phải lỗi ứng dụng |
| J6 | Không có đặt lại mật khẩu / xác thực email | Giữ nguyên B1 — chấp nhận được vì bản công khai không mở đăng ký |
| J7 | Rà soát pháp lý | Giữ nguyên B10 — bản trình diễn không được dùng cho khách hàng thật |

### J.6 Phân loại lại mức sẵn sàng

| Mức | Kết luận | Căn cứ |
|---|---|---|
| **Public competition demonstration** | **Sẵn sàng về mã nguồn** | Chốt demo mode được cưỡng chế ở máy chủ và có test; 77 + 13 test xanh; cấu hình triển khai đã viết |
| **Public competition demonstration (đang chạy)** | **Chưa đạt** | Chưa có URL công khai nào được tạo trong đợt này (J1, J2) |
| **Controlled pilot** | **Chưa đạt** | B1, B3, B10 vẫn mở |
| **Public production** | **Chưa đạt** | Thêm B5–B7, B11 và yêu cầu vận hành |
