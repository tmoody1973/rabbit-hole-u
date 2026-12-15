import { defineConfig } from "@playwright/test";

// `netlify dev` is the only local server that runs edge functions. Start it yourself (reuseExistingServer) or let this do it.
export default defineConfig({
  testDir: ".",
  testMatch: "share.spec.ts",
  timeout: 120_000,
  webServer: {
    command: "env -u OPENAI_API_KEY npx -y netlify-cli@27.29.0 dev --no-open --port 8899",
    url: "http://localhost:8899",
    reuseExistingServer: true,
    timeout: 240_000,
  },
  use: { baseURL: "http://localhost:8899" },
});
