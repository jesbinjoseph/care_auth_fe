import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against a running stack (see README "End-to-end tests"):
 * care backend with care_auth configured for a test OpenID Connect provider,
 * care_fe on http://localhost:4031, and this plug served on :4232 and enabled.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: process.env.CARE_FE_URL ?? "http://localhost:4031",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
