/**
 * ConfigService - Application Configuration Management
 *
 * Provides type-safe, testable access to application configuration.
 * Uses Effect's Config service to load configuration from environment variables
 * with proper validation and secret handling.
 *
 * **Key Features:**
 * - Type-safe configuration access
 * - Secrets handled with Redacted type (prevents logging)
 * - Testable (inject mock config in tests)
 * - Validation at startup (fail-fast on misconfiguration)
 *
 * **Security:**
 * API keys are wrapped in `Redacted` to prevent accidental logging.
 * Use `Redacted.value()` to extract the secret when needed.
 *
 * @example
 * ```ts
 * Effect.gen(function* () {
 *   const config = yield* ConfigService;
 *   const apiKey = Redacted.value(config.braveApiKey); // Extract secret
 *   // Use apiKey for API calls
 * });
 * ```
 */

import { Config, Effect, Redacted } from "effect";

/**
 * Application configuration schema
 *
 * Defines all configuration values needed by the application.
 * Secrets (API keys) are typed as `Redacted` to prevent leaking in logs.
 */
export interface AppConfig {
  /**
   * Brave Search API key
   * @see https://brave.com/search/api/
   */
  readonly braveApiKey: Redacted.Redacted<string>;

  /**
   * Anthropic API key for BAML/Claude
   * @see https://console.anthropic.com/
   */
  readonly anthropicApiKey: Redacted.Redacted<string>;
}

/**
 * ConfigService - Centralized configuration management
 *
 * Loads configuration from environment variables using Effect's Config service.
 * All secrets are redacted to prevent accidental logging.
 *
 * **Environment Variables:**
 * - `BRAVE_API_KEY` - Brave Search API key (optional, falls back to mock)
 * - `ANTHROPIC_API_KEY` - Anthropic API key for LLM calls
 *
 * @example
 * ```ts
 * // In production code
 * Effect.gen(function* () {
 *   const config = yield* ConfigService;
 *   const braveKey = Redacted.value(config.braveApiKey);
 * }).pipe(Effect.provide(ConfigService.Default));
 * ```
 */
export class ConfigService extends Effect.Service<ConfigService>()(
  "app/ConfigService",
  {
    effect: Effect.gen(function* () {
      // Load configuration from environment
      // Config.redacted prevents the value from appearing in logs/traces
      const braveApiKey = yield* Config.redacted("BRAVE_API_KEY").pipe(
        // Make BRAVE_API_KEY optional (for development without API key)
        Config.option,
        Effect.map((option) =>
          option._tag === "Some"
            ? option.value
            : Redacted.make("") // Empty string for mock mode
        )
      );

      const anthropicApiKey = yield* Config.redacted("ANTHROPIC_API_KEY");

      yield* Effect.logInfo("ConfigService initialized");

      return {
        braveApiKey,
        anthropicApiKey,
      } satisfies AppConfig;
    }),
  }
) {}
