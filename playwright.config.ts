import { defineConfig, devices } from "@playwright/test";

/**
 * local: the app without accounts, as someone who just cloned it sees it.
 * cloud: the app against the local Supabase stack (start it with `pnpm exec supabase start`).
 * Both run production builds. Set E2E_LOCAL_URL or E2E_CLOUD_URL to test a server that is already up.
 */
const LOCAL_URL = process.env.E2E_LOCAL_URL ?? "http://localhost:3100";
const CLOUD_URL = process.env.E2E_CLOUD_URL ?? "http://localhost:3200";
const withCloud = Boolean(process.env.E2E_CLOUD);

// Containers often ship their own Chromium instead of the one Playwright downloads.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined;
const chrome = { ...devices["Desktop Chrome"], launchOptions: { executablePath } };

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  reporter: [["list"]],
  use: { actionTimeout: 10_000, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "local", testMatch: /local\/.*\.spec\.ts/, use: { ...chrome, baseURL: LOCAL_URL } },
    ...(withCloud
      ? [
          {
            name: "cloud",
            testMatch: /cloud\/.*\.spec\.ts/,
            use: { ...chrome, baseURL: CLOUD_URL },
          },
        ]
      : []),
  ],
  webServer: [
    ...(process.env.E2E_LOCAL_URL
      ? []
      : [
          {
            command: "pnpm exec next build && pnpm exec next start -p 3100",
            url: `${LOCAL_URL}/help`,
            timeout: 240_000,
            reuseExistingServer: !process.env.CI,
            env: {
              NEXT_PUBLIC_APP_MODE: "local",
              ORDERFOLD_DIST_DIR: ".next-local",
              NEXT_PUBLIC_SITE_URL: LOCAL_URL,
              STRIPE_SECRET_KEY: "",
            },
          },
        ]),
    ...(withCloud && !process.env.E2E_CLOUD_URL
      ? [
          {
            command: "bash scripts/cloud-server.sh",
            url: `${CLOUD_URL}/help`,
            timeout: 240_000,
            reuseExistingServer: !process.env.CI,
          },
        ]
      : []),
  ],
});
