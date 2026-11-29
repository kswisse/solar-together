import { defineConfig, devices } from "@playwright/test";

// Drives the running stack (docker compose up) through the browser. Override the
// origin with E2E_BASE_URL when testing a different deployment.
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: 0,
  reporter: [["list"]],
  outputDir: "./e2e/.artifacts",
  use: {
    baseURL,
    viewport: { width: 1280, height: 800 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  // The chrome-headless-shell binary fails to spawn on this Windows host; the full
  // Chromium build with the new headless mode launches reliably.
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], channel: "chromium" } },
  ],
});
