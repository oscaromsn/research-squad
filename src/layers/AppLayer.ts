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

import { NodeFileSystem, NodePath } from "@effect/platform-node";
import { Layer } from "effect";
import { MetricsService } from "../infrastructure/metrics.js";
import { ResearchLogService } from "../infrastructure/ResearchLogService.js";
import { BamlClientService } from "../services/BamlClientService.js";
import { ConfigService } from "../services/ConfigService.js";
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
 * MainLayer - Simplified Hierarchical Composition with True Lazy Initialization
 *
 * This layer implements the recommended Effect-TS pattern for dependency composition
 * with **true lazy initialization** using `Layer.unwrapEffect`.
 *
 * **Key Architectural Improvements:**
 * 1. ✅ WebSearchServiceLive uses Layer.unwrapEffect for dynamic provider selection
 * 2. ✅ Only the configured search provider initializes (not all providers)
 * 3. ✅ Simplified composition - no redundant SearchProvidersLayer
 * 4. ✅ Clear, explicit dependency graph
 * 5. ✅ All dependencies satisfied at composition root (type-safe)
 *
 * **Dependency Graph:**
 * ```
 * FoundationLayer (no dependencies)
 *   ├─ ConfigService
 *   ├─ WebFetchService
 *   ├─ SessionManagerService
 *   ├─ BamlClientService
 *   └─ MetricsService
 *
 * WebSearchServiceLive (needs ConfigService, selects provider dynamically)
 *   └─ Provides WebSearchService via Layer.unwrapEffect
 *   └─ Internally constructs ONLY the selected provider's layer
 *
 * ToolingLayer (needs WebSearchService + WebFetchService)
 *   └─ ToolRouterService (routes tool calls)
 *
 * CoreAppLayer (needs Tooling + Session + Baml + Metrics)
 *   └─ MultiAgentOrchestrator (coordinates all services)
 * ```
 *
 * **Critical Pattern:**
 * This layer should be provided ONCE at the application entry point.
 * Multiple `Effect.provide` calls break memoization and create separate scopes.
 */

// 0. Platform Layer - Core platform services (FileSystem, Path) from @effect/platform-node
const PlatformLayer = Layer.mergeAll(NodeFileSystem.layer, NodePath.layer);

// 1. Foundation Layer - Services with explicit dependency provisioning
// SessionManager depends on ResearchLogService for logging.
// ResearchLogService depends on FileSystem and Path from platform layer.
const SessionLayer = SessionManagerService.Default.pipe(
  Layer.provideMerge(ResearchLogService.Default),
  Layer.provide(PlatformLayer)
);

const FoundationLayer = Layer.mergeAll(
  ConfigService.Default,
  WebFetchService.Default,
  SessionLayer,
  BamlClientService.Default,
  MetricsService.Default
);

// 2. Tooling Layer - WebSearchService + ToolRouterService
// WebSearchServiceLive internally handles dynamic provider selection using Layer.unwrapEffect
// It only requires ConfigService, which is provided by FoundationLayer
const ToolingLayer = ToolRouterService.Default.pipe(
  Layer.provideMerge(WebSearchServiceLive),
  Layer.provideMerge(FoundationLayer)
);

// 3. Core Application Layer - MultiAgentOrchestrator with all dependencies
const CoreAppLayer = MultiAgentOrchestratorService.Default.pipe(
  Layer.provideMerge(ToolingLayer)
);

// 4. Final MainLayer - Complete application layer composition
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
  | MetricsService
  | ResearchLogService;
