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
 * Valid search provider options
 */
export type SearchProvider = "brave" | "exa" | "tavily" | "perplexity";

/**
 * Application configuration schema
 *
 * Defines all configuration values needed by the application.
 * Secrets (API keys) are typed as `Redacted` to prevent leaking in logs.
 */
export interface AppConfig {
  /**
   * Search provider to use for web searches
   * Defaults to "exa"
   * @see SEARCH_PROVIDER environment variable
   */
  readonly searchProvider: SearchProvider;

  /**
   * Brave Search API key (optional, for development without API key)
   * @see https://brave.com/search/api/
   */
  readonly braveApiKey: Redacted.Redacted<string>;

  /**
   * Exa Search API key (optional, for development without API key)
   * @see https://exa.ai/
   */
  readonly exaApiKey: Redacted.Redacted<string>;

  /**
   * Perplexity API key (optional, for development without API key)
   * @see https://www.perplexity.ai/
   */
  readonly perplexityApiKey: Redacted.Redacted<string>;

  /**
   * Tavily Search API key (optional, for development without API key)
   * @see https://tavily.com/
   */
  readonly tavilyApiKey: Redacted.Redacted<string>;

  /**
   * Anthropic API key for BAML/Claude (optional)
   * @see https://console.anthropic.com/
   */
  readonly anthropicApiKey: Redacted.Redacted<string> | undefined;

  /**
   * OpenAI API key for BAML/GPT (optional)
   * @see https://platform.openai.com/
   */
  readonly openaiApiKey: Redacted.Redacted<string> | undefined;

  /**
   * Google API key for BAML/Gemini (optional)
   * @see https://ai.google.dev/
   */
  readonly googleApiKey: Redacted.Redacted<string> | undefined;
}

/**
 * ConfigService - Centralized configuration management
 *
 * Loads configuration from environment variables using Effect's Config service.
 * All secrets are redacted to prevent accidental logging.
 *
 * **Environment Variables:**
 *
 * Search Provider Configuration:
 * - `SEARCH_PROVIDER` - Which search provider to use: "brave" | "exa" | "tavily" | "perplexity" (default: "exa")
 *
 * Search Provider API Keys (all optional, fall back to empty string for mock mode):
 * - `BRAVE_API_KEY` - Brave Search API key
 * - `EXA_API_KEY` - Exa Search API key
 * - `PERPLEXITY_API_KEY` - Perplexity API key
 * - `TAVILY_API_KEY` - Tavily Search API key
 *
 * LLM Provider API Keys (at least one required):
 * - `ANTHROPIC_API_KEY` - Anthropic API key for BAML/Claude
 * - `OPENAI_API_KEY` - OpenAI API key for BAML/GPT
 * - `GOOGLE_API_KEY` - Google API key for BAML/Gemini
 *
 * **Validation:**
 * At least one of the three LLM API keys must be provided for the application to start.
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
      // Load search provider selection (defaults to "exa")
      const searchProvider = yield* Config.string("SEARCH_PROVIDER")
        .pipe(Config.withDefault("exa"))
        .pipe(
          Effect.flatMap((value) => {
            const validProviders: SearchProvider[] = [
              "brave",
              "exa",
              "tavily",
              "perplexity",
            ];
            if (!validProviders.includes(value as SearchProvider)) {
              return Effect.fail(
                new Error(
                  `Invalid SEARCH_PROVIDER: "${value}". Must be one of: ${validProviders.join(", ")}`
                )
              );
            }
            return Effect.succeed(value as SearchProvider);
          })
        );

      // Load search provider API keys (all optional for development)
      // Config.redacted prevents the value from appearing in logs/traces
      const braveApiKey = yield* Config.redacted("BRAVE_API_KEY").pipe(
        Config.option,
        Effect.map(
          (option) =>
            option._tag === "Some" ? option.value : Redacted.make("") // Empty string for mock mode
        )
      );

      const exaApiKey = yield* Config.redacted("EXA_API_KEY").pipe(
        Config.option,
        Effect.map(
          (option) =>
            option._tag === "Some" ? option.value : Redacted.make("") // Empty string for mock mode
        )
      );

      const perplexityApiKey = yield* Config.redacted(
        "PERPLEXITY_API_KEY"
      ).pipe(
        Config.option,
        Effect.map(
          (option) =>
            option._tag === "Some" ? option.value : Redacted.make("") // Empty string for mock mode
        )
      );

      const tavilyApiKey = yield* Config.redacted("TAVILY_API_KEY").pipe(
        Config.option,
        Effect.map(
          (option) =>
            option._tag === "Some" ? option.value : Redacted.make("") // Empty string for mock mode
        )
      );

      // Load all three LLM API keys as optional
      const anthropicApiKey = yield* Config.redacted("ANTHROPIC_API_KEY").pipe(
        Config.option,
        Effect.map((option) =>
          option._tag === "Some" ? option.value : undefined
        )
      );

      const openaiApiKey = yield* Config.redacted("OPENAI_API_KEY").pipe(
        Config.option,
        Effect.map((option) =>
          option._tag === "Some" ? option.value : undefined
        )
      );

      const googleApiKey = yield* Config.redacted("GOOGLE_API_KEY").pipe(
        Config.option,
        Effect.map((option) =>
          option._tag === "Some" ? option.value : undefined
        )
      );

      // Validate that at least one LLM API key is provided
      const hasAtLeastOneKey =
        anthropicApiKey !== undefined ||
        openaiApiKey !== undefined ||
        googleApiKey !== undefined;

      if (!hasAtLeastOneKey) {
        return yield* Effect.fail(
          new Error(
            "At least one LLM API key must be provided: ANTHROPIC_API_KEY, OPENAI_API_KEY, or GOOGLE_API_KEY"
          )
        );
      }

      // Log which keys are configured
      const configuredKeys: string[] = [];
      if (anthropicApiKey !== undefined)
        configuredKeys.push("ANTHROPIC_API_KEY");
      if (openaiApiKey !== undefined) configuredKeys.push("OPENAI_API_KEY");
      if (googleApiKey !== undefined) configuredKeys.push("GOOGLE_API_KEY");

      yield* Effect.logInfo(
        `ConfigService initialized with: ${configuredKeys.join(", ")} | Search provider: ${searchProvider}`
      );

      return {
        searchProvider,
        braveApiKey,
        exaApiKey,
        perplexityApiKey,
        tavilyApiKey,
        anthropicApiKey,
        openaiApiKey,
        googleApiKey,
      } satisfies AppConfig;
    }),
  }
) {}
