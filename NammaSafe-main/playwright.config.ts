import { defineConfig, devices } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";

process.env["NAMMASAFE_SEED_PASSWORD"] ??= randomBytes(20).toString("base64url");
const fixture = process.env["NAMMASAFE_E2E_AUDIO"];
const channel = process.env["NAMMASAFE_BROWSER_CHANNEL"];
const mobileTarget = process.env["NAMMASAFE_E2E_TARGET"] === "mobile";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: process.env["NAMMASAFE_E2E_AI"] === "true" ? 240000 : 120000,
  expect: { timeout: 12000 },
  webServer: [
    { command: "node scripts/e2e-api.mjs", url: "http://127.0.0.1:8013/health", timeout: 120000 },
    {
      command: mobileTarget
        ? "node node_modules/vite/bin/vite.js build --config vite.mobile.config.ts --mode mobile-test --outDir ../.tanstack/playwright-mobile && node node_modules/vite/bin/vite.js preview --config vite.mobile.config.ts --mode mobile-test --outDir ../.tanstack/playwright-mobile --host 127.0.0.1 --port 4317 --strictPort"
        : "node node_modules/vite/bin/vite.js dev --host 127.0.0.1 --port 4317 --strictPort",
      url: "http://127.0.0.1:4317",
      timeout: 180000,
      env: {
        VITE_API_BASE_URL: "http://127.0.0.1:8013/api/v1",
        VITE_USE_MOCK_API: "false",
        VITE_ENABLE_LOCAL_AI: String(process.env["NAMMASAFE_E2E_AI"] === "true"),
      },
    },
  ],
  use: {
    ...devices["Desktop Chrome"],
    actionTimeout: 12000,
    navigationTimeout: 20000,
    baseURL: "http://127.0.0.1:4317",
    ...(channel ? { channel } : {}),
    launchOptions: fixture
      ? {
          args: [
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
            "--use-file-for-fake-audio-capture=" + resolve(fixture),
          ],
        }
      : {},
    trace: "retain-on-failure",
  },
});
