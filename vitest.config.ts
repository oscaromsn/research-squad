import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    setupFiles: ["./src/tests/setup.ts"],
    globals: false, // Effect tests use explicit imports
    environment: "node",
    testTimeout: 10000, // 10s default - use per-test timeouts for slow integration tests
  },
});
