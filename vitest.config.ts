import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    globals: false, // Effect tests use explicit imports
    environment: "node",
    testTimeout: 30000, // Multi-agent tests may take time
  },
});
