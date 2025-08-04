// Jest setup file for BAML research system tests

// Increase timeout for integration tests that make LLM calls
jest.setTimeout(60000);

// Mock environment variables for testing
process.env.NODE_ENV = "test";

// Global test utilities
global.console = {
  ...console,
  // Suppress logs during tests but allow error/warn for debugging
  log: jest.fn(),
  info: jest.fn(),
  debug: jest.fn(),
  warn: console.warn,
  error: console.error,
};

// Add any global test setup here
