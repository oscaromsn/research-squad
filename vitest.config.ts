import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    globals: false, // Effect tests use explicit imports
    environment: "node",
    testTimeout: 120000, // Integration tests with real API calls need more time
  },
});
