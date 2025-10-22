/**
 * Main Application Layer - Single point of dependency composition
 *
 * This layer composes all service dependencies for the research-squad application.
 * Following Effect best practices, we compose layers once and provide them
 * at the application's entry point.
 *
 * **Pattern:**
 * ```typescript
 * const program = Effect.gen(function* () {
 *   const orchestrator = yield* MultiAgentOrchestratorService;
 *   return yield* orchestrator.processQuery(query, context);
 * });
 *
 * // Single Effect.provide at the edge
 * const result = await Effect.runPromise(
 *   program.pipe(Effect.provide(MainLayer))
 * );
 * ```
 *
 * **Why This Matters:**
 * - Ensures all services are memoized (created once)
 * - Prevents accidental multiple scopes
 * - Makes dependency graph explicit
 * - Enables easy testing with different layers
 */

import { Layer } from "effect";
import { MetricsService } from "../infrastructure/metrics.js";
import { BamlClientService } from "../services/BamlClientService.js";
import { BraveSearchServiceLive } from "../services/BraveSearchService.js";
import { ConfigService } from "../services/ConfigService.js";
import { ExaSearchServiceLive } from "../services/ExaSearchService.js";
import { MultiAgentOrchestratorService } from "../services/MultiAgentOrchestratorService.js";
import { SessionManagerService } from "../services/SessionManagerService.js";
import { ToolRouterService } from "../services/ToolRouterService.js";
import { WebFetchService } from "../services/WebFetchService.js";
import {
  type IWebSearchService,
  WebSearchServiceLive,
} from "../services/WebSearchService.js";

// ============================================================================
// MAIN APPLICATION LAYER
// ============================================================================

/**
 * MainLayer - Hierarchical Composition Pattern (Centralized Dependency Wiring)
 *
 * This layer implements the recommended Effect-TS pattern for dependency composition:
 * - All dependencies are EXPLICIT in service type signatures
 * - Dependency wiring happens HERE at the composition root
 * - The dependency graph is clear and visible
 *
 * **Architecture Benefits:**
 * 1. Explicit Dependency Graph - The entire application architecture is visible here
 * 2. Maximum Testability - Easy to create test layers with different dependencies
 * 3. Type Safety - Compiler catches missing dependencies at the composition root
 * 4. Architectural Alignment - Follows Dependency Inversion and Hexagonal Architecture
 * 5. Easier Debugging - Dependency errors appear here, not hidden in service files
 *
 * **Dependency Graph:**
 * ```
 * FoundationLayer (no deps)
 *   ├─ ConfigService
 *   ├─ WebFetchService
 *   ├─ SessionManagerService
 *   ├─ BamlClientService
 *   └─ MetricsService
 *
 * SearchProvidersLayer (needs Config)
 *   ├─ BraveSearchService
 *   └─ ExaSearchService
 *
 * WebSearchLayer (needs Config + Brave + Exa)
 *   └─ WebSearchService (selects provider based on config)
 *
 * ToolingLayer (needs WebSearch + WebFetch)
 *   └─ ToolRouterService
 *
 * CoreAppLayer (needs Tooling + Session + Baml)
 *   └─ MultiAgentOrchestratorService
 * ```
 *
 * This layer should be provided ONCE at the application entry point.
 */

// 1. Foundation Layer - Services with no dependencies
const FoundationLayer = Layer.mergeAll(
  ConfigService.Default,
  WebFetchService.Default,
  SessionManagerService.Default,
  BamlClientService.Default,
  MetricsService.Default
);

// 2. Search Providers Layer - Depends on ConfigService
// Both Brave and Exa need ConfigService to read API keys
const SearchProvidersLayer = Layer.mergeAll(
  BraveSearchServiceLive,
  ExaSearchServiceLive
).pipe(
  Layer.provideMerge(FoundationLayer) // Provide AND merge ConfigService into output
);

// 3. WebSearch Layer - Depends on Config + BraveSearchService + ExaSearchService
// WebSearchService selects which provider to use based on configuration
const WebSearchLayer = WebSearchServiceLive.pipe(
  Layer.provideMerge(SearchProvidersLayer) // Satisfies all WebSearchService dependencies
);

// 4. Tooling Layer - Depends on WebSearchService + WebFetchService
// ToolRouterService routes tool calls to the appropriate service
const ToolingLayer = ToolRouterService.Default.pipe(
  Layer.provideMerge(WebFetchService.Default),
  Layer.provideMerge(WebSearchLayer)
);

// 5. Core Application Layer - Depends on Tooling + Session + Baml
// MultiAgentOrchestrator coordinates all the services
const CoreAppLayer = MultiAgentOrchestratorService.Default.pipe(
  Layer.provideMerge(SessionManagerService.Default),
  Layer.provideMerge(BamlClientService.Default),
  Layer.provideMerge(ToolingLayer)
);

// 6. Final MainLayer - Merge core app with infrastructure services
export const MainLayer = Layer.mergeAll(CoreAppLayer, MetricsService.Default);

// Final type: Layer<AllServices, never, never>
//                                      ^^^^^ All requirements satisfied

// ============================================================================
// TEST LAYER (for reference - actual test layer is in __tests__)
// ============================================================================

/**
 * TestLayer - Example of how to create test-specific layers
 *
 * In tests, import TestAppLayer from services/__tests__/TestDoubles.ts
 * which provides in-memory fakes instead of real implementations.
 *
 * @example
 * ```typescript
 * import { TestAppLayer } from "../services/__tests__/TestDoubles";
 *
 * it.effect("should process query", () =>
 *   Effect.gen(function* () {
 *     const orchestrator = yield* MultiAgentOrchestratorService;
 *     const result = yield* orchestrator.processQuery("test", "");
 *     assert.isDefined(result);
 *   }).pipe(Effect.provide(TestAppLayer))
 * );
 * ```
 */

// ============================================================================
// TYPE EXPORTS
// ============================================================================

/**
 * Type representing the complete application environment
 * Useful for type-checking programs that need specific services
 *
 * Note: WebSearchService is provided by WebSearchServiceProvider,
 * which automatically selects the implementation (Brave, Exa, etc.)
 * based on the SEARCH_PROVIDER environment variable.
 *
 * @example
 * ```typescript
 * function myProgram(): Effect.Effect<string, never, AppServices> {
 *   return Effect.gen(function* () {
 *     const orchestrator = yield* MultiAgentOrchestratorService;
 *     // ...
 *   });
 * }
 * ```
 */
export type AppServices =
  | ConfigService
  | MultiAgentOrchestratorService
  | BamlClientService
  | SessionManagerService
  | ToolRouterService
  | IWebSearchService
  | WebFetchService
  | MetricsService;
