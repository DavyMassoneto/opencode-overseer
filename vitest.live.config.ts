import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["tests/**/*.live.test.ts"],
    environment: "node",
    fileParallelism: false,
    testTimeout: 540_000,
    hookTimeout: 540_000,
  },
})
