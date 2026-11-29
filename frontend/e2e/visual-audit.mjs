// Visual / UX audit harness for the running Docker stack.
//
//   cd frontend && node e2e/visual-audit.mjs
//
// It reuses the existing Playwright installation, drives the real app on
// http://localhost:3000, records console/network failures, measures layout and
// basic accessibility signals at five viewports, and saves full-page screenshots
// to e2e/screenshots/visual/. Findings go to e2e/.artifacts/visual-audit.json.
//
// It is read-only: it logs in with the demo accounts, opens dialogs and filters,
// and never submits destructive actions (no deletion, no quotation writes).

import { chromium } from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const PASSWORD = "Demo@123456";
const OUT_DIR = path.resolve("e2e/screenshots/visual");
// Keep the report beside the screenshots: Playwright wipes its own outputDir
// (e2e/.artifacts) at the start of every `playwright test` run.
const ARTIFACT_DIR = path.resolve("e2e/screenshots/visual");
const REPORT = path.join(ARTIFACT_DIR, "visual-audit.json");

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "laptop", width: 1366, height: 768 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 390, height: 844 },
  { name: "small", width: 360, height: 800 },
];

const PUBLIC_ROUTES = [
  ["home", "/"],
  ["solar-check", "/solar-check"],
  ["groups", "/groups"],
  ["login", "/login"],
  ["register", "/register"],
  ["terms", "/terms"],
  ["privacy", "/privacy"],
  ["not-found", "/this-page-does-not-exist"],
];

const ROLE_ROUTES = {
  customer: [
    ["account", "/account"],
    ["group-gathering", "/groups/1"],
  ],
  // customer2 is a member of the demo group that already has two quotations.
  customer2: [
    ["group-quotes", "/groups/3"],
    ["compare", "/groups/3/compare"],
  ],
  epc: [["epc", "/epc"]],
  admin: [["admin", "/admin"]],
};

function slug(route) {
  return route.replace(/^\//, "").replace(/[^a-z0-9]+/gi, "-").replace(/-$/, "") || "home";
}

const METRICS = () => {
  const vw = window.innerWidth;
  const doc = document.documentElement;
  const scrollWidth = Math.max(doc.scrollWidth, document.body.scrollWidth);
  const pageOverflow = Math.max(0, scrollWidth - vw);

  const clippedByScroller = (el) => {
    let parent = el.parentElement;
    while (parent && parent !== document.body) {
      const style = getComputedStyle(parent);
      if (/(auto|scroll|hidden)/.test(style.overflowX)) return true;
      parent = parent.parentElement;
    }
    return false;
  };

  const culprits = [];
  if (pageOverflow > 1) {
    for (const el of document.querySelectorAll("body *")) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.right > vw + 1 && !clippedByScroller(el)) {
        culprits.push({
          tag: el.tagName.toLowerCase(),
          cls: typeof el.className === "string" ? el.className.slice(0, 140) : "",
          right: Math.round(rect.right),
          width: Math.round(rect.width),
          text: (el.textContent ?? "").trim().slice(0, 60),
        });
        if (culprits.length >= 8) break;
      }
    }
  }

  const tinyTargets = [];
  for (const el of document.querySelectorAll("a, button, [role='button'], input, select, textarea")) {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 2 || rect.height <= 2) continue;
    const inText = el.tagName === "A" && el.closest("p, li, span") && !el.closest("nav, footer");
    if (inText) continue;
    if (rect.height < 24 || rect.width < 24) {
      tinyTargets.push({
        tag: el.tagName.toLowerCase(),
        text: (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40),
        w: Math.round(rect.width),
        h: Math.round(rect.height),
      });
    }
  }

  const smallText = [];
  const seenSmall = new Set();
  for (const el of document.querySelectorAll("body *")) {
    if (el.children.length > 0) continue;
    const text = (el.textContent ?? "").trim();
    if (!text) continue;
    const style = getComputedStyle(el);
    const size = parseFloat(style.fontSize);
    if (size > 0 && size < 11 && !seenSmall.has(text.slice(0, 30))) {
      seenSmall.add(text.slice(0, 30));
      smallText.push({ size, text: text.slice(0, 50), tag: el.tagName.toLowerCase() });
    }
  }

  const clippedText = [];
  for (const el of document.querySelectorAll("h1, h2, h3, p, span, td, th, a, button, label")) {
    const style = getComputedStyle(el);
    if (!/hidden|clip/.test(style.overflow)) continue;
    // Skip visually-hidden helpers (the skip link) rather than reporting them as clipped text.
    if (el.clientWidth <= 4 || el.clientHeight <= 4) continue;
    if (el.scrollWidth > el.clientWidth + 2 && (el.textContent ?? "").trim()) {
      clippedText.push({
        tag: el.tagName.toLowerCase(),
        text: (el.textContent ?? "").trim().slice(0, 60),
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      });
    }
    if (clippedText.length >= 8) break;
  }

  const unlabeledFields = [];
  for (const el of document.querySelectorAll("input, select, textarea")) {
    if (el.type === "hidden") continue;
    const labelled =
      (el.labels && el.labels.length > 0) ||
      el.getAttribute("aria-label") ||
      el.getAttribute("aria-labelledby") ||
      el.getAttribute("title");
    if (!labelled) {
      unlabeledFields.push({
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute("type") ?? "",
        id: el.id,
        name: el.getAttribute("name") ?? "",
      });
    }
  }

  const namelessButtons = [];
  for (const el of document.querySelectorAll("button, [role='button']")) {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const name =
      (el.getAttribute("aria-label") ?? "").trim() ||
      (el.textContent ?? "").trim() ||
      (el.getAttribute("title") ?? "").trim();
    if (!name) namelessButtons.push({ cls: typeof el.className === "string" ? el.className.slice(0, 80) : "" });
  }

  const idCounts = new Map();
  for (const el of document.querySelectorAll("[id]")) {
    idCounts.set(el.id, (idCounts.get(el.id) ?? 0) + 1);
  }

  return {
    title: document.title,
    h1: Array.from(document.querySelectorAll("h1")).map((el) => (el.textContent ?? "").trim()),
    pageOverflow,
    scrollWidth,
    viewportWidth: vw,
    documentHeight: doc.scrollHeight,
    culprits,
    tinyTargets: tinyTargets.slice(0, 10),
    smallText,
    clippedText,
    unlabeledFields,
    namelessButtons,
    duplicateIds: [...idCounts.entries()].filter(([, count]) => count > 1).map(([id]) => id),
    imagesWithoutAlt: Array.from(document.querySelectorAll("img")).filter((img) => !img.alt).length,
    bodyTextLength: (document.body.innerText ?? "").trim().length,
  };
};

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

async function auditRoute(page, vp, label, route, results) {
  const errors = [];
  const onConsole = (msg) => {
    if (msg.type() === "error") errors.push({ kind: "console", text: msg.text().slice(0, 500) });
  };
  const onPageError = (err) => errors.push({ kind: "pageerror", text: err.message.slice(0, 500) });
  const onResponse = (res) => {
    if (res.status() >= 400) errors.push({ kind: "http", status: res.status(), url: res.url() });
  };
  const onRequestFailed = (req) =>
    errors.push({ kind: "requestfailed", url: req.url(), error: req.failure()?.errorText ?? "" });

  page.on("console", onConsole);
  page.on("pageerror", onPageError);
  page.on("response", onResponse);
  page.on("requestfailed", onRequestFailed);

  let status = null;
  let navigationError = null;
  try {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const response = await page.goto(`${BASE}${route}`, { waitUntil: "networkidle", timeout: 30_000 });
    status = response?.status() ?? null;
    await page.waitForTimeout(500);
    const metrics = await page.evaluate(METRICS);
    const file = path.join(OUT_DIR, `${label}-${slug(route)}-${vp.name}.png`);
    await page.screenshot({ path: file, fullPage: true });
    results.push({ label, route, viewport: vp.name, status, metrics, errors, screenshot: path.relative(process.cwd(), file) });
  } catch (caught) {
    navigationError = String(caught instanceof Error ? caught.message : caught).slice(0, 500);
    results.push({ label, route, viewport: vp.name, status, error: navigationError, errors });
  } finally {
    page.off("console", onConsole);
    page.off("pageerror", onPageError);
    page.off("response", onResponse);
    page.off("requestfailed", onRequestFailed);
  }
}

async function runInteractions(browser, interactions) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const step = async (name, fn) => {
    const started = Date.now();
    try {
      const detail = await fn();
      interactions.push({ name, ok: true, detail, ms: Date.now() - started });
    } catch (caught) {
      interactions.push({ name, ok: false, error: String(caught.message ?? caught).slice(0, 600) });
    }
  };

  await step("header nav reaches groups and solar-check", async () => {
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.getByRole("navigation", { name: "Điều hướng chính" }).getByRole("link", { name: "Nhóm mua chung" }).click();
    await page.waitForURL("**/groups");
    const groupsUrl = page.url();
    await page.getByRole("navigation", { name: "Điều hướng chính" }).getByRole("link", { name: "Solar Check" }).click();
    await page.waitForURL("**/solar-check");
    return { groupsUrl, solarUrl: page.url() };
  });

  await step("mobile menu opens, navigates and closes", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Mở menu" }).click();
    const mobileNav = page.getByRole("navigation", { name: "Điều hướng di động" });
    await mobileNav.waitFor();
    const links = await mobileNav.getByRole("link").allTextContents();
    await mobileNav.getByRole("link", { name: "Nhóm mua chung" }).click();
    await page.waitForURL("**/groups");
    const menuGone = await page.getByRole("navigation", { name: "Điều hướng di động" }).count();
    await page.setViewportSize({ width: 1440, height: 900 });
    return { links, menuGone };
  });

  await step("solar-check: blank province shows inline error", async () => {
    await page.goto(`${BASE}/solar-check`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Xem ước tính" }).click();
    const alert = page.getByRole("alert").or(page.locator("text=Vui lòng nhập tỉnh/thành phố để xác định khu vực.")).first();
    await alert.waitFor({ timeout: 5000 });
    return { text: (await alert.textContent())?.trim() };
  });

  await step("solar-check: empty inputs produce insufficient-data state", async () => {
    await page.fill("#province", "Hà Nội");
    await page.getByRole("button", { name: "Xem ước tính" }).click();
    await page.getByText("Chưa đủ dữ liệu").first().waitFor({ timeout: 15_000 });
    return { visible: true };
  });

  await step("solar-check: valid inputs render results, assumptions and limitations", async () => {
    await page.fill("#monthly_bill", "3000000");
    await page.fill("#monthly_consumption_kwh", "900");
    await page.selectOption("#daytime_ratio", "0.5");
    await page.fill("#roof_area_m2", "40");
    await page.getByRole("button", { name: "Xem ước tính" }).click();
    await page.getByText("Kết quả ước tính").first().waitFor({ timeout: 15_000 });
    await page.screenshot({ path: path.join(OUT_DIR, "interaction-solar-check-result-desktop.png"), fullPage: true });
    const capacity = await page.locator("text=kWp").first().textContent();
    const assumptions = await page.getByText("Giả định sử dụng").count();
    const limitations = await page.getByText("Giới hạn của kết quả").count();
    const steps = await page.getByText("Công thức đã dùng").count();
    return { capacity, assumptions, limitations, steps };
  });

  await step("groups: filter by province, then reset", async () => {
    await page.goto(`${BASE}/groups`, { waitUntil: "networkidle" });
    await page.fill("#filter-province", "Hà Nội");
    await page.waitForTimeout(800);
    const filteredText = await page.locator("body").innerText();
    await page.getByRole("button", { name: "Xóa bộ lọc" }).click();
    await page.waitForTimeout(800);
    const resetValue = await page.inputValue("#filter-province");
    return { filteredHasHanoi: filteredText.includes("Hà Nội"), resetValue };
  });

  await step("groups: create dialog opens, fits viewport, closes on Escape", async () => {
    await login(page, "customer1@demo.solartogether.vn");
    await page.goto(`${BASE}/groups`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Tạo nhóm mới" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    await page.screenshot({ path: path.join(OUT_DIR, "interaction-group-create-modal-desktop.png"), fullPage: false });
    const box = await dialog.boundingBox();
    const focusInDialog = await page.evaluate(
      () => !!document.activeElement?.closest("[role='dialog']"),
    );
    await page.keyboard.press("Shift+Tab");
    const shiftedStaysInside = await page.evaluate(
      () => !!document.activeElement?.closest("[role='dialog']"),
    );
    await page.keyboard.press("Escape");
    const closed = (await page.getByRole("dialog").count()) === 0;
    return { box, closed, focusInDialog, shiftedStaysInside, viewport: page.viewportSize() };
  });

  await step("group detail: membership panel, no duplicate status actions", async () => {
    await page.goto(`${BASE}/groups/1`, { waitUntil: "networkidle" });
    const text = await page.locator("body").innerText();
    const buttons = await page.getByRole("button").allTextContents();
    return {
      hasMembershipPanel: text.includes("Lựa chọn của bạn trong nhóm"),
      buttons,
    };
  });

  await step("compare: sort buttons work and table scrolls inside its container", async () => {
    // customer1 is not a member of demo group 3; customer2 is.
    await login(page, "customer2@demo.solartogether.vn");
    await page.goto(`${BASE}/groups/3/compare`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Theo tổng giá/ }).click();
    const pressed = await page.getByRole("button", { name: /Theo tổng giá/ }).getAttribute("aria-pressed");
    const layout = await page.evaluate(() => {
      const table = document.querySelector("table");
      const scroller = table?.parentElement;
      return {
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
        tableWidth: table?.scrollWidth ?? 0,
        scrollerWidth: scroller?.clientWidth ?? 0,
        scrollerOverflowX: scroller ? getComputedStyle(scroller).overflowX : "",
      };
    });
    const text = await page.locator("body").innerText();
    return { pressed, layout, disclaimsBestPrice: text.includes("Giá thấp nhất không đồng nghĩa") };
  });

  await step("mobile: compare table is reachable without page overflow", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/groups/3/compare`, { waitUntil: "networkidle" });
    const layout = await page.evaluate(() => {
      const table = document.querySelector("table");
      const scroller = table?.parentElement;
      if (scroller) scroller.scrollLeft = 400;
      return {
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
        tableWidth: table?.scrollWidth ?? 0,
        scrollerWidth: scroller?.clientWidth ?? 0,
        scrollLeft: scroller?.scrollLeft ?? 0,
      };
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    return layout;
  });

  await step("group lifecycle: close asks for confirmation; cancel can be dismissed", async () => {
    await page.goto(`${BASE}/groups/3`, { waitUntil: "networkidle" });
    const closeButton = page.getByRole("button", { name: /Chuyển sang: Đã kết thúc/ });
    await closeButton.waitFor({ timeout: 10_000 });
    await closeButton.click();
    const closeDialog = page.getByRole("dialog");
    await closeDialog.waitFor();
    const closeTitle = (await closeDialog.locator("h2").textContent())?.trim();
    await closeDialog.getByRole("button", { name: "Quay lại" }).click();
    const dismissed = (await page.getByRole("dialog").count()) === 0;

    await page.getByRole("button", { name: "Hủy nhóm" }).click();
    const cancelDialog = page.getByRole("dialog");
    await cancelDialog.waitFor();
    const cancelTitle = (await cancelDialog.locator("h2").textContent())?.trim();
    await cancelDialog.getByRole("button", { name: "Quay lại" }).click();
    const stillComparing = (await page.locator("body").innerText()).includes("Đang so sánh báo giá");
    return { closeTitle, dismissed, cancelTitle, stillComparing };
  });

  await step("keyboard: skip link is the first tab stop and jumps to main", async () => {
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => ({
      text: document.activeElement?.textContent?.trim(),
      href: document.activeElement?.getAttribute("href"),
    }));
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
    const hash = await page.evaluate(() => location.hash);
    return { focused, hash };
  });

  await step("EPC opens an RFQ and sees the quotation form fields", async () => {
    await login(page, "epc1@demo.solartogether.vn");
    await page.goto(`${BASE}/epc`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Sửa báo giá" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    await dialog.locator("#quote-total").waitFor();
    const fields = await dialog.locator("input, textarea").count();
    const requiredFields = await dialog.locator("input[required], textarea[required]").count();
    const title = (await dialog.locator("h2").textContent())?.trim();
    await page.keyboard.press("Escape");
    return { title, fields, requiredFields, closed: (await page.getByRole("dialog").count()) === 0 };
  });

  await step("admin: EPC verification tab shows status, reviewer and note field", async () => {
    await login(page, "admin@demo.solartogether.vn");
    await page.goto(`${BASE}/admin`, { waitUntil: "networkidle" });
    await page.getByRole("tab", { name: /Xác minh EPC/ }).click();
    const text = await page.locator("body").innerText();
    const noteFields = await page.locator("textarea[id^='note-']").count();
    return {
      hasVerified: text.includes("Đã xác minh"),
      hasReviewer: text.includes("Người duyệt:"),
      noteFields,
    };
  });

  await step("customer cannot open admin", async () => {
    // The previous steps left an EPC/admin session; use the customer account here.
    await login(page, "customer1@demo.solartogether.vn");
    await page.goto(`${BASE}/admin`, { waitUntil: "networkidle" });
    const text = await page.locator("body").innerText();
    return { blocked: text.includes("không có quyền truy cập"), url: page.url() };
  });

  await step("account tabs expose profile, estimates, groups, complaints", async () => {
    await page.goto(`${BASE}/account`, { waitUntil: "networkidle" });
    const tabs = await page.getByRole("tab").allTextContents();
    const firstTab = page.getByRole("tab").first();
    await firstTab.click();
    return { tabs };
  });

  await context.close();
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.mkdir(ARTIFACT_DIR, { recursive: true });

  const browser = await chromium.launch({ channel: "chromium" });
  const results = [];
  const interactions = [];
  const roleErrors = [];

  const publicContext = await browser.newContext();
  const publicPage = await publicContext.newPage();
  for (const [label, route] of PUBLIC_ROUTES) {
    for (const vp of VIEWPORTS) {
      await auditRoute(publicPage, vp, label, route, results);
    }
  }
  await publicContext.close();

  const accounts = [
    ["customer", "customer1@demo.solartogether.vn"],
    ["customer2", "customer2@demo.solartogether.vn"],
    ["epc", "epc1@demo.solartogether.vn"],
    ["admin", "admin@demo.solartogether.vn"],
  ];

  for (const [role, email] of accounts) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    try {
      await login(page, email);
    } catch (caught) {
      roleErrors.push({ role, error: String(caught.message ?? caught).slice(0, 400) });
      await context.close();
      continue;
    }
    for (const [label, route] of ROLE_ROUTES[role] ?? []) {
      for (const vp of VIEWPORTS) {
        await auditRoute(page, vp, label, route, results);
      }
    }
    await context.close();
  }

  await runInteractions(browser, interactions);
  const browserVersion = browser.version();
  await browser.close();

  const report = {
    generatedAt: new Date().toISOString(),
    base: BASE,
    browser: `Chromium ${browserVersion}`,
    viewports: VIEWPORTS,
    routes: { public: PUBLIC_ROUTES, roles: ROLE_ROUTES },
    roleErrors,
    interactions,
    results,
  };
  await fs.writeFile(REPORT, JSON.stringify(report, null, 2));

  const failing = results.filter(
    (r) => r.metrics?.pageOverflow > 1 || r.errors.length > 0 || r.error,
  );
  console.log(`Routes audited: ${results.length}`);
  console.log(`Screenshots: ${OUT_DIR}`);
  console.log(`Report: ${path.relative(process.cwd(), REPORT)}`);
  console.log(`Interactions: ${interactions.filter((i) => i.ok).length}/${interactions.length} passed`);
  for (const item of interactions.filter((i) => !i.ok)) {
    console.log(`  FAIL interaction: ${item.name} :: ${item.error}`);
  }
  console.log(`Pages with overflow / console / network issues: ${failing.length}`);
  for (const item of failing) {
    const flags = [];
    if (item.error) flags.push(`error=${item.error}`);
    if (item.metrics?.pageOverflow > 1) flags.push(`overflow=${item.metrics.pageOverflow}px`);
    if (item.errors.length) flags.push(`errors=${item.errors.length}`);
    console.log(`  ${item.viewport.padEnd(7)} ${item.route.padEnd(34)} ${flags.join(" ")}`);
  }
}

await main();
