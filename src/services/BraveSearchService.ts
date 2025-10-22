import { Context, Effect, Layer, Redacted } from "effect";
import { ToolRoutingError } from "../domain/errors.js";
import type { WebSearchInput } from "../domain/models/tool-inputs.js";
import { ConfigService } from "./ConfigService.js";
import type { IWebSearchService, WebSearchResult } from "./WebSearchService.js";

/**
 * BraveSearchService - Qualified tag for Brave Search implementation
 *
 * This unique tag identifies the Brave-specific implementation of IWebSearchService,
 * allowing it to coexist with other provider implementations in the dependency graph.
 */
export const BraveSearchService = Context.GenericTag<IWebSearchService>(
  "app/BraveSearchService"
);

/**
 * BraveSearchServiceLive - Brave Search API implementation layer
 *
 * Provides web search capabilities using the Brave Search API.
 * Handles API authentication, rate limiting, and error recovery.
 *
 * @example
 * ```ts
 * // Provide this layer in AppLayer.ts
 * const MainLayer = Layer.mergeAll(
 *   BraveSearchServiceLive,
 *   // ... other services
 * );
 * ```
 */
export const BraveSearchServiceLive = Layer.effect(
  BraveSearchService,
  Effect.gen(function* () {
    // Get configuration from ConfigService
    const config = yield* ConfigService;

    // Extract API key from Redacted type
    const apiKey = Redacted.value(config.braveApiKey);

    // Log warning if API key is not configured (will use mock data)
    if (!apiKey) {
      yield* Effect.logWarning(
        "BRAVE_API_KEY not configured - using mock search results"
      );
    }

    return {
      /**
       * Search the web using Brave Search API
       *
       * @param input - Validated search input
       * @returns Array of search results
       *
       * @example
       * ```ts
       * const results = yield* webSearch.search(
       *   new WebSearchInput({ query: "TypeScript patterns" })
       * );
       * ```
       */
      search: (
        input: WebSearchInput
      ): Effect.Effect<ReadonlyArray<WebSearchResult>, ToolRoutingError> =>
        Effect.gen(function* () {
          yield* Effect.logInfo(`Brave search: "${input.query}"`);

          // If no API key, return mock results for development
          if (!apiKey) {
            return yield* createMockSearchResults(input.query);
          }

          // Execute Brave Search API call
          const results = yield* Effect.tryPromise({
            try: async () => {
              const response = await fetch(
                `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(input.query)}&count=10`,
                {
                  headers: {
                    "X-Subscription-Token": apiKey,
                    Accept: "application/json",
                  },
                }
              );

              if (!response.ok) {
                throw new Error(
                  `Brave API error: ${response.status} ${response.statusText}`
                );
              }

              return response.json();
            },
            catch: (error) =>
              new ToolRoutingError({
                toolName: "web_search",
                reason: "execution_failed",
                details: `Brave Search API failed: ${String(error)}`,
              }),
          });

          // Transform API response to our domain model
          return transformBraveResults(results);
        }).pipe(
          Effect.withSpan("BraveSearchService.search", {
            attributes: {
              query: input.query,
              queryLength: input.query.length,
            },
          }),
          // Add timeout protection - fail with specific error if timeout occurs
          Effect.timeoutFail({
            duration: "30 seconds",
            onTimeout: () =>
              new ToolRoutingError({
                toolName: "web_search",
                reason: "execution_failed",
                details: "Brave search request timed out after 30 seconds",
              }),
          })
        ),
    };
  })
);
// Dependencies declared in type: Layer<BraveSearchService, never, ConfigService>

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Transform Brave API response to our domain model
 */
function transformBraveResults(braveResponse: any): WebSearchResult[] {
  const results = braveResponse?.web?.results || [];

  return results.map((result: any) => ({
    title: result.title || "Untitled",
    url: result.url || "",
    snippet: result.description || "",
    publishedDate: result.age ? new Date(result.age) : undefined,
  }));
}

/**
 * Create mock search results for development/testing
 */
function createMockSearchResults(
  query: string
): Effect.Effect<ReadonlyArray<WebSearchResult>, never> {
  return Effect.succeed([
    {
      title: `Brave search result for: ${query}`,
      url: `https://example.com/search?q=${encodeURIComponent(query)}`,
      snippet: `This is a mock search result for the query: "${query}". In production, this would return real Brave Search results.`,
      publishedDate: new Date(),
    },
    {
      title: `Related topic: ${query}`,
      url: `https://example.com/related/${encodeURIComponent(query)}`,
      snippet: `Additional information about ${query}. Mock result for development without API key.`,
      publishedDate: new Date(),
    },
  ]);
}
