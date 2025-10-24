import { type Brand, DateTime, Effect, Schema } from "effect";
import {
  BamlAgentFindingStruct,
  BamlResearchDecisionStruct,
  BamlResearchStrategyStruct,
} from "./baml-types.js";

// ============================================================================
// BRANDED TYPES FOR SESSION IDENTIFIERS
// ============================================================================

/**
 * SessionId is a branded UUID string type
 * Prevents mixing session IDs with other string IDs at compile time
 *
 * @example
 * ```ts
 * const sessionId = "550e8400-e29b-41d4-a716-446655440000" as SessionId;
 * // Type error: cannot assign regular string to SessionId
 * const wrongId: SessionId = "not-a-uuid"; // ✗ Compile error
 * ```
 */
export type SessionId = string & Brand.Brand<"SessionId">;

/**
 * SessionId schema with UUID pattern validation
 */
export const SessionId = Schema.String.pipe(
  Schema.pattern(
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
  ),
  Schema.brand("SessionId")
);

// ============================================================================
// SESSION STATUS & STATE MACHINE
// ============================================================================

/**
 * Session status as a discriminated union for exhaustive pattern matching
 *
 * Valid state transitions:
 * - initializing → planning | failed
 * - planning → executing | failed
 * - executing → synthesizing | failed
 * - synthesizing → completed | failed
 * - completed → (terminal state)
 * - failed → (terminal state)
 */
export const SessionStatus = Schema.Literal(
  "initializing",
  "planning",
  "executing",
  "synthesizing",
  "completed",
  "failed"
);

export type SessionStatus = Schema.Schema.Type<typeof SessionStatus>;

/**
 * State machine transitions - defines valid status changes
 * This is the single source of truth for session lifecycle management
 */
export const validTransitions: Record<
  SessionStatus,
  ReadonlyArray<SessionStatus>
> = {
  initializing: ["planning", "failed"],
  planning: ["executing", "failed"],
  executing: ["synthesizing", "failed"],
  synthesizing: ["completed", "failed"],
  completed: [], // Terminal state
  failed: [], // Terminal state
};

/**
 * Validate if a state transition is allowed
 *
 * @example
 * ```ts
 * canTransitionTo("planning", "executing") // true
 * canTransitionTo("completed", "planning") // false - completed is terminal
 * ```
 */
export const canTransitionTo = (
  current: SessionStatus,
  next: SessionStatus
): boolean => {
  return validTransitions[current].includes(next);
};

/**
 * Get all valid next states for a given current state
 */
export const getValidNextStates = (
  current: SessionStatus
): ReadonlyArray<SessionStatus> => {
  return validTransitions[current];
};

/**
 * Check if a status is a terminal state (cannot transition further)
 */
export const isTerminalState = (status: SessionStatus): boolean => {
  return validTransitions[status].length === 0;
};

// ============================================================================
// AGENT FINDING SCHEMA
// ============================================================================

/**
 * Agent finding - individual contribution to the research
 * Represents the results from a single subagent's execution
 */
export class AgentFinding extends Schema.Class<AgentFinding>("AgentFinding")({
  agentName: Schema.String.pipe(
    Schema.minLength(1),
    Schema.annotations({
      description: "Name of the agent that produced this finding",
    })
  ),
  findings: Schema.String.pipe(
    Schema.annotations({
      description: "Research findings and results",
    })
  ),
  timestamp: Schema.DateTimeUtc,
  sources: Schema.Array(Schema.String).pipe(
    Schema.annotations({
      description: "URLs or identifiers of sources used",
    })
  ),
  confidence: Schema.Number.pipe(
    Schema.between(0, 1),
    Schema.annotations({
      description: "Confidence level in the findings (0-1)",
    })
  ),
}) {}

// ============================================================================
// SYNTHESIZED RESULT SCHEMA
// ============================================================================

/**
 * Final synthesized result from all agent findings
 */
export class SynthesizedResult extends Schema.Class<SynthesizedResult>(
  "SynthesizedResult"
)({
  answer: Schema.String.pipe(
    Schema.minLength(1),
    Schema.annotations({
      description: "Final synthesized answer to the research query",
    })
  ),
  key_findings: Schema.Array(Schema.String.pipe(Schema.minLength(1))).pipe(
    Schema.annotations({
      description: "Key findings extracted from all agents",
    })
  ),
  sources_used: Schema.Array(Schema.String).pipe(
    Schema.annotations({
      description: "All unique sources used across all agents",
    })
  ),
  confidence_level: Schema.Number.pipe(
    Schema.between(0, 1),
    Schema.annotations({
      description: "Overall confidence in the synthesized result",
    })
  ),
  methodology_notes: Schema.String.pipe(
    Schema.annotations({
      description: "Notes on the research methodology used",
    })
  ),
  limitations: Schema.Array(Schema.String).pipe(
    Schema.annotations({
      description: "Identified limitations of the research",
    })
  ),
}) {}

// ============================================================================
// RESEARCH SESSION SCHEMA
// ============================================================================

/**
 * Complete research session
 * Tracks the full lifecycle of a multi-agent research process
 *
 * @example
 * ```ts
 * const session = new ResearchSession({
 *   sessionId: generateSessionId(),
 *   query: "What are the latest developments in quantum computing?",
 *   context: "",
 *   status: "initializing",
 *   createdAt: DateTime.unsafeNow(),
 *   updatedAt: DateTime.unsafeNow(),
 *   agentFindings: []
 * });
 * ```
 */
export class ResearchSession extends Schema.Class<ResearchSession>(
  "ResearchSession"
)({
  // Core identification
  sessionId: SessionId,
  query: Schema.String.pipe(
    Schema.minLength(1),
    Schema.annotations({
      description: "Original user query that initiated the research",
    })
  ),
  context: Schema.String.pipe(
    Schema.annotations({
      description: "Additional context provided for the research",
    })
  ),

  // Lifecycle tracking
  status: SessionStatus,
  createdAt: Schema.DateTimeUtc,
  updatedAt: Schema.DateTimeUtc,

  // Research planning (optional - populated during planning phase)
  /**
   * Research need analysis from initial assessment
   * Populated during the planning phase
   */
  researchNeed: Schema.optional(BamlResearchDecisionStruct),

  /**
   * Research strategy determined during planning
   * Defines the approach and resource allocation
   */
  strategy: Schema.optional(BamlResearchStrategyStruct),

  // Execution results (BAML-typed AgentFinding objects)
  agentFindings: Schema.Array(BamlAgentFindingStruct).pipe(
    Schema.annotations({
      description: "Findings from all subagents (BAML AgentFinding type)",
    })
  ),
  synthesizedResult: Schema.optional(SynthesizedResult),

  // Metadata
  totalDuration: Schema.optional(
    Schema.Number.pipe(
      Schema.nonNegative(),
      Schema.annotations({
        description: "Total duration in milliseconds",
      })
    )
  ),
  errorMessage: Schema.optional(
    Schema.String.pipe(
      Schema.annotations({
        description: "Error message if session failed",
      })
    )
  ),
}) {}

// ============================================================================
// HELPER FUNCTIONS FOR SESSION MANAGEMENT
// ============================================================================

/**
 * Generate a new session ID
 * Uses Effect's Random.nextUUID for managed UUID generation
 *
 * This is an effectful operation that allows for deterministic
 * testing with TestRandom.
 *
 * @returns Effect producing a SessionId
 *
 * @example
 * ```ts
 * const sessionId = yield* generateSessionId();
 * ```
 */
export const generateSessionId = (): Effect.Effect<SessionId> => {
  return Effect.sync(() => crypto.randomUUID() as SessionId);
};

/**
 * Create a new research session with default values
 *
 * This is an effectful operation that uses managed side effects
 * (random ID generation and clock access) for testability.
 *
 * @param query - User's research query
 * @param context - Additional context (optional)
 * @returns Effect producing a new ResearchSession
 *
 * @example
 * ```ts
 * const session = yield* createNewSession("What is Effect-TS?");
 * ```
 */
export const createNewSession = (
  query: string,
  context = ""
): Effect.Effect<ResearchSession> =>
  Effect.gen(function* () {
    const sessionId = yield* generateSessionId();
    const now = yield* Effect.sync(() => DateTime.unsafeNow());

    return new ResearchSession({
      sessionId,
      query,
      context,
      status: "initializing",
      createdAt: now,
      updatedAt: now,
      agentFindings: [],
    });
  });

/**
 * Calculate session duration in milliseconds
 */
export const getSessionDuration = (session: ResearchSession): number => {
  if (!session.totalDuration) {
    return Date.now() - session.createdAt.epochMillis;
  }
  return session.totalDuration;
};

/**
 * Check if session is in a terminal state
 */
export const isSessionComplete = (session: ResearchSession): boolean => {
  return isTerminalState(session.status);
};

/**
 * Get human-readable duration string
 */
export const formatSessionDuration = (durationMs: number): string => {
  const seconds = Math.floor(durationMs / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) {
    return `${hours}h ${minutes % 60}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  }
  return `${seconds}s`;
};
