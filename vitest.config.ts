import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // The in-memory Postgres (PGlite) takes several seconds to start on a busy or small CI machine.
    testTimeout: 60_000,
    hookTimeout: 60_000,
    include: ["tests/**/*.test.{ts,tsx}", "src/**/*.test.{ts,tsx}", "netlify/**/*.test.ts"],
    exclude: ["spikes/**", "node_modules/**", "dist/**", "tests/e2e/**", "paprika3d/**"],
  },
});
