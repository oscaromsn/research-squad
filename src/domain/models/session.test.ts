import { assert, it } from "@effect/vitest";
import { Effect, Exit, Schema } from "effect";
import { describe } from "vitest";
import * as Session from "./session.js";

// ============================================================================
// SESSION ID TESTS
// ============================================================================

describe("SessionId Schema", () => {
  it.effect("accepts valid UUID", () =>
    Effect.gen(function* () {
      const validUuid = "550e8400-e29b-41d4-a716-446655440000";
      const sessionId = yield* Schema.decodeUnknown(Session.SessionId)(
        validUuid
      );

      // SessionId is a branded type, so we can't directly compare
      // but we can verify it was successfully parsed
      assert.isDefined(sessionId);
    })
  );

  it.effect("rejects invalid UUID format", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(Session.SessionId)("not-a-uuid")
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );

  it.effect("rejects non-UUID strings", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(Session.SessionId)(
          "12345678-1234-1234-1234-12345678901g"
        )
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );
});

// ============================================================================
// SESSION STATUS TESTS
// ============================================================================

describe("SessionStatus Schema", () => {
  it.effect("accepts all valid session statuses", () =>
    Effect.gen(function* () {
      const statuses = [
        "initializing",
        "planning",
        "executing",
        "synthesizing",
        "completed",
        "failed",
      ] as const;

      for (const status of statuses) {
        const result = yield* Schema.decodeUnknown(Session.SessionStatus)(
          status
        );
        assert.strictEqual(result, status);
      }
    })
  );

  it.effect("rejects invalid session status", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(Session.SessionStatus)("unknown_status")
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );
});

// ============================================================================
// STATE MACHINE TESTS
// ============================================================================

describe("State Machine Validation", () => {
  it("validates correct state transitions", () => {
    assert.isTrue(Session.canTransitionTo("initializing", "planning"));
    assert.isTrue(Session.canTransitionTo("planning", "executing"));
    assert.isTrue(Session.canTransitionTo("executing", "synthesizing"));
    assert.isTrue(Session.canTransitionTo("synthesizing", "completed"));
  });

  it("allows transition to failed from any non-terminal state", () => {
    assert.isTrue(Session.canTransitionTo("initializing", "failed"));
    assert.isTrue(Session.canTransitionTo("planning", "failed"));
    assert.isTrue(Session.canTransitionTo("executing", "failed"));
    assert.isTrue(Session.canTransitionTo("synthesizing", "failed"));
  });

  it("rejects invalid state transitions", () => {
    assert.isFalse(Session.canTransitionTo("initializing", "executing"));
    assert.isFalse(Session.canTransitionTo("planning", "synthesizing"));
    assert.isFalse(Session.canTransitionTo("executing", "planning"));
  });

  it("prevents transitions from terminal states", () => {
    assert.isFalse(Session.canTransitionTo("completed", "planning"));
    assert.isFalse(Session.canTransitionTo("failed", "executing"));
    assert.strictEqual(Session.getValidNextStates("completed").length, 0);
    assert.strictEqual(Session.getValidNextStates("failed").length, 0);
  });

  it("identifies terminal states correctly", () => {
    assert.isTrue(Session.isTerminalState("completed"));
    assert.isTrue(Session.isTerminalState("failed"));
    assert.isFalse(Session.isTerminalState("initializing"));
    assert.isFalse(Session.isTerminalState("planning"));
  });
});

// ============================/================================================
// AGENT FINDING TESTS
// ============================================================================

describe("AgentFinding Schema", () => {
  it.effect("accepts valid agent finding", () =>
    Effect.gen(function* () {
      const finding = yield* Schema.decodeUnknown(Session.AgentFinding)({
        agentName: "Research Subagent 1",
        findings: "Found comprehensive information about Effect-TS framework",
        timestamp: new Date().toISOString(),
        sources: [
          "https://effect.website",
          "https://github.com/Effect-TS/effect",
        ],
        confidence: 0.85,
      });

      assert.strictEqual(finding.agentName, "Research Subagent 1");
      assert.strictEqual(finding.sources.length, 2);
      assert.strictEqual(finding.confidence, 0.85);
    })
  );

  it.effect("enforces confidence range (0-1)", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(Session.AgentFinding)({
          agentName: "Test Agent",
          findings: "Some findings",
          timestamp: new Date().toISOString(),
          sources: [],
          confidence: 1.5, // Too high
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );

  it.effect("rejects empty agent name", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(Session.AgentFinding)({
          agentName: "",
          findings: "Some findings",
          timestamp: new Date().toISOString(),
          sources: [],
          confidence: 0.8,
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );
});

// ============================================================================
// SYNTHESIZED RESULT TESTS
// ============================================================================

describe("SynthesizedResult Schema", () => {
  it.effect("accepts valid synthesized result", () =>
    Effect.gen(function* () {
      const result = yield* Schema.decodeUnknown(Session.SynthesizedResult)({
        answer:
          "Effect is a powerful framework for building robust TypeScript applications",
        key_findings: [
          "Effect provides comprehensive error handling",
          "Effect supports structured concurrency",
          "Effect has excellent type inference",
        ],
        sources_used: [
          "https://effect.website",
          "https://github.com/Effect-TS/effect",
        ],
        confidence_level: 0.9,
        methodology_notes:
          "Used multi-agent parallel research with web search and documentation analysis",
        limitations: [
          "Limited to publicly available documentation",
          "No access to internal Effect team discussions",
        ],
      });

      assert.strictEqual(result.key_findings.length, 3);
      assert.strictEqual(result.confidence_level, 0.9);
      assert.strictEqual(result.limitations.length, 2);
    })
  );

  it.effect("rejects empty answer", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(Session.SynthesizedResult)({
          answer: "",
          key_findings: ["Finding 1"],
          sources_used: ["https://example.com"],
          confidence_level: 0.8,
          methodology_notes: "Test methodology",
          limitations: [],
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );
});

// ============================================================================
// RESEARCH SESSION TESTS
// ============================================================================

describe("ResearchSession Schema", () => {
  it.effect("accepts valid research session with required fields only", () =>
    Effect.gen(function* () {
      const now = new Date().toISOString();
      const session = yield* Schema.decodeUnknown(Session.ResearchSession)({
        sessionId: "550e8400-e29b-41d4-a716-446655440000",
        query: "What is Effect-TS?",
        context: "User is learning about functional programming",
        status: "initializing",
        createdAt: now,
        updatedAt: now,
        agentFindings: [],
      });

      assert.strictEqual(session.query, "What is Effect-TS?");
      assert.strictEqual(session.status, "initializing");
      assert.strictEqual(session.agentFindings.length, 0);
    })
  );

  it.effect("accepts valid research session with all optional fields", () =>
    Effect.gen(function* () {
      const now = new Date().toISOString();
      const session = yield* Schema.decodeUnknown(Session.ResearchSession)({
        sessionId: "550e8400-e29b-41d4-a716-446655440000",
        query: "What is Effect-TS?",
        context: "",
        status: "completed",
        createdAt: now,
        updatedAt: now,
        researchNeed: {
          needs_research: true,
          reasoning: "Requires comprehensive research on Effect-TS framework",
          suggested_clarifications: [],
          estimated_complexity: "straightforward",
          recommended_approach: "Single-agent focused investigation",
          tool_priority: "web_search",
          requires_clarification: false,
          research_command: "Research Effect-TS features and use cases",
        },
        strategy: {
          query_type: "straightforward",
          approach: "single_agent",
          subagent_count: 1,
          methodology: "focused_investigation",
          estimated_time_minutes: 5,
          total_tool_calls: 3,
          expected_sources: 5,
        },
        agentFindings: [],
        synthesizedResult: {
          answer: "Effect is a framework",
          key_findings: ["Finding 1"],
          sources_used: ["https://effect.website"],
          confidence_level: 0.9,
          methodology_notes: "Direct documentation review",
          limitations: [],
        },
        totalDuration: 5000,
        errorMessage: undefined,
      });

      assert.strictEqual(session.status, "completed");
      assert.isDefined(session.synthesizedResult);
      assert.strictEqual(session.totalDuration, 5000);
    })
  );

  it.effect("rejects empty query", () =>
    Effect.gen(function* () {
      const now = new Date().toISOString();
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(Session.ResearchSession)({
          sessionId: "550e8400-e29b-41d4-a716-446655440000",
          query: "",
          context: "",
          status: "initializing",
          createdAt: now,
          updatedAt: now,
          agentFindings: [],
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );
});

// ============================================================================
// HELPER FUNCTION TESTS
// ============================================================================

describe("Helper Functions", () => {
  it.effect("generateSessionId creates valid UUID", () =>
    Effect.gen(function* () {
      const sessionId = yield* Session.generateSessionId();
      const uuidPattern =
        /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
      // Cast to string to test the underlying value
      assert.match(sessionId as string, uuidPattern);
    })
  );

  it.effect("createNewSession creates valid session", () =>
    Effect.gen(function* () {
      const session = yield* Session.createNewSession(
        "Test query",
        "Test context"
      );

      assert.strictEqual(session.query, "Test query");
      assert.strictEqual(session.context, "Test context");
      assert.strictEqual(session.status, "initializing");
      assert.strictEqual(session.agentFindings.length, 0);
    })
  );

  it.effect("isSessionComplete identifies terminal states", () =>
    Effect.gen(function* () {
      const baseSession = yield* Session.createNewSession("Test");

      const completedSession = new Session.ResearchSession({
        ...baseSession,
        status: "completed",
      });
      assert.isTrue(Session.isSessionComplete(completedSession));

      const failedSession = new Session.ResearchSession({
        ...baseSession,
        status: "failed",
      });
      assert.isTrue(Session.isSessionComplete(failedSession));

      const activeSession = new Session.ResearchSession({
        ...baseSession,
        status: "executing",
      });
      assert.isFalse(Session.isSessionComplete(activeSession));
    })
  );

  it("formatSessionDuration formats durations correctly", () => {
    assert.strictEqual(Session.formatSessionDuration(30000), "30s");
    assert.strictEqual(Session.formatSessionDuration(90000), "1m 30s");
    assert.strictEqual(Session.formatSessionDuration(3600000), "1h 0m");
    assert.strictEqual(Session.formatSessionDuration(3750000), "1h 2m");
  });
});
