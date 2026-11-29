import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import path from "node:path";

/**
 * Stage 2 pilot journey against the real running stack (PostgreSQL + FastAPI +
 * Next.js). Every assertion is a real interaction with the UI; no data is inserted
 * directly into the database, so each step proves the wiring end to end.
 *
 * One session per account is kept for the whole run: the login endpoint is rate
 * limited to 5 attempts/minute/email, which repeated re-logins would trip.
 *
 * Run with the docker compose stack up:
 *   npx playwright test
 */

test.describe.configure({ mode: "serial" });

const PASSWORD = "PilotPass123!";
const stamp = Date.now().toString(36);
const CUSTOMER_EMAIL = `pilot.a.${stamp}@pilotmail.example.com`;
const JOINER_EMAIL = `pilot.b.${stamp}@pilotmail.example.com`;
const GROUP_NAME = `Nhóm kiểm thử ${stamp}`;
const EPC_EMAIL = "epc1@demo.solartogether.vn";
const ADMIN_EMAIL = "admin@demo.solartogether.vn";
const DEMO_PASSWORD = "Demo@123456";

let groupPath = "";
let aContext: BrowserContext;
let aPage: Page;
let bContext: BrowserContext;
let bPage: Page;
let epcContext: BrowserContext;
let epcPage: Page;
let adminContext: BrowserContext;
let adminPage: Page;

const shotDir = path.join("e2e", "screenshots");

async function shot(page: Page, name: string) {
  await page.screenshot({ path: path.join(shotDir, `${name}.png`), fullPage: true });
}

async function registerCustomer(page: Page, email: string, fullName: string) {
  await page.goto("/register");
  await page.fill("#full_name", fullName);
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await page.check('input[type="checkbox"]');
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/account/);
}

async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click('button[type="submit"]');
  await expect(page).not.toHaveURL(/\/login/);
}

test.beforeAll(async ({ browser }) => {
  aContext = await browser.newContext();
  aPage = await aContext.newPage();
  bContext = await browser.newContext();
  bPage = await bContext.newPage();
  epcContext = await browser.newContext();
  epcPage = await epcContext.newPage();
  adminContext = await browser.newContext();
  adminPage = await adminContext.newPage();
});

test.afterAll(async () => {
  await aContext.close();
  await bContext.close();
  await epcContext.close();
  await adminContext.close();
});

test("1. registration validation, empty states, then account creation", async () => {
  await aPage.goto("/register");
  await aPage.fill("#full_name", "Khách Pilot A");
  await aPage.fill("#email", CUSTOMER_EMAIL);
  await aPage.fill("#password", PASSWORD);

  // Consent is required and enforced client- and server-side.
  await aPage.click('button[type="submit"]');
  await expect(
    aPage.getByText("Bạn cần đồng ý với chính sách quyền riêng tư để tạo tài khoản."),
  ).toBeVisible();
  await shot(aPage, "01-register-consent-validation");

  await aPage.check('input[type="checkbox"]');
  await aPage.click('button[type="submit"]');
  await expect(aPage).toHaveURL(/\/account/);

  // Empty states for a brand-new account.
  await expect(aPage.getByText("Bạn chưa tham gia nhóm nào")).toBeVisible();
  await shot(aPage, "02-account-empty-groups");

  await aPage.getByRole("tab", { name: /Bản ước tính/ }).first().click();
  await expect(aPage.getByText("Chưa có bản ước tính nào")).toBeVisible();
  await shot(aPage, "03-account-empty-assessments");
});

test("2. logout, wrong-password error, then successful login", async () => {
  await aPage.getByRole("button", { name: "Đăng xuất" }).first().click();
  await aPage.goto("/login");

  await aPage.fill("#email", CUSTOMER_EMAIL);
  await aPage.fill("#password", "WrongPassword123");
  await aPage.click('button[type="submit"]');
  await expect(aPage.getByText("Email hoặc mật khẩu không đúng.")).toBeVisible();
  await shot(aPage, "04-login-error");

  await aPage.fill("#password", PASSWORD);
  await aPage.click('button[type="submit"]');
  await expect(aPage).toHaveURL(/\/account/);
});

test("3. solar assessment: estimate, disclosure, and persistence", async () => {
  await aPage.goto("/solar-check");
  await aPage.selectOption("#customer_type", "household");
  await aPage.fill("#province", "Hà Nội");

  // Zero bill and zero consumption must not produce a number at all.
  await aPage.fill("#monthly_bill", "0");
  await aPage.fill("#monthly_consumption_kwh", "0");
  await aPage.click('button[type="submit"]');
  await expect(aPage.getByText(/Chưa đủ dữ liệu để ước tính/)).toBeVisible();

  await aPage.fill("#monthly_bill", "3000000");
  await aPage.fill("#monthly_consumption_kwh", "900");
  await aPage.selectOption("#daytime_ratio", "0.35");
  await aPage.fill("#roof_area_m2", "40");
  await aPage.click('button[type="submit"]');

  await expect(aPage.getByText("Giả định sử dụng")).toBeVisible();
  await expect(aPage.getByText(/Dữ liệu minh họa/).first()).toBeVisible();
  await shot(aPage, "05-solar-check-result");

  const saved = aPage.waitForResponse(
    (response) =>
      response.url().includes("/api/assessments") &&
      response.request().method() === "POST",
  );
  await aPage.getByRole("button", { name: "Lưu bản ước tính" }).click();
  expect((await saved).status()).toBe(201);

  await aPage.goto("/account");
  await aPage.getByRole("tab", { name: /Bản ước tính/ }).first().click();
  await expect(aPage.getByText("Chưa có bản ước tính nào")).toHaveCount(0);
});

test("4. create a purchasing group", async () => {
  await aPage.goto("/groups");
  await aPage.getByRole("button", { name: "Tạo nhóm mới" }).click();

  const dialog = aPage.getByRole("dialog");
  await dialog.locator("#group-name").fill(GROUP_NAME);
  await dialog.locator("#group-province").fill("Hà Nội");
  await dialog.locator("#group-district").fill("Cầu Giấy");
  await dialog.locator("#group-description").fill(
    "Nhóm hộ gia đình trong cùng khu phố kiểm thử quy trình mua chung điện mặt trời mái nhà.",
  );
  await dialog.locator("#group-target").fill("6");
  await dialog.locator('button[type="submit"]').click();

  await expect(aPage).toHaveURL(/\/groups\/\d+/);
  groupPath = new URL(aPage.url()).pathname;
  await expect(aPage.getByRole("heading", { level: 1 })).toContainText("Nhóm");
  await expect(aPage.getByText(/1\/6/)).toBeVisible();
  await shot(aPage, "06-group-detail-desktop");
});

test("5. a second account joins and membership is visible", async () => {
  await registerCustomer(bPage, JOINER_EMAIL, "Khách Pilot B");

  await bPage.goto(groupPath);
  await bPage.getByRole("button", { name: "Quan tâm nhóm này" }).click();
  await expect(bPage.getByRole("button", { name: "Rời nhóm" })).toBeVisible();
  await expect(bPage.getByText(/2\/6/)).toBeVisible();
  await shot(bPage, "07-group-membership-joined");

  // The joiner is not the creator, so no management controls exist for them.
  await expect(bPage.getByRole("button", { name: /Chuyển sang:/ })).toHaveCount(0);
  await expect(bPage.getByRole("button", { name: "Hủy nhóm" })).toHaveCount(0);
});

test("6. creator advances the group and creates an RFQ", async () => {
  await aPage.goto(groupPath);

  await aPage.getByRole("button", { name: /Chuyển sang:/ }).click();
  await expect(aPage.getByText("Đang chuẩn hóa yêu cầu").first()).toBeVisible();

  await aPage.getByRole("button", { name: "Tạo yêu cầu báo giá" }).click();
  const dialog = aPage.getByRole("dialog");
  await dialog.locator("#rfq-requirements").fill(
    "Cần báo giá hệ điện mặt trời áp mái 5–7 kWp cho hộ gia đình, gồm khảo sát, thi công, " +
      "đấu nối, nghiệm thu và điều kiện bảo hành rõ ràng.",
  );
  await dialog.locator("#rfq-documents").fill("Bảng khối lượng\nDatasheet thiết bị");

  const deadline = new Date(Date.now() + 10 * 24 * 3600 * 1000);
  const localDeadline = `${deadline.getFullYear()}-${String(deadline.getMonth() + 1).padStart(2, "0")}-${String(deadline.getDate()).padStart(2, "0")}T10:00`;
  await dialog.locator("#rfq-deadline").fill(localDeadline);
  await dialog.locator('button[type="submit"]').click();

  await expect(aPage.getByText("Đang nhận báo giá").first()).toBeVisible();
  await expect(aPage.getByRole("link", { name: /So sánh báo giá/ })).toBeVisible();
});

test("7. EPC submits a quotation through the dashboard", async () => {
  await login(epcPage, EPC_EMAIL, DEMO_PASSWORD);
  await expect(epcPage).toHaveURL(/\/epc/);
  await shot(epcPage, "08-epc-dashboard");

  const card = epcPage.locator("div.p-5", { hasText: GROUP_NAME }).first();
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: /Gửi báo giá|Sửa báo giá/ }).first().click();

  const dialog = epcPage.getByRole("dialog");
  await dialog.locator("#quote-total").fill("92000000");
  await dialog.locator("#quote-capacity").fill("6");
  await dialog.locator("#quote-panel-brand").fill("Thương hiệu kiểm thử A");
  await dialog.locator("#quote-panel-model").fill("Model-A 550W");
  await dialog.locator("#quote-inverter-brand").fill("Thương hiệu kiểm thử B");
  await dialog.locator("#quote-inverter-model").fill("Model-B 5kW");
  await dialog.locator("#quote-specs").fill("Tấm pin mono 550W, inverter hybrid 5kW.");
  await dialog
    .locator("#quote-scope")
    .fill("Khảo sát, thiết kế, thi công, đấu nối và nghiệm thu tại công trình.");
  await dialog.locator("#quote-eq-warranty").fill("144");
  await dialog.locator("#quote-inst-warranty").fill("24");
  await dialog.locator("#quote-maintenance").fill("Bảo trì định kỳ 12 tháng/lần.");
  await dialog.locator("#quote-schedule").fill("14");
  const validity = new Date(Date.now() + 20 * 24 * 3600 * 1000);
  const validityValue = `${validity.getFullYear()}-${String(validity.getMonth() + 1).padStart(2, "0")}-${String(validity.getDate()).padStart(2, "0")}`;
  await dialog.locator("#quote-validity").fill(validityValue);
  await dialog.locator("#quote-exclusions").fill("Không gồm gia cố mái.");
  await dialog.locator("#quote-documents").fill("Bảng khối lượng minh họa");

  await dialog.locator('button[type="submit"]').click();
  await expect(epcPage.getByText("Đã gửi báo giá tới nhóm.")).toBeVisible();

  // The quote is now owned by this EPC and visible in "Báo giá của tôi".
  await epcPage.getByRole("tab", { name: /Báo giá của tôi/ }).click();
  await expect(epcPage.getByText(GROUP_NAME).first()).toBeVisible();
});

test("8. customer compares quotations side by side", async () => {
  await aPage.goto(`${groupPath}/compare`);

  await expect(aPage.getByRole("heading", { name: "So sánh báo giá" })).toBeVisible();
  await expect(aPage.getByText("Minh Họa Một").first()).toBeVisible();
  await expect(aPage.getByText(/Tổng giá trị báo giá/).first()).toBeVisible();
  // No ranking; the page states explicitly that the lowest price is not "best".
  await expect(
    aPage.getByText(/Giá thấp nhất không đồng nghĩa với phương án tốt nhất/),
  ).toBeVisible();
  // The only mentions of ranking/recommendation are disclaimers saying there is none.
  await expect(
    aPage.getByText(/Nền tảng không chấm điểm, không xếp hạng và không đề xuất nhà cung cấp/),
  ).toBeVisible();
  await shot(aPage, "09-compare-desktop");
});

test("9. permission failure: customer cannot open the admin dashboard", async () => {
  await aPage.goto("/admin");
  await expect(aPage.getByText("Bạn không có quyền truy cập trang này")).toBeVisible();
  await shot(aPage, "10-permission-denied");
});

test("10. account deletion request locks the account and is visible to admin", async ({ browser }) => {
  await bPage.goto("/account");
  await bPage.getByRole("tab", { name: /Dữ liệu cá nhân/ }).click();
  await bPage.fill("#deletion-confirm", "XOA");
  await bPage.getByRole("button", { name: /Gửi yêu cầu xóa dữ liệu/ }).click();
  await expect(bPage.getByText("Đã ghi nhận yêu cầu")).toBeVisible();
  await shot(bPage, "17-deletion-request");

  // The account is locked immediately and can no longer sign in.
  const blockedContext = await browser.newContext();
  const blockedPage = await blockedContext.newPage();
  await blockedPage.goto("/login");
  await blockedPage.fill("#email", JOINER_EMAIL);
  await blockedPage.fill("#password", PASSWORD);
  await blockedPage.click('button[type="submit"]');
  await expect(
    blockedPage.getByText(/Tài khoản đang bị tạm ngưng hoặc đang chờ xử lý yêu cầu xóa dữ liệu/),
  ).toBeVisible();
  await blockedContext.close();

  // Admin sees the exact deletion state, not a generic "locked" label.
  await login(adminPage, ADMIN_EMAIL, DEMO_PASSWORD);
  await adminPage.goto("/admin");
  await adminPage.getByRole("tab", { name: /Người dùng/ }).click();
  const row = adminPage.locator("tr", { hasText: JOINER_EMAIL });
  await expect(row.getByText("Chờ xóa dữ liệu")).toBeVisible();
  await shot(adminPage, "18-admin-pending-deletion");
});

test("11. admin reviews EPC verification with a recorded reason", async () => {
  await adminPage.goto("/admin");
  await expect(adminPage).toHaveURL(/\/admin/);

  await adminPage.getByRole("tab", { name: /Xác minh EPC/ }).click();
  const card = adminPage.locator("div.p-5", { hasText: "Minh Họa Hai" }).first();
  await expect(card).toBeVisible();

  const note = `Đã đối chiếu giấy phép kinh doanh bản minh họa (${stamp}).`;
  await card.locator("textarea").fill(note);
  // Re-runnable: a profile verified by an earlier run shows "Xác nhận lại".
  await card.getByRole("button", { name: /Xác minh|Xác nhận lại/ }).click();

  await expect(adminPage.getByText("Đã xác minh hồ sơ nhà cung cấp.")).toBeVisible();
  await expect(card.getByText("Người duyệt:")).toBeVisible();
  await shot(adminPage, "11-admin-epc-verification");

  await adminPage.getByRole("tab", { name: /Nhật ký kiểm toán/ }).click();
  await expect(adminPage.getByText("epc_verification.reviewed").first()).toBeVisible();
});

test("12. admin loading state is shown while data is in flight", async () => {
  await adminPage.goto("/groups");
  await adminPage.route("**/api/admin/overview", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    // The page may move on while the request is held, which disposes the route; forwarding
    // a disposed route only produces "Route is already handled!" noise.
    await route.continue().catch(() => undefined);
  });
  await adminPage.goto("/admin");
  await expect(adminPage.getByText("Đang tải dữ liệu quản trị…")).toBeVisible();
  await shot(adminPage, "12-admin-loading");
  // Wait for the held request before removing the route: a handler that is still sleeping
  // after this test ends throws in the middle of the next test.
  await adminPage
    .waitForResponse((response) => response.url().includes("/api/admin/overview"), {
      timeout: 15_000,
    })
    .catch(() => undefined);
  await adminPage.unroute("**/api/admin/overview");
});

test("13. tablet and mobile layouts", async () => {
  await aPage.setViewportSize({ width: 768, height: 1024 });
  await aPage.goto(groupPath);
  await shot(aPage, "13-group-detail-tablet");

  await aPage.setViewportSize({ width: 390, height: 844 });
  await aPage.goto(groupPath);
  await shot(aPage, "14-group-detail-mobile");

  await aPage.goto(`${groupPath}/compare`);
  await shot(aPage, "15-compare-mobile");

  // The wide comparison table must scroll inside its container instead of
  // pushing the page sideways.
  const overflow = await aPage.evaluate(() => {
    const doc = document.documentElement;
    return { scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth };
  });
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

  await aPage.setViewportSize({ width: 1280, height: 800 });
  await aPage.goto("/solar-check");
  await shot(aPage, "16-solar-check-desktop");
});
