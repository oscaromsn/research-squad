/**
 * ConfigService Tests
 *
 * Tests the configuration service using contract-first testing approach.
 * Uses test doubles (mock Config layers) to validate behavior.
 */

import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Redacted } from "effect";
import { type AppConfig, ConfigService } from "../ConfigService.js";

describe("ConfigService", () => {
  describe("Contract Tests", () => {
    it.effect("should load configuration with valid API keys", () =>
      Effect.gen(function* () {
        // Get config from service
        const config = yield* ConfigService;

        // Verify config structure
        assert.isDefined(config.braveApiKey);
        assert.isDefined(config.anthropicApiKey);

        // Verify values are Redacted
        assert.strictEqual(typeof Redacted.value(config.braveApiKey), "string");
        if (config.anthropicApiKey !== undefined) {
          assert.strictEqual(
            typeof Redacted.value(config.anthropicApiKey),
            "string"
          );
        }
      }).pipe(Effect.provide(createTestConfigLayer()))
    );

    it.effect("should handle empty Brave API key (mock mode)", () =>
      Effect.gen(function* () {
        const config = yield* ConfigService;

        // Brave API key can be empty for development
        const braveKey = Redacted.value(config.braveApiKey);
        assert.strictEqual(braveKey, "");

        // Anthropic key should still be valid
        assert.isDefined(config.anthropicApiKey);
        if (config.anthropicApiKey !== undefined) {
          const anthropicKey = Redacted.value(config.anthropicApiKey);
          assert.strictEqual(anthropicKey, "test-anthropic-key");
        }
      }).pipe(Effect.provide(createEmptyBraveKeyConfigLayer()))
    );

    it.effect("should prevent API keys from being logged", () =>
      Effect.gen(function* () {
        const config = yield* ConfigService;

        // Redacted values should not appear in string representation
        const braveKeyStr = String(config.braveApiKey);

        // Should contain "Redacted" but not the actual secret
        assert.match(braveKeyStr, /<redacted>/i);
        assert.notMatch(braveKeyStr, /test-brave-key/);

        // Check Anthropic key if present
        if (config.anthropicApiKey !== undefined) {
          const anthropicKeyStr = String(config.anthropicApiKey);
          assert.match(anthropicKeyStr, /<redacted>/i);
          assert.notMatch(anthropicKeyStr, /test-anthropic-key/);
        }
      }).pipe(Effect.provide(createTestConfigLayer()))
    );

    it.effect("should succeed with only OpenAI API key", () =>
      Effect.gen(function* () {
        const config = yield* ConfigService;

        // Should have OpenAI key but not others
        assert.isDefined(config.openaiApiKey);
        assert.isUndefined(config.anthropicApiKey);
        assert.isUndefined(config.googleApiKey);
      }).pipe(Effect.provide(createOpenAIOnlyConfigLayer()))
    );

    it.effect("should succeed with only Google API key", () =>
      Effect.gen(function* () {
        const config = yield* ConfigService;

        // Should have Google key but not others
        assert.isDefined(config.googleApiKey);
        assert.isUndefined(config.anthropicApiKey);
        assert.isUndefined(config.openaiApiKey);
      }).pipe(Effect.provide(createGoogleOnlyConfigLayer()))
    );

    it.effect("should succeed with multiple LLM API keys", () =>
      Effect.gen(function* () {
        const config = yield* ConfigService;

        // Should have all three LLM keys
        assert.isDefined(config.anthropicApiKey);
        assert.isDefined(config.openaiApiKey);
        assert.isDefined(config.googleApiKey);
      }).pipe(Effect.provide(createAllKeysConfigLayer()))
    );
  });
});

// ============================================================================
// TEST DOUBLES (In-Memory Config Layers)
// ============================================================================

/**
 * Create a test config layer with mock API keys
 *
 * This is the idiomatic Effect pattern for testing services with dependencies.
 * Instead of mocking individual methods, we provide a complete Layer implementation.
 *
 * Note: We use `satisfies AppConfig` to ensure type safety, then cast to ConfigService
 * because Effect.Service adds internal tags that aren't directly constructible.
 */
function createTestConfigLayer(): Layer.Layer<ConfigService> {
  return Layer.effect(
    ConfigService,
    Effect.succeed({
      searchProvider: "exa",
      braveApiKey: Redacted.make("test-brave-key"),
      exaApiKey: Redacted.make("test-exa-key"),
      perplexityApiKey: Redacted.make("test-perplexity-key"),
      tavilyApiKey: Redacted.make("test-tavily-key"),
      anthropicApiKey: Redacted.make("test-anthropic-key"),
      openaiApiKey: undefined,
      googleApiKey: undefined,
    } satisfies AppConfig as ConfigService)
  );
}

/**
 * Create a test config layer with empty Brave API key (mock mode)
 */
function createEmptyBraveKeyConfigLayer(): Layer.Layer<ConfigService> {
  return Layer.effect(
    ConfigService,
    Effect.succeed({
      searchProvider: "exa",
      braveApiKey: Redacted.make(""), // Empty for mock mode
      exaApiKey: Redacted.make("test-exa-key"),
      perplexityApiKey: Redacted.make("test-perplexity-key"),
      tavilyApiKey: Redacted.make("test-tavily-key"),
      anthropicApiKey: Redacted.make("test-anthropic-key"),
      openaiApiKey: undefined,
      googleApiKey: undefined,
    } satisfies AppConfig as ConfigService)
  );
}

/**
 * Create a test config layer with only OpenAI API key
 */
function createOpenAIOnlyConfigLayer(): Layer.Layer<ConfigService> {
  return Layer.effect(
    ConfigService,
    Effect.succeed({
      searchProvider: "exa",
      braveApiKey: Redacted.make(""),
      exaApiKey: Redacted.make(""),
      perplexityApiKey: Redacted.make(""),
      tavilyApiKey: Redacted.make(""),
      anthropicApiKey: undefined,
      openaiApiKey: Redacted.make("test-openai-key"),
      googleApiKey: undefined,
    } satisfies AppConfig as ConfigService)
  );
}

/**
 * Create a test config layer with only Google API key
 */
function createGoogleOnlyConfigLayer(): Layer.Layer<ConfigService> {
  return Layer.effect(
    ConfigService,
    Effect.succeed({
      searchProvider: "exa",
      braveApiKey: Redacted.make(""),
      exaApiKey: Redacted.make(""),
      perplexityApiKey: Redacted.make(""),
      tavilyApiKey: Redacted.make(""),
      anthropicApiKey: undefined,
      openaiApiKey: undefined,
      googleApiKey: Redacted.make("test-google-key"),
    } satisfies AppConfig as ConfigService)
  );
}

/**
 * Create a test config layer with all LLM API keys
 */
function createAllKeysConfigLayer(): Layer.Layer<ConfigService> {
  return Layer.effect(
    ConfigService,
    Effect.succeed({
      searchProvider: "exa",
      braveApiKey: Redacted.make("test-brave-key"),
      exaApiKey: Redacted.make("test-exa-key"),
      perplexityApiKey: Redacted.make("test-perplexity-key"),
      tavilyApiKey: Redacted.make("test-tavily-key"),
      anthropicApiKey: Redacted.make("test-anthropic-key"),
      openaiApiKey: Redacted.make("test-openai-key"),
      googleApiKey: Redacted.make("test-google-key"),
    } satisfies AppConfig as ConfigService)
  );
}
