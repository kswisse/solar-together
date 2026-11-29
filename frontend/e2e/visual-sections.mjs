// Captures readable mobile viewport sections for visual inspection. Full-page
// screenshots at 390px wide are several thousand pixels tall; these sections keep
// text legible. Read-only, same demo accounts as visual-audit.mjs.

import { chromium } from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const PASSWORD = "Demo@123456";
const OUT = path.resolve("e2e/screenshots/visual/mobile");

async function login(page, email) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await Promise.all([
    page.waitForURL((url) => !url.pathname.endsWith("/login"), { timeout: 20_000 }),
    page.click("button[type='submit']"),
  ]);
  await page.waitForLoadState("networkidle");
}

async function shot(page, name) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log("captured", name, page.url());
}

async function sections(page, route, prefix, anchors) {
  await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  await shot(page, `${prefix}-0-top`);
  let index = 1;
  for (const anchor of anchors) {
    const target = page.getByText(anchor, { exact: false }).filter({ visible: true }).first();
    if ((await target.count()) === 0) {
      console.log("missing anchor", anchor, "on", route);
      continue;
    }
    try {
      await target.scrollIntoViewIfNeeded({ timeout: 8000 });
    } catch (caught) {
      console.log("could not scroll to", anchor, "on", route, String(caught.message).slice(0, 120));
      continue;
    }
    await shot(page, `${prefix}-${index}-${anchor.replace(/[^a-z0-9]+/gi, "-").slice(0, 28).toLowerCase()}`);
    index += 1;
  }
}

async function main() {
  await fs.mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: "chromium" });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await context.newPage();

  await sections(page, "/", "home", ["Năm bước", "Ba công cụ", "Chiến dịch cộng đồng", "Niềm tin & minh bạch"]);
  await sections(page, "/groups", "groups", ["Nhóm kiểm thử", "Trang sau"]);
  await sections(page, "/solar-check", "solar-check", ["Thông tin nhu cầu", "Xem ước tính"]);
  await sections(page, "/login", "login", ["Tài khoản demo"]);
  await sections(page, "/register", "register", ["Tạo tài khoản"]);
  await sections(page, "/terms", "terms", ["Điều khoản"]);
  await sections(page, "/privacy", "privacy", ["Chính sách"]);
  await sections(page, "/this-page-does-not-exist", "not-found", []);

  await login(page, "customer1@demo.solartogether.vn");
  await sections(page, "/account", "account", ["Nhóm của tôi"]);
  await sections(page, "/groups/1", "group-detail", ["Lựa chọn của bạn trong nhóm", "Bước tiếp theo cho người tạo nhóm"]);

  await login(page, "customer2@demo.solartogether.vn");
  await sections(page, "/groups/3", "group-quotes", ["Yêu cầu báo giá của nhóm"]);
  await sections(page, "/groups/3/compare", "compare", ["Sắp xếp", "Báo giá còn thiếu thông tin"]);

  await login(page, "epc1@demo.solartogether.vn");
  await sections(page, "/epc", "epc", ["Yêu cầu báo giá đang mở", "Báo giá của tôi"]);

  await login(page, "admin@demo.solartogether.vn");
  await sections(page, "/admin", "admin", ["Nhóm theo trạng thái"]);
  await page.getByRole("tab", { name: /Xác minh EPC/ }).click();
  await page.waitForTimeout(400);
  await shot(page, "admin-1-epcs");

  await browser.close();
}

await main();
