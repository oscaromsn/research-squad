import { Context, Effect, Layer } from "effect";
import type { ToolRoutingError } from "../domain/errors.js";
import type { WebSearchInput } from "../domain/models/tool-inputs.js";
import { BraveSearchService } from "./BraveSearchService.js";
import { ConfigService } from "./ConfigService.js";
import { ExaSearchService } from "./ExaSearchService.js";

/**
 * WebSearchResult - Individual search result from any search provider
 *
 * This is a provider-agnostic domain model that all search providers
 * must transform their responses into.
 */
export interface WebSearchResult {
  readonly title: string;
  readonly url: string;
  readonly snippet: string;
  readonly publishedDate?: Date;
}

/**
 * IWebSearchService - Abstract interface for web search providers
 *
 * Defines the contract that all search providers (Brave, Exa, Tavily, Perplexity)
 * must implement. This enables dependency injection and provider swapping.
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
export interface IWebSearchService {
  /**
   * Search the web using the configured search provider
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
  readonly search: (
    input: WebSearchInput
  ) => Effect.Effect<ReadonlyArray<WebSearchResult>, ToolRoutingError>;
}

/**
 * WebSearchService - Service tag for dependency injection
 *
 * This tag is used to request the web search service from the Effect context.
 * The actual implementation (Brave, Exa, etc.) is provided via Layer composition.
 */
export const WebSearchService = Context.GenericTag<IWebSearchService>(
  "app/WebSearchService"
);

/**
 * WebSearchServiceLive - Unified live layer with qualified implementations pattern
 *
 * This layer implements the idiomatic Effect pattern for dynamic provider selection
 * using qualified service tags. It depends on all possible provider implementations
 * and selects which one to expose based on configuration.
 *
 * **Pattern Benefits:**
 * - Full TypeScript type inference in MainLayer (static output type)
 * - Explicit dependency graph with qualified tags
 * - No Layer.build complexity - simple value-level service selection
 * - Proper resource management via layer composition
 *
 * **Supported Providers:**
 * - `"brave"` - Brave Search API
 * - `"exa"` - Exa Search API (default)
 * - `"tavily"` - Tavily Search API (not yet implemented)
 * - `"perplexity"` - Perplexity API (not yet implemented)
 *
 * @example
 * ```ts
 * // In AppLayer.ts
 * export const MainLayer = Layer.mergeAll(
 *   WebSearchServiceLive, // Provides WebSearchService
 *   // ... other services
 * );
 * ```
 */
export const WebSearchServiceLive = Layer.effect(
  WebSearchService,
  Effect.gen(function* () {
    // 1. Depend on all possible implementations via their qualified tags and config
    const config = yield* ConfigService;
    const brave = yield* BraveSearchService;
    const exa = yield* ExaSearchService;

    yield* Effect.logInfo(
      `WebSearchService selecting provider: ${config.searchProvider}`
    );

    // 2. Select and return the concrete implementation object based on the config
    switch (config.searchProvider) {
      case "brave":
        return brave;

      case "exa":
        return exa;

      case "tavily":
        return yield* Effect.die(
          new Error(
            'Tavily search provider is not yet implemented. Please use "brave" or "exa".'
          )
        );

      case "perplexity":
        return yield* Effect.die(
          new Error(
            'Perplexity search provider is not yet implemented. Please use "brave" or "exa".'
          )
        );

      default: {
        // TypeScript exhaustiveness check
        const _exhaustive: never = config.searchProvider;
        return yield* Effect.die(
          new Error(`Unknown search provider: ${_exhaustive}`)
        );
      }
    }
  })
);
// Dependencies declared in type: Layer<WebSearchService, never, ConfigService | BraveSearchService | ExaSearchService>
