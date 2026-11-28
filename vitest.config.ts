import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    exclude: ["tests/**/*.live.test.ts"],
    environment: "node",
    testTimeout: 60_000,
  },
})
