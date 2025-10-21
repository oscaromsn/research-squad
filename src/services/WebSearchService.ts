import { Effect, Redacted } from "effect";
import { ToolRoutingError } from "../domain/errors.js";
import type { WebSearchInput } from "../domain/models/tool-inputs.js";
import { ConfigService } from "./ConfigService.js";

/**
 * WebSearchResult - Individual search result from Brave API
 */
export interface WebSearchResult {
  readonly title: string;
  readonly url: string;
  readonly snippet: string;
  readonly publishedDate?: Date;
}

/**
 * WebSearchService - Brave Search API integration
 *
 * Provides web search capabilities using Brave Search API.
 * Handles API authentication, rate limiting, and error recovery.
 *
 * @example
 * ```ts
 * Effect.gen(function* () {
 *   const webSearch = yield* WebSearchService;
 *   const results = yield* webSearch.search(
 *     new WebSearchInput({ query: "Effect-TS tutorial" })
 *   );
 *   console.log(`Found ${results.length} results`);
 * });
 * ```
 */
export class WebSearchService extends Effect.Service<WebSearchService>()(
  "app/WebSearchService",
  {
    dependencies: [ConfigService.Default],
    effect: Effect.gen(function* () {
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
            yield* Effect.logInfo(`Web search: "${input.query}"`);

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
            Effect.withSpan("WebSearchService.search", {
              attributes: {
                query: input.query,
                queryLength: input.query.length,
              },
            }),
            // Add timeout protection
            Effect.timeout("30 seconds"),
            // Convert timeout to tool error
            Effect.catchTag("TimeoutException", () =>
              Effect.fail(
                new ToolRoutingError({
                  toolName: "web_search",
                  reason: "execution_failed",
                  details: "Search request timed out after 30 seconds",
                })
              )
            )
          ),
      };
    }),
  }
) {}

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
      title: `Search result for: ${query}`,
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
