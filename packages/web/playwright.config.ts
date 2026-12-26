import { defineConfig, devices } from "@playwright/test";

// Own ports so the e2e run can sit alongside `pnpm dev` (5173 / 8080).
const SIM_PORT = 8099;
const WEB_PORT = 5174;

export default defineConfig({
  testDir: "./e2e",
  // *.e2e.ts rather than *.spec.ts, so Vitest's default glob never picks these up.
  testMatch: "**/*.e2e.ts",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      // A small, seeded, chaos-free fleet so the run is calm and repeatable.
      command: "pnpm --filter @fleet/simulator start",
      env: { PORT: String(SIM_PORT), ROBOT_COUNT: "20", SEED: "42", CHAOS: "false" },
      port: SIM_PORT,
      reuseExistingServer: false,
    },
    {
      // --bypass-lock: Vite refuses a second dev server for the same project
      // otherwise, and the developer's own `pnpm dev` may be running.
      command: `pnpm exec vite --port ${WEB_PORT} --strictPort --bypass-lock`,
      env: { VITE_WS_URL: `ws://localhost:${SIM_PORT}` },
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
    },
  ],
});
