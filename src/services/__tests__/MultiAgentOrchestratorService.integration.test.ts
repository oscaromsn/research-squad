/**
 * Effect-based Integration Tests for MultiAgentOrchestratorService
 *
 * Tests the complete research pipeline using Effect's testing framework
 * with in-memory test doubles for all dependencies.
 *
 * Note: These tests use test doubles (TestAppLayer) and should complete within
 * the default 10s timeout. If you add tests with real API calls, use per-test
 * timeouts:
 *
 * @example
 * ```ts
 * it.effect("slow API test", () => Effect.gen(function* () {
 *   // test logic
 * }), { timeout: 60000 }) // 60s timeout for this specific test
 * ```
 */

import { assert, describe, it } from "@effect/vitest";
import { Cause, Effect, Exit, Option } from "effect";
import { OrchestrationError } from "../../domain/errors.js";
import { MultiAgentOrchestratorService } from "../MultiAgentOrchestratorService.js";
import { TestAppLayer } from "./TestDoubles.js";

// ============================================================================
// SIMPLE QUERY WORKFLOWS
// ============================================================================

describe("MultiAgentOrchestrator - Simple Queries", () => {
  it.effect("should handle conversational queries without full research", () =>
    Effect.gen(function* () {
      const orchestrator = yield* MultiAgentOrchestratorService;

      const session = yield* orchestrator.processQuery(
        "Hello, how are you?",
        "Casual greeting"
      );

      // Verify session completed
      assert.strictEqual(session.status, "completed");
      assert.strictEqual(session.query, "Hello, how are you?");
      assert.isDefined(session.synthesizedResult);

      // Simple queries should not trigger full research
      assert.isDefined(session.synthesizedResult?.answer);
      assert.include(
        session.synthesizedResult.answer.toLowerCase(),
        "conversational"
      );

      // No agents should be spawned
      assert.strictEqual(session.agentFindings.length, 0);
      assert.isDefined(session.sessionId);
      assert.isDefined(session.createdAt);
      assert.isDefined(session.updatedAt);
    }).pipe(Effect.provide(TestAppLayer))
  );

  it.effect("should handle simple factual queries appropriately", () =>
    Effect.gen(function* () {
      const orchestrator = yield* MultiAgentOrchestratorService;

      const session = yield* orchestrator.processQuery(
        "What is the capital of France?",
        "Basic geography question"
      );

      assert.strictEqual(session.status, "completed");
      assert.isDefined(session.synthesizedResult);

      // Should indicate simplicity
      const answer = session.synthesizedResult.answer.toLowerCase();
      assert.isTrue(
        answer.includes("simple") || answer.includes("conversational")
      );
    }).pipe(Effect.provide(TestAppLayer))
  );
});

// ============================================================================
// STRAIGHTFORWARD RESEARCH WORKFLOWS
// ============================================================================

describe("MultiAgentOrchestrator - Straightforward Research", () => {
  it.effect("should conduct focused research for straightforward queries", () =>
    Effect.gen(function* () {
      const orchestrator = yield* MultiAgentOrchestratorService;

      const session = yield* orchestrator.processQuery(
        "What are the main features of TypeScript 5.0?",
        "Developer looking for specific version information"
      );

      // Verify session completed successfully
      assert.strictEqual(session.status, "completed");
      assert.strictEqual(
        session.query,
        "What are the main features of TypeScript 5.0?"
      );

      // Verify strategy was created
      assert.isDefined(session.strategy);
      assert.strictEqual(session.strategy.query_type, "straightforward");
      assert.strictEqual(session.strategy.subagent_count, 1);

      // Verify agent execution
      assert.strictEqual(session.agentFindings.length, 1);
      const agent = session.agentFindings[0];
      assert.isDefined(agent);

      assert.isDefined(agent.agent_name);
      assert.isDefined(agent.summary);
      assert.isTrue(agent.summary.length > 50);
      assert.isTrue(agent.tool_calls.length > 0);
      assert.strictEqual(agent.status, "completed");

      // Verify final report
      assert.isDefined(session.synthesizedResult);
      assert.isDefined(session.synthesizedResult.answer);
      assert.isTrue(session.synthesizedResult.answer.length > 200);

      // Verify session metadata
      assert.isDefined(session.sessionId);
      assert.isDefined(session.createdAt);
      assert.isDefined(session.updatedAt);
      assert.isTrue(
        session.updatedAt.epochMillis >= session.createdAt.epochMillis
      );
    }).pipe(Effect.provide(TestAppLayer))
  );
});

// ============================================================================
// BREADTH-FIRST RESEARCH WORKFLOWS (PARALLEL AGENTS)
// ============================================================================

describe("MultiAgentOrchestrator - Breadth-First Research", () => {
  it.effect("should conduct parallel research for breadth-first queries", () =>
    Effect.gen(function* () {
      const orchestrator = yield* MultiAgentOrchestratorService;

      const session = yield* orchestrator.processQuery(
        "What are pros and cons of remote work?",
        "Simple comparison query",
        { maxParallelSubagents: 2 } // Limit agents for faster testing
      );

      // Verify completion
      assert.strictEqual(session.status, "completed");

      // Verify strategy executed
      assert.isDefined(session.strategy);
      assert.isTrue(session.strategy.subagent_count >= 1);
      assert.isTrue(session.strategy.subagent_count <= 2); // Respects maxParallelSubagents

      // Verify agents executed
      assert.isTrue(session.agentFindings.length >= 1);
      assert.strictEqual(
        session.agentFindings.length,
        session.strategy.subagent_count
      );

      // Verify final report exists
      assert.isDefined(session.synthesizedResult);
      const report = session.synthesizedResult.answer;
      assert.isTrue(report.length > 100); // Has meaningful content
    }).pipe(Effect.provide(TestAppLayer))
  );
});

// ============================================================================
// ERROR HANDLING AND RECOVERY
// ============================================================================

describe("MultiAgentOrchestrator - Error Handling", () => {
  it.effect("should handle empty queries gracefully", () =>
    Effect.gen(function* () {
      const orchestrator = yield* MultiAgentOrchestratorService;

      // Empty query should fail with OrchestrationError
      const exit = yield* Effect.exit(
        orchestrator.processQuery("", "Empty query test")
      );

      // Verify it failed
      assert.isTrue(Exit.isFailure(exit));

      if (Exit.isFailure(exit)) {
        const failure = Cause.failureOption(exit.cause);
        assert.isTrue(Option.isSome(failure));

        if (Option.isSome(failure)) {
          const error = failure.value;
          // Should be an OrchestrationError
          assert.isTrue(error instanceof OrchestrationError);
        }
      }
    }).pipe(Effect.provide(TestAppLayer))
  );

  it.effect("should complete even with partial agent failures", () =>
    Effect.gen(function* () {
      const orchestrator = yield* MultiAgentOrchestratorService;

      // Query that might trigger multiple agents
      const session = yield* orchestrator.processQuery(
        "What are the latest trends in blockchain technology?",
        "Technology research with potential failures",
        { maxParallelSubagents: 3 } // Limit for faster testing
      );

      // Should still complete successfully
      assert.strictEqual(session.status, "completed");
      assert.isDefined(session.synthesizedResult);

      // Even if some agents fail, should produce results
      const successfulAgents = session.agentFindings.filter(
        (a) => a.status === "completed"
      );
      const failedAgents = session.agentFindings.filter(
        (a) => a.status === "failed"
      );

      // At least some agents should succeed
      assert.isTrue(successfulAgents.length > 0);

      // Final report should still be generated
      assert.isDefined(session.synthesizedResult.answer);
      assert.isTrue(session.synthesizedResult.answer.length > 100);

      // Limitations should be noted if there were failures
      if (failedAgents.length > 0) {
        assert.isTrue(session.synthesizedResult.limitations.length > 0);
      }
    }).pipe(Effect.provide(TestAppLayer))
  );
});

// ============================================================================
// SESSION MANAGEMENT
// ============================================================================

describe("MultiAgentOrchestrator - Session Management", () => {
  it.effect("should properly track session metadata", () =>
    Effect.gen(function* () {
      const orchestrator = yield* MultiAgentOrchestratorService;

      const session = yield* orchestrator.processQuery(
        "Explain quantum computing basics",
        "Educational content",
        { maxParallelSubagents: 3 } // Single agent for faster testing
      );

      // Verify session ID is unique and properly formatted
      assert.isDefined(session.sessionId);
      assert.isTrue((session.sessionId as string).length > 10);

      // Verify query stored correctly
      assert.strictEqual(session.query, "Explain quantum computing basics");

      // Verify timestamps
      assert.isDefined(session.createdAt);
      assert.isDefined(session.updatedAt);
      assert.isTrue(
        session.updatedAt.epochMillis >= session.createdAt.epochMillis
      );

      // Verify status progression
      assert.strictEqual(session.status, "completed");

      // Verify confidence level is in valid range
      const confidence = session.synthesizedResult?.confidence_level;
      if (confidence !== undefined) {
        assert.isTrue(confidence >= 0 && confidence <= 1);
      }
    }).pipe(Effect.provide(TestAppLayer))
  );

  it.effect("should generate unique session IDs for concurrent requests", () =>
    Effect.gen(function* () {
      const orchestrator = yield* MultiAgentOrchestratorService;

      const query = "Test query for session uniqueness";
      const context = "Testing session management";

      // Execute two queries in parallel
      const [session1, session2] = yield* Effect.all(
        [
          orchestrator.processQuery(query, context),
          orchestrator.processQuery(query, context),
        ],
        { concurrency: 2 }
      );

      // Session IDs must be unique
      assert.notStrictEqual(session1.sessionId, session2.sessionId);

      // Timestamps should be different (or at least very close)
      assert.isDefined(session1.createdAt);
      assert.isDefined(session2.createdAt);

      // Both should complete successfully
      assert.strictEqual(session1.status, "completed");
      assert.strictEqual(session2.status, "completed");
    }).pipe(Effect.provide(TestAppLayer))
  );
});

// ============================================================================
// CONFIGURATION OPTIONS
// ============================================================================

describe("MultiAgentOrchestrator - Configuration", () => {
  it.effect("should respect maxParallelSubagents configuration", () =>
    Effect.gen(function* () {
      const orchestrator = yield* MultiAgentOrchestratorService;

      const maxAgents = 2;
      const session = yield* orchestrator.processQuery(
        "Compare education systems across 5 different countries",
        "International education comparison",
        { maxParallelSubagents: maxAgents }
      );

      // Strategy should respect the limit
      assert.isDefined(session.strategy);
      assert.isTrue(session.strategy.subagent_count <= maxAgents);

      // Actual agent execution should also respect limit
      assert.isTrue(session.agentFindings.length <= maxAgents);

      // Should still complete successfully
      assert.strictEqual(session.status, "completed");
    }).pipe(Effect.provide(TestAppLayer))
  );
});

// ============================================================================
// QUALITY VALIDATION
// ============================================================================

describe("MultiAgentOrchestrator - Quality Validation", () => {
  it.effect("should produce well-structured research outputs", () =>
    Effect.gen(function* () {
      const orchestrator = yield* MultiAgentOrchestratorService;

      const session = yield* orchestrator.processQuery(
        "What are the environmental benefits and challenges of electric vehicles?",
        "Balanced environmental analysis",
        { maxParallelSubagents: 3 } // Limit for faster testing
      );

      assert.strictEqual(session.status, "completed");
      assert.isDefined(session.synthesizedResult);

      const report = session.synthesizedResult.answer;

      // Quality checks - structural validation
      assert.isTrue(report.length > 300, "Report should be substantive");

      // Should contain balanced analysis
      const lowerReport = report.toLowerCase();
      assert.include(lowerReport, "benefit");
      assert.include(lowerReport, "challenge");
      assert.include(lowerReport, "electric vehicle");

      // Structural completeness - validate required sections exist
      const hasTitle = report.includes("# Research Report");
      const hasSummary = report.includes("## Summary");
      const hasKeyFindings = report.includes("## Key Findings");
      const hasSources = report.includes("## Sources");
      const hasConclusion = report.includes("## Conclusion");

      assert.isTrue(hasTitle, "Report should have a title");
      assert.isTrue(hasSummary, "Report should have a Summary section");
      assert.isTrue(
        hasKeyFindings,
        "Report should have a Key Findings section"
      );
      assert.isTrue(hasSources, "Report should have a Sources section");
      assert.isTrue(hasConclusion, "Report should have a Conclusion section");

      // Validate sections have content (not just headers)
      const summaryMatch = report.match(/## Summary\s+([\s\S]+?)##/);
      assert.isTrue(
        summaryMatch !== null &&
          summaryMatch[1] !== undefined &&
          summaryMatch[1].trim().length > 20,
        "Summary section should have substantial content"
      );

      // Validate findings are integrated into report
      const keyFindingsMatch = report.match(/## Key Findings\s+([\s\S]+?)##/);
      assert.isTrue(
        keyFindingsMatch?.[1]?.includes("1."),
        "Key Findings should contain numbered findings"
      );

      // Agent performance validation
      const completedAgents = session.agentFindings.filter(
        (a) => a.status === "completed"
      );
      const successRate = completedAgents.length / session.agentFindings.length;

      // Should have >50% success rate
      assert.isTrue(successRate > 0.5);
    }).pipe(Effect.provide(TestAppLayer))
  );

  it.effect("should include key findings and methodology notes", () =>
    Effect.gen(function* () {
      const orchestrator = yield* MultiAgentOrchestratorService;

      const session = yield* orchestrator.processQuery(
        "Analyze the impact of remote work on productivity",
        "Workplace trends research",
        { maxParallelSubagents: 3 } // Limit for faster testing
      );

      assert.strictEqual(session.status, "completed");
      assert.isDefined(session.synthesizedResult);

      // Should have key findings
      assert.isDefined(session.synthesizedResult.key_findings);
      assert.isTrue(session.synthesizedResult.key_findings.length > 0);

      // Should have methodology notes
      assert.isDefined(session.synthesizedResult.methodology_notes);
      assert.isTrue(session.synthesizedResult.methodology_notes.length > 0);

      // Should have limitations documented
      assert.isDefined(session.synthesizedResult.limitations);
      assert.isTrue(session.synthesizedResult.limitations.length > 0);

      // Confidence level should be set
      assert.isDefined(session.synthesizedResult.confidence_level);
      assert.isTrue(
        session.synthesizedResult.confidence_level >= 0 &&
          session.synthesizedResult.confidence_level <= 1
      );
    }).pipe(Effect.provide(TestAppLayer))
  );
});
