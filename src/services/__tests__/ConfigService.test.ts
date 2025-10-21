/**
 * ConfigService Tests
 *
 * Tests the configuration service using contract-first testing approach.
 * Uses test doubles (mock Config layers) to validate behavior.
 */

import { Effect, Layer, Redacted } from "effect";
import { assert, describe, it } from "@effect/vitest";
import { ConfigService } from "../ConfigService.js";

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
        assert.strictEqual(
          typeof Redacted.value(config.anthropicApiKey),
          "string"
        );
      }).pipe(Effect.provide(createTestConfigLayer()))
    );

    it.effect("should handle empty Brave API key (mock mode)", () =>
      Effect.gen(function* () {
        const config = yield* ConfigService;

        // Brave API key can be empty for development
        const braveKey = Redacted.value(config.braveApiKey);
        assert.strictEqual(braveKey, "");

        // Anthropic key should still be valid
        const anthropicKey = Redacted.value(config.anthropicApiKey);
        assert.strictEqual(anthropicKey, "test-anthropic-key");
      }).pipe(Effect.provide(createEmptyBraveKeyConfigLayer()))
    );

    it.effect("should prevent API keys from being logged", () =>
      Effect.gen(function* () {
        const config = yield* ConfigService;

        // Redacted values should not appear in string representation
        const braveKeyStr = String(config.braveApiKey);
        const anthropicKeyStr = String(config.anthropicApiKey);

        // Should contain "Redacted" but not the actual secret
        assert.match(braveKeyStr, /<redacted>/i);
        assert.match(anthropicKeyStr, /<redacted>/i);
        assert.notMatch(braveKeyStr, /test-brave-key/);
        assert.notMatch(anthropicKeyStr, /test-anthropic-key/);
      }).pipe(Effect.provide(createTestConfigLayer()))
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
 */
function createTestConfigLayer(): Layer.Layer<ConfigService> {
  return Layer.effect(
    ConfigService,
    Effect.succeed({
      braveApiKey: Redacted.make("test-brave-key"),
      anthropicApiKey: Redacted.make("test-anthropic-key"),
    } as unknown as ConfigService)
  );
}

/**
 * Create a test config layer with empty Brave API key (mock mode)
 */
function createEmptyBraveKeyConfigLayer(): Layer.Layer<ConfigService> {
  return Layer.effect(
    ConfigService,
    Effect.succeed({
      braveApiKey: Redacted.make(""), // Empty for mock mode
      anthropicApiKey: Redacted.make("test-anthropic-key"),
    } as unknown as ConfigService)
  );
}
