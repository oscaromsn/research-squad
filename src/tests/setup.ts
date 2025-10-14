// Vitest setup file for BAML research system tests
import { vi } from "vitest";

// Increase timeout for integration tests that make LLM calls
vi.setConfig({ testTimeout: 60000 });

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
