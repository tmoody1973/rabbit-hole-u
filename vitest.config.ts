import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.{ts,tsx}", "src/**/*.test.{ts,tsx}", "netlify/**/*.test.ts"],
    exclude: ["spikes/**", "node_modules/**", "dist/**", "tests/e2e/**", "paprika3d/**"],
  },
});
