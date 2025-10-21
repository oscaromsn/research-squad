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
import { ConfigService } from "../services/ConfigService.js";
import { MultiAgentOrchestratorService } from "../services/MultiAgentOrchestratorService.js";
import { SessionManagerService } from "../services/SessionManagerService.js";
import { ToolRouterService } from "../services/ToolRouterService.js";
import { WebFetchService } from "../services/WebFetchService.js";
import { WebSearchService } from "../services/WebSearchService.js";

// ============================================================================
// INDIVIDUAL SERVICE LAYERS
// ============================================================================

/**
 * Configuration layer - Application settings and secrets
 * Must be provided first as other services depend on it
 */
const ConfigLayer = ConfigService.Default;

/**
 * Web services layer - External HTTP-based tools
 * WebSearchService depends on ConfigService for API keys
 */
const WebServicesLayer = Layer.mergeAll(
  WebSearchService.Default,
  WebFetchService.Default
);

/**
 * Tool routing layer - Depends on web services
 * ToolRouter dispatches to WebSearch and WebFetch
 */
const ToolRoutingLayer = ToolRouterService.Default;

/**
 * Session management layer - Independent state management
 * Uses Ref for concurrent-safe state
 */
const SessionLayer = SessionManagerService.Default;

/**
 * BAML client layer - LLM function calling
 * Independent service wrapping BAML SDK
 */
const BamlLayer = BamlClientService.Default;

/**
 * Infrastructure layer - Observability and metrics
 * Independent cross-cutting concerns for production monitoring
 */
const InfrastructureLayer = MetricsService.Default;

/**
 * Orchestration layer - Depends on all other services
 * This is the top-level service that coordinates research
 */
const OrchestrationLayer = MultiAgentOrchestratorService.Default;

// ============================================================================
// MAIN APPLICATION LAYER
// ============================================================================

/**
 * MainLayer - Complete application dependency graph
 *
 * Composes all services in the correct dependency order:
 * 1. Config (no dependencies - loaded from environment)
 * 2. WebServices (depends on Config for API keys)
 * 3. ToolRouting (depends on WebServices)
 * 4. Session (no dependencies)
 * 5. BAML (no dependencies)
 * 6. Infrastructure (no dependencies - observability/metrics)
 * 7. Orchestration (depends on ToolRouting, Session, BAML)
 *
 * This layer should be provided ONCE at the application entry point.
 */
export const MainLayer = Layer.mergeAll(
  ConfigLayer,
  WebServicesLayer,
  ToolRoutingLayer,
  SessionLayer,
  BamlLayer,
  InfrastructureLayer,
  OrchestrationLayer
);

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
  | WebSearchService
  | WebFetchService
  | MetricsService;
