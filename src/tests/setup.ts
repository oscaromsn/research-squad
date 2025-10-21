// Vitest setup file for BAML research system tests
import { vi } from "vitest";

// Note: Default test timeout is 10s (configured in vitest.config.ts)
// For slow integration tests, use per-test timeouts with @effect/vitest:
//   it.effect("slow test", () => ..., { timeout: 60000 })

// Mock environment variables for testing
process.env.NODE_ENV = "test";

// Global test utilities
global.console = {
  ...console,
  // Suppress logs during tests but allow error/warn for debugging
  log: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  warn: console.warn,
  error: console.error,
};

// Add any global test setup here
