import { Context, Effect, Layer } from "effect";
import type { ToolRoutingError } from "../domain/errors.js";
import type { WebSearchInput } from "../domain/models/tool-inputs.js";
import {
  BraveSearchService,
  BraveSearchServiceLive,
} from "./BraveSearchService.js";
import { ConfigService } from "./ConfigService.js";
import { ExaSearchService, ExaSearchServiceLive } from "./ExaSearchService.js";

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
 * WebSearchServiceLive - True lazy initialization using Layer.unwrapEffect
 *
 * This layer implements the idiomatic Effect pattern for **dynamic layer construction**
 * based on runtime configuration. Using `Layer.unwrapEffect`, we defer the decision of
 * which provider layer to build until the outer effect runs with access to ConfigService.
 *
 * **Critical Architectural Pattern:**
 * `Layer.unwrapEffect` takes an Effect that produces a Layer. The key insight:
 * 1. The outer Effect acquires ConfigService and reads the provider setting
 * 2. Based on the config, it returns ONLY the Layer for the selected provider
 * 3. That inner layer is "unwrapped" and becomes the WebSearchService provider
 * 4. **Only ONE provider layer is ever constructed** (true lazy initialization!)
 *
 * **Adapter Pattern:**
 * Provider-specific layers (BraveSearchServiceLive, ExaSearchServiceLive) provide
 * their own qualified tags (BraveSearchService, ExaSearchService). We use an adapter
 * layer to map the selected provider to the generic WebSearchService tag:
 *
 * ```typescript
 * Layer.effect(WebSearchService, BraveSearchService)
 *   .pipe(Layer.provide(BraveSearchServiceLive))
 * ```
 *
 * This creates a layer that:
 * - Provides: WebSearchService tag
 * - By acquiring: BraveSearchService and returning it as the implementation
 * - Requires: BraveSearchService in context (satisfied by .provide(BraveSearchServiceLive))
 *
 * **Performance Benefits:**
 * - ✅ Only selected provider initializes (not all providers)
 * - ✅ No wasted API connections or resources
 * - ✅ Clean, accurate logs (no warnings from unused providers)
 * - ✅ Faster startup time
 *
 * **Supported Providers:**
 * - `"brave"` - Brave Search API
 * - `"exa"` - Exa Search API (default)
 * - `"tavily"` - Tavily Search API (not yet implemented)
 * - `"perplexity"` - Perplexity API (not yet implemented)
 *
 * @example
 * ```ts
 * // In AppLayer.ts - WebSearchServiceLive requires only ConfigService
 * const ToolingLayer = ToolRouterService.Default.pipe(
 *   Layer.provideMerge(WebSearchServiceLive)
 * );
 * ```
 */
export const WebSearchServiceLive = Layer.unwrapEffect(
  Effect.gen(function* () {
    // Acquire ConfigService to determine which provider to use
    const config = yield* ConfigService;

    yield* Effect.logInfo(
      `WebSearchService: Dynamically constructing ${config.searchProvider} provider`
    );

    // Return ONLY the layer for the selected provider
    // Each case returns a Layer<WebSearchService, never, never> (fully self-contained)
    switch (config.searchProvider) {
      case "brave":
        // Adapter: BraveSearchService → WebSearchService
        // Layer.effect(tag, serviceTag) acquires serviceTag and provides it as tag
        return Layer.effect(WebSearchService, BraveSearchService).pipe(
          Layer.provide(BraveSearchServiceLive)
        );

      case "exa":
        // Adapter: ExaSearchService → WebSearchService
        return Layer.effect(WebSearchService, ExaSearchService).pipe(
          Layer.provide(ExaSearchServiceLive)
        );

      case "tavily":
        return Layer.die(
          new Error(
            'Tavily search provider is not yet implemented. Please use "brave" or "exa".'
          )
        );

      case "perplexity":
        return Layer.die(
          new Error(
            'Perplexity search provider is not yet implemented. Please use "brave" or "exa".'
          )
        );

      default: {
        // TypeScript exhaustiveness check
        const _exhaustive: never = config.searchProvider;
        return Layer.die(new Error(`Unknown search provider: ${_exhaustive}`));
      }
    }
  })
);
// Type: Layer<WebSearchService, never, ConfigService>
// Only ConfigService is required - provider selection is internal!
