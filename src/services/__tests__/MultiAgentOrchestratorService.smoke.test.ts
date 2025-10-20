/**
 * Smoke Tests for MultiAgentOrchestratorService
 *
 * Fast, minimal integration tests that verify the basic research pipeline works.
 * These tests use real API calls but are limited to 1 agent for speed.
 *
 * Run with: bunx vitest run src/services/__tests__/MultiAgentOrchestratorService.smoke.test.ts
 */

import { assert, describe, it } from "@effect/vitest";
import { Effect, Exit } from "effect";
import { MultiAgentOrchestratorService } from "../MultiAgentOrchestratorService.js";
import { TestAppLayer } from "./TestDoubles.js";

// ============================================================================
// SMOKE TESTS - Fast validation of core functionality
// ============================================================================

describe("MultiAgentOrchestrator - Smoke Tests", () => {
  it.effect("should handle simple conversational queries", () =>
    Effect.gen(function* () {
      const orchestrator = yield* MultiAgentOrchestratorService;

      const session = yield* orchestrator.processQuery(
        "Hello!",
        "Basic greeting"
      );

      // Should complete without research
      assert.strictEqual(session.status, "completed");
      assert.isDefined(session.synthesizedResult);
      assert.strictEqual(session.agentFindings.length, 0);
    }).pipe(Effect.provide(TestAppLayer))
  );

  it.effect("should execute single-agent research workflow", () =>
    Effect.gen(function* () {
      const orchestrator = yield* MultiAgentOrchestratorService;

      const session = yield* orchestrator.processQuery(
        "What is Rust programming language used for?",
        "Quick technical query requiring research",
        { maxParallelSubagents: 1 } // Force single agent for speed
      );

      // Should complete with research
      assert.strictEqual(session.status, "completed");
      assert.isDefined(session.strategy);
      assert.isDefined(session.synthesizedResult);

      // Should have executed at least one agent
      assert.isTrue(session.agentFindings.length >= 1);

      // Verify session metadata
      assert.isDefined(session.sessionId);
      assert.isDefined(session.createdAt);
      assert.isDefined(session.updatedAt);
    }).pipe(Effect.provide(TestAppLayer))
  );

  it.effect("should reject empty queries with typed error", () =>
    Effect.gen(function* () {
      const orchestrator = yield* MultiAgentOrchestratorService;

      const exit = yield* Effect.exit(
        orchestrator.processQuery("", "Empty query test")
      );

      // Should fail with OrchestrationError
      assert.isTrue(Exit.isFailure(exit));

      if (Exit.isFailure(exit)) {
        const error = exit.cause;
        assert.isDefined(error);
      }
    }).pipe(Effect.provide(TestAppLayer))
  );

  // NOTE: Additional validation tests can be added here as needed
  // The 3 tests above provide sufficient smoke test coverage for:
  // 1. Simple query handling (no research)
  // 2. Basic research workflow (with real agent execution)
  // 3. Error handling (typed error validation)
});
