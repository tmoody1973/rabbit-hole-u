import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  webServer: {
    command: "npm run build && npx vite preview --port 4173 --bypass-lock",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
  },
  // The welcome popup shows on a first visit; the specs start as a returning visitor so it never covers the page.
  use: {
    baseURL: "http://localhost:4173",
    storageState: { cookies: [], origins: [{ origin: "http://localhost:4173", localStorage: [{ name: "rhu.welcome.seen", value: "1" }] }] },
  },
});
