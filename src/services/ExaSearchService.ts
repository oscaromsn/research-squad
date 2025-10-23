import { Schema, TreeFormatter } from "@effect/schema";
import { Context, Effect, Layer, Redacted } from "effect";
import { ToolRoutingError } from "../domain/errors.js";
import type { WebSearchInput } from "../domain/models/tool-inputs.js";
import { ConfigService } from "./ConfigService.js";
import type { IWebSearchService, WebSearchResult } from "./WebSearchService.js";

// ============================================================================
// SCHEMA DEFINITIONS FOR EXA API RESPONSE PARSING
// ============================================================================

/**
 * Schema for individual Exa search result
 */
class ExaResult extends Schema.Class<ExaResult>("ExaResult")({
  title: Schema.String,
  url: Schema.String,
  publishedDate: Schema.optional(Schema.DateFromString),
  highlights: Schema.optional(Schema.Array(Schema.String)),
}) {}

/**
 * Schema for complete Exa API response
 */
class ExaApiResponse extends Schema.Class<ExaApiResponse>("ExaApiResponse")({
  results: Schema.Array(ExaResult),
}) {}

// ============================================================================
// EXA SEARCH SERVICE IMPLEMENTATION
// ============================================================================

/**
 * ExaSearchService - Qualified tag for Exa Search implementation
 *
 * This unique tag identifies the Exa-specific implementation of IWebSearchService,
 * allowing it to coexist with other provider implementations in the dependency graph.
 */
export const ExaSearchService = Context.GenericTag<IWebSearchService>(
  "app/ExaSearchService"
);

/**
 * ExaSearchServiceLive - Exa Search API implementation layer
 *
 * Provides web search capabilities using the Exa Search API.
 * This service uses Exa's intelligent routing and highlights feature
 * to deliver high-quality, contextual search results.
 *
 * @see https://exa.ai/
 *
 * @example
 * ```ts
 * // Provide this layer in AppLayer.ts
 * const MainLayer = Layer.mergeAll(
 *   ExaSearchServiceLive,
 *   // ... other services
 * );
 * ```
 */
export const ExaSearchServiceLive = Layer.effect(
  ExaSearchService,
  Effect.gen(function* () {
    const config = yield* ConfigService;
    const apiKey = Redacted.value(config.exaApiKey);

    if (!apiKey) {
      yield* Effect.logWarning(
        "EXA_API_KEY not configured - using mock search results"
      );
    }

    return {
      /**
       * Search the web using Exa Search API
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
          yield* Effect.logInfo(`Exa search: "${input.query}"`);

          // If no API key is available, return mock data for development/testing
          if (!apiKey) {
            return yield* createMockSearchResults(input.query);
          }

          // Execute Exa Search API call using fetch
          const rawResponse = yield* Effect.tryPromise({
            try: async () => {
              const response = await fetch("https://api.exa.ai/search", {
                method: "POST",
                headers: {
                  "x-api-key": apiKey,
                  "Content-Type": "application/json",
                  Accept: "application/json",
                },
                body: JSON.stringify({
                  query: input.query,
                  numResults: 10,
                  type: "auto", // Use Exa's intelligent routing
                  contents: {
                    highlights: true, // Request highlights to use as snippets
                  },
                }),
              });

              if (!response.ok) {
                throw new Error(
                  `Exa API error: ${response.status} ${response.statusText}`
                );
              }

              return response.json();
            },
            catch: (error) =>
              new ToolRoutingError({
                toolName: "web_search",
                reason: "execution_failed",
                details: `Exa Search API failed: ${String(error)}`,
              }),
          });

          // Validate and decode the response using our schema
          const response = yield* Schema.decodeUnknown(ExaApiResponse)(
            rawResponse
          ).pipe(
            Effect.mapError(
              (parseError) =>
                new ToolRoutingError({
                  toolName: "web_search",
                  reason: "execution_failed",
                  details: `Exa API response validation failed: ${TreeFormatter.formatErrorSync(parseError)}`,
                })
            )
          );

          // Transform the validated API response into our domain model
          return transformExaResults(response.results);
        }).pipe(
          Effect.withSpan("ExaSearchService.search", {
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
                details: "Exa search request timed out after 30 seconds",
              }),
          })
        ),
    };
  })
);
// Dependencies declared in type: Layer<ExaSearchService, never, ConfigService>

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Transforms the parsed Exa API response into our provider-agnostic domain model
 */
function transformExaResults(
  results: ReadonlyArray<ExaResult>
): ReadonlyArray<WebSearchResult> {
  return results.map(
    (result): WebSearchResult => ({
      title: result.title,
      url: result.url,
      snippet: result.highlights?.[0] ?? "", // Use the first highlight as a snippet
      ...(result.publishedDate && { publishedDate: result.publishedDate }),
    })
  );
}

/**
 * Creates mock search results for development or testing when an API key is not available
 */
function createMockSearchResults(
  query: string
): Effect.Effect<ReadonlyArray<WebSearchResult>> {
  return Effect.succeed([
    {
      title: `Exa search result for: ${query}`,
      url: `https://mock.exa.ai/search?q=${encodeURIComponent(query)}`,
      snippet: `This is a mock search result from Exa for the query: "${query}". In production, this would return real Exa Search results with intelligent routing and highlights.`,
      publishedDate: new Date(),
    },
    {
      title: `Related Exa result for: ${query}`,
      url: `https://mock.exa.ai/related/${encodeURIComponent(query)}`,
      snippet: `This demonstrates the provider-agnostic nature of the WebSearchService. Exa provides intelligent search routing and content highlights.`,
      publishedDate: new Date(),
    },
  ]);
}
