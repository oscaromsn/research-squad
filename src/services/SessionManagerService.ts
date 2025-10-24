import {
  Chunk,
  DateTime,
  Effect,
  HashMap,
  Option,
  Ref,
  Stream,
  SubscriptionRef,
} from "effect";
import type {
  AgentFinding,
  ResearchStrategy,
} from "../../baml_client/types.js";
import { SessionNotFoundError, SessionStateError } from "../domain/errors.js";
import {
  canTransitionTo,
  createNewSession,
  ResearchSession,
  type SessionId,
  type SessionStatus,
  type SynthesizedResult,
} from "../domain/models/session.js";
import { ResearchLogService } from "../infrastructure/ResearchLogService.js";

/**
 * SessionManagerContract - Explicit service interface
 *
 * Defines the complete public API for SessionManagerService.
 * Both production and test implementations must satisfy this contract.
 *
 * **Why This Exists:**
 * - Enforces type-safe test doubles (prevents interface drift)
 * - Serves as living documentation of the service API
 * - Enables compile-time verification of test/prod parity
 * - Follows Interface Segregation Principle (SOLID)
 *
 * @example
 * ```ts
 * const testDouble: SessionManagerContract = {
 *   createSession: (query, context) => Effect.succeed(mockSession),
 *   // ... must implement all methods
 * };
 * ```
 */
export interface SessionManagerContract {
  /**
   * Create a new research session with unique ID
   */
  createSession: (
    query: string,
    context?: string
  ) => Effect.Effect<ResearchSession, never>;

  /**
   * Retrieve session by ID
   */
  getSession: (
    sessionId: SessionId
  ) => Effect.Effect<ResearchSession, SessionNotFoundError>;

  /**
   * Update session status with state machine validation
   */
  updateSessionStatus: (
    sessionId: SessionId,
    newStatus: SessionStatus
  ) => Effect.Effect<ResearchSession, SessionNotFoundError | SessionStateError>;

  /**
   * Update session research strategy during planning phase
   * Strategy is validated through ResearchSession schema during construction
   */
  updateSessionStrategy: (
    sessionId: SessionId,
    strategy: ResearchStrategy
  ) => Effect.Effect<ResearchSession, SessionNotFoundError>;

  /**
   * Add agent finding to session's findings array
   * Finding is validated through ResearchSession schema during construction
   */
  addAgentFinding: (
    sessionId: SessionId,
    finding: AgentFinding
  ) => Effect.Effect<void, SessionNotFoundError>;

  /**
   * Complete session with final results and agent findings
   * Findings are validated through ResearchSession schema during construction
   */
  completeSession: (
    sessionId: SessionId,
    result: SynthesizedResult,
    findings?: ReadonlyArray<AgentFinding>
  ) => Effect.Effect<ResearchSession, SessionNotFoundError>;

  /**
   * Mark session as failed with error message
   */
  failSession: (
    sessionId: SessionId,
    errorMessage: string
  ) => Effect.Effect<ResearchSession, SessionNotFoundError>;

  /**
   * Get all active (non-completed) sessions
   */
  getAllSessions: () => Effect.Effect<ReadonlyArray<ResearchSession>, never>;

  /**
   * Get completed/failed sessions from history
   */
  getSessionHistory: (
    limit?: number
  ) => Effect.Effect<ReadonlyArray<ResearchSession>, never>;

  /**
   * Get aggregate statistics about sessions
   */
  getSessionStats: () => Effect.Effect<
    {
      readonly activeSessions: number;
      readonly completedSessions: number;
      readonly failedSessions: number;
      readonly totalSessions: number;
      readonly averageDuration: number;
    },
    never
  >;

  /**
   * Stream real-time status updates for a session
   */
  getSessionStatusStream: (
    sessionId: SessionId
  ) => Stream.Stream<SessionStatus, SessionNotFoundError>;

  /**
   * Publish per-agent progress events for a session.
   */
  publishAgentProgress: (
    sessionId: SessionId,
    event: AgentProgressEvent
  ) => Effect.Effect<void, SessionNotFoundError>;

  /**
   * Subscribe to per-agent progress events for a session.
   */
  getAgentProgressStream: (
    sessionId: SessionId
  ) => Stream.Stream<AgentProgressEvent, SessionNotFoundError>;
}

export type AgentProgressEvent =
  | { type: "init" }
  | { type: "started"; agentIndex: number; taskName: string }
  | {
      type: "completed";
      agentIndex: number;
      taskName: string;
      sourcesFound: number;
      facts: number;
    }
  | { type: "failed"; agentIndex: number; taskName: string; error: string }
  | { type: "plan_update"; text: string }
  | {
      type: "task_declared";
      agentIndex: number;
      taskName: string;
      expectedOutput?: string;
      keyQuestions?: string[];
    }
  | {
      type: "agent_progress";
      agentIndex: number;
      sourcesFound: number;
      facts: number;
    }
  | {
      type: "tool_call";
      agentIndex: number;
      tool: string;
      summary?: string | undefined;
    };

/**
 * SessionManagerService - Concurrent-safe session lifecycle management
 *
 * Manages research sessions using Effect's Ref for fiber-safe state mutations.
 * Provides session creation, tracking, and state machine validation.
 *
 * **Key Features:**
 * - Ref-based state for concurrent safety
 * - State machine validation for session transitions
 * - Immutable collections (HashMap, Chunk)
 * - Typed error channels for all failure modes
 *
 * @example
 * ```ts
 * Effect.gen(function* () {
 *   const sessionManager = yield* SessionManagerService;
 *
 *   // Create new session
 *   const session = yield* sessionManager.createSession(
 *     "What is Effect-TS?",
 *     "User learning functional programming"
 *   );
 *
 *   // Update session status
 *   const updated = yield* sessionManager.updateSessionStatus(
 *     session.sessionId,
 *     "planning"
 *   );
 * });
 * ```
 */
export class SessionManagerService extends Effect.Service<SessionManagerService>()(
  "app/SessionManagerService",
  {
    effect: Effect.gen(function* () {
      const researchLog = yield* ResearchLogService;
      // Initialize concurrent-safe state with Ref
      const activeSessions = yield* Ref.make(
        HashMap.empty<SessionId, ResearchSession>()
      );
      const sessionHistory = yield* Ref.make(Chunk.empty<ResearchSession>());

      // Reactive status refs for streaming updates per session
      const statusRefs = yield* Ref.make(
        HashMap.empty<
          SessionId,
          SubscriptionRef.SubscriptionRef<SessionStatus>
        >()
      );

      // Reactive per-agent progress events for each session
      const progressRefs = yield* Ref.make(
        HashMap.empty<
          SessionId,
          SubscriptionRef.SubscriptionRef<AgentProgressEvent>
        >()
      );

      yield* Effect.logInfo("SessionManager initialized with Ref-based state");

      // Type assertion: Ensures production implementation matches contract
      const service: SessionManagerContract = {
        /**
         * Create a new research session
         *
         * Generates a unique session ID and initializes a new session
         * in "initializing" status.
         *
         * @param query - Research query from user
         * @param context - Optional context for the research
         * @returns Newly created session
         *
         * @example
         * ```ts
         * const session = yield* sessionManager.createSession(
         *   "Explain quantum computing",
         *   "For a technical audience"
         * );
         * ```
         */
        createSession: (
          query: string,
          context = ""
        ): Effect.Effect<ResearchSession, never> =>
          Effect.gen(function* () {
            const session = yield* createNewSession(query, context);

            yield* Ref.update(activeSessions, (sessions) =>
              HashMap.set(sessions, session.sessionId, session)
            );

            // Initialize status stream for this session
            const statusRef = yield* SubscriptionRef.make<SessionStatus>(
              session.status
            );
            yield* Ref.update(statusRefs, (refs) =>
              HashMap.set(refs, session.sessionId, statusRef)
            );

            // Initialize agent progress stream with an 'init' event
            const progressRef = yield* SubscriptionRef.make<AgentProgressEvent>(
              {
                type: "init",
              }
            );
            yield* Ref.update(progressRefs, (refs) =>
              HashMap.set(refs, session.sessionId, progressRef)
            );

            yield* researchLog.init(
              session.sessionId as string,
              query,
              context.length
            );
            yield* researchLog.append(
              session.sessionId as string,
              `STATUS initializing`
            );
            yield* Effect.logInfo(
              `Session created: ${session.sessionId} - "${query.slice(0, 50)}..."`
            );

            return session;
          }).pipe(
            Effect.withSpan("SessionManagerService.createSession", {
              attributes: { query: query.slice(0, 100) },
            })
          ),

        /**
         * Get a session by ID
         *
         * Retrieves a session from active sessions. Fails with
         * SessionNotFoundError if the session doesn't exist.
         *
         * @param sessionId - Session identifier
         * @returns Session if found
         *
         * @example
         * ```ts
         * const session = yield* sessionManager.getSession(sessionId);
         * ```
         */
        getSession: (
          sessionId: SessionId
        ): Effect.Effect<ResearchSession, SessionNotFoundError> =>
          Effect.gen(function* () {
            const sessions = yield* Ref.get(activeSessions);
            const session = HashMap.get(sessions, sessionId);

            if (Option.isNone(session)) {
              return yield* Effect.fail(
                new SessionNotFoundError({ sessionId: sessionId as string })
              );
            }

            return session.value;
          }).pipe(
            Effect.withSpan("SessionManagerService.getSession", {
              attributes: { sessionId: sessionId as string },
            })
          ),

        /**
         * Update session status with state machine validation
         *
         * Validates that the status transition is allowed before updating.
         * Fails with SessionStateError if transition is invalid.
         *
         * @param sessionId - Session to update
         * @param newStatus - Target status
         * @returns Updated session
         *
         * @example
         * ```ts
         * const updated = yield* sessionManager.updateSessionStatus(
         *   sessionId,
         *   "executing"
         * );
         * ```
         */
        updateSessionStatus: (
          sessionId: SessionId,
          newStatus: SessionStatus
        ): Effect.Effect<
          ResearchSession,
          SessionNotFoundError | SessionStateError
        > =>
          Effect.gen(function* () {
            // Get current sessions
            const sessions = yield* Ref.get(activeSessions);
            const maybeSession = HashMap.get(sessions, sessionId);

            // Check if session exists
            if (Option.isNone(maybeSession)) {
              return yield* Effect.fail(
                new SessionNotFoundError({
                  sessionId: sessionId as string,
                })
              );
            }

            const session = maybeSession.value;

            // Validate state transition
            if (!canTransitionTo(session.status, newStatus)) {
              return yield* Effect.fail(
                new SessionStateError({
                  sessionId: sessionId as string,
                  currentState: session.status,
                  attemptedTransition: newStatus,
                })
              );
            }

            // Create updated session
            const updated = new ResearchSession({
              ...session,
              status: newStatus,
              updatedAt: DateTime.unsafeNow(),
            });

            // Update the ref atomically
            yield* Ref.update(activeSessions, (sessions) =>
              HashMap.set(sessions, sessionId, updated)
            );

            // Publish status to subscribers if present
            const maybeStatusRef = HashMap.get(
              yield* Ref.get(statusRefs),
              sessionId
            );
            if (Option.isSome(maybeStatusRef)) {
              yield* SubscriptionRef.set(maybeStatusRef.value, newStatus);
            }

            yield* researchLog.append(
              sessionId as string,
              `STATUS ${updated.status}`
            );
            yield* Effect.logDebug(
              `Session ${sessionId as string} status: ${updated.status}`
            );

            return updated;
          }).pipe(
            Effect.withSpan("SessionManagerService.updateSessionStatus", {
              attributes: {
                sessionId: sessionId as string,
                newStatus,
              },
            })
          ),

        /**
         * Update session research strategy
         *
         * Updates the strategy field during the planning phase.
         *
         * @param sessionId - Session to update
         * @param strategy - Research strategy from BAML planner
         * @returns Updated session
         */
        updateSessionStrategy: (
          sessionId: SessionId,
          strategy: ResearchStrategy
        ): Effect.Effect<ResearchSession, SessionNotFoundError> =>
          Effect.gen(function* () {
            // Get current sessions
            const sessions = yield* Ref.get(activeSessions);
            const maybeSession = HashMap.get(sessions, sessionId);

            // Check if session exists
            if (Option.isNone(maybeSession)) {
              return yield* Effect.fail(
                new SessionNotFoundError({
                  sessionId: sessionId as string,
                })
              );
            }

            const session = maybeSession.value;

            // Create updated session
            const updated = new ResearchSession({
              ...session,
              strategy,
              updatedAt: DateTime.unsafeNow(),
            });

            // Update the ref atomically
            yield* Ref.update(activeSessions, (sessions) =>
              HashMap.set(sessions, sessionId, updated)
            );

            return updated;
          }).pipe(
            Effect.withSpan("SessionManagerService.updateSessionStrategy", {
              attributes: { sessionId: sessionId as string },
            })
          ),

        /**
         * Add agent finding to session
         *
         * Appends a finding from a subagent to the session's findings array.
         * This is called each time a subagent completes its research task.
         *
         * Uses atomic Ref.modify to prevent race conditions in concurrent scenarios.
         *
         * @param sessionId - Session to update
         * @param finding - Agent finding to add
         *
         * @example
         * ```ts
         * yield* sessionManager.addAgentFinding(sessionId, {
         *   agentName: "Research Agent 1",
         *   findings: "Found comprehensive information...",
         *   timestamp: DateTime.unsafeNow(),
         *   sources: ["https://example.com"],
         *   confidence: 0.85
         * });
         * ```
         */
        addAgentFinding: (
          sessionId: SessionId,
          finding: AgentFinding
        ): Effect.Effect<void, SessionNotFoundError> =>
          Effect.gen(function* () {
            // Use atomic Ref.modify to check and update in a single operation
            const resultEffect = yield* Ref.modify(
              activeSessions,
              (
                sessions
              ): readonly [
                Effect.Effect<void, SessionNotFoundError>,
                HashMap.HashMap<SessionId, ResearchSession>,
              ] => {
                const maybeSession = HashMap.get(sessions, sessionId);

                if (Option.isNone(maybeSession)) {
                  // Return failure effect and unchanged state
                  const error = new SessionNotFoundError({
                    sessionId: sessionId as string,
                  });
                  return [Effect.fail(error), sessions];
                }

                const session = maybeSession.value;
                const updated = new ResearchSession({
                  ...session,
                  agentFindings: [...session.agentFindings, finding],
                  updatedAt: DateTime.unsafeNow(),
                });

                const newSessions = HashMap.set(sessions, sessionId, updated);

                // Return success effect and new state
                // Chain logging with void success
                const successEffect: Effect.Effect<void, SessionNotFoundError> =
                  Effect.logDebug(
                    `Added finding from ${finding.agent_name} to session ${sessionId as string}`
                  ).pipe(Effect.zipRight(Effect.void));

                return [successEffect, newSessions];
              }
            );

            // Execute the effect returned from modify
            yield* resultEffect;
          }).pipe(
            Effect.withSpan("SessionManagerService.addAgentFinding", {
              attributes: {
                sessionId: sessionId as string,
                agentName: finding.agent_name,
              },
            })
          ),

        /**
         * Complete a research session
         *
         * Marks the session as completed with final synthesized results.
         * Moves the session from active to history.
         *
         * @param sessionId - Session to complete
         * @param result - Final synthesized result from all agents
         * @param findings - Optional array of BAML AgentFinding objects
         * @returns Completed session
         */
        completeSession: (
          sessionId: SessionId,
          result: SynthesizedResult,
          findings?: ReadonlyArray<AgentFinding>
        ): Effect.Effect<ResearchSession, SessionNotFoundError> =>
          Effect.gen(function* () {
            // Get the session
            const sessions = yield* Ref.get(activeSessions);
            const maybeSession = HashMap.get(sessions, sessionId);

            // Check if session exists
            if (Option.isNone(maybeSession)) {
              return yield* Effect.fail(
                new SessionNotFoundError({
                  sessionId: sessionId as string,
                })
              );
            }

            const session = maybeSession.value;
            const now = DateTime.unsafeNow();

            // Calculate total duration
            const totalDuration =
              now.epochMillis - session.createdAt.epochMillis;

            // Create completed session
            const completed = new ResearchSession({
              ...session,
              status: "completed",
              synthesizedResult: result,
              agentFindings: findings ?? session.agentFindings,
              totalDuration,
              updatedAt: now,
            });

            // Remove from active sessions
            yield* Ref.update(activeSessions, (sessions) =>
              HashMap.remove(sessions, sessionId)
            );

            // Add to history
            yield* Ref.update(sessionHistory, (history) =>
              Chunk.append(history, completed)
            );

            // Publish terminal status and cleanup statusRef
            const maybeStatusRef = HashMap.get(
              yield* Ref.get(statusRefs),
              sessionId
            );
            if (Option.isSome(maybeStatusRef)) {
              // Ensure terminal status visible
              yield* SubscriptionRef.set(maybeStatusRef.value, "completed");
              // Cleanup
              yield* Ref.update(statusRefs, (refs) =>
                HashMap.remove(refs, sessionId)
              );
            }

            // Log completion
            yield* researchLog.append(
              sessionId as string,
              `SESSION COMPLETED | answerLength=${result.answer.length} keyFindings=${result.key_findings.length} sources=${result.sources_used.length}`
            );
            yield* researchLog.close(sessionId as string);

            // Cleanup progress ref as well
            const maybeProgressRefC = HashMap.get(
              yield* Ref.get(progressRefs),
              sessionId
            );
            if (Option.isSome(maybeProgressRefC)) {
              yield* Ref.update(progressRefs, (refs) =>
                HashMap.remove(refs, sessionId)
              );
            }

            yield* Effect.logInfo(
              `Session completed: ${sessionId as string} - Duration: ${Math.round(totalDuration / 1000)}s`
            );

            return completed;
          }).pipe(
            Effect.withSpan("SessionManagerService.completeSession", {
              attributes: { sessionId: sessionId as string },
            })
          ),

        /**
         * Fail a research session
         *
         * Marks the session as failed with an error message.
         * Moves the session from active to history.
         *
         * @param sessionId - Session that failed
         * @param errorMessage - Error description
         * @returns Failed session
         */
        failSession: (
          sessionId: SessionId,
          errorMessage: string
        ): Effect.Effect<ResearchSession, SessionNotFoundError> =>
          Effect.gen(function* () {
            // Get the session
            const sessions = yield* Ref.get(activeSessions);
            const maybeSession = HashMap.get(sessions, sessionId);

            // Check if session exists
            if (Option.isNone(maybeSession)) {
              return yield* Effect.fail(
                new SessionNotFoundError({
                  sessionId: sessionId as string,
                })
              );
            }

            const session = maybeSession.value;
            const now = DateTime.unsafeNow();

            // Calculate total duration
            const totalDuration =
              now.epochMillis - session.createdAt.epochMillis;

            // Create failed session
            const failed = new ResearchSession({
              ...session,
              status: "failed",
              errorMessage,
              totalDuration,
              updatedAt: now,
            });

            // Remove from active sessions
            yield* Ref.update(activeSessions, (sessions) =>
              HashMap.remove(sessions, sessionId)
            );

            // Add to history
            yield* Ref.update(sessionHistory, (history) =>
              Chunk.append(history, failed)
            );

            // Publish terminal status and cleanup statusRef
            const maybeStatusRef = HashMap.get(
              yield* Ref.get(statusRefs),
              sessionId
            );
            if (Option.isSome(maybeStatusRef)) {
              yield* SubscriptionRef.set(maybeStatusRef.value, "failed");
              yield* Ref.update(statusRefs, (refs) =>
                HashMap.remove(refs, sessionId)
              );
            }

            // Cleanup progress ref as well
            const maybeProgressRefF = HashMap.get(
              yield* Ref.get(progressRefs),
              sessionId
            );
            if (Option.isSome(maybeProgressRefF)) {
              yield* Ref.update(progressRefs, (refs) =>
                HashMap.remove(refs, sessionId)
              );
            }

            yield* researchLog.append(
              sessionId as string,
              `SESSION FAILED | ${errorMessage}`
            );
            yield* researchLog.close(sessionId as string);
            yield* Effect.logWarning(
              `Session failed: ${sessionId as string} - ${errorMessage}`
            );

            return failed;
          }).pipe(
            Effect.withSpan("SessionManagerService.failSession", {
              attributes: {
                sessionId: sessionId as string,
                errorMessage: errorMessage.slice(0, 100),
              },
            })
          ),

        /**
         * Get all active sessions
         *
         * Returns all currently active (non-completed) sessions.
         *
         * @returns Array of active sessions
         */
        getAllSessions: (): Effect.Effect<
          ReadonlyArray<ResearchSession>,
          never
        > =>
          Effect.gen(function* () {
            const sessions = yield* Ref.get(activeSessions);
            return Array.from(HashMap.values(sessions));
          }).pipe(Effect.withSpan("SessionManagerService.getAllSessions")),

        /**
         * Get session history
         *
         * Returns completed and failed sessions from history.
         * Optionally limit to the N most recent sessions.
         *
         * @param limit - Optional limit on number of sessions to return
         * @returns Array of historical sessions
         *
         * @example
         * ```ts
         * // Get last 10 sessions
         * const recent = yield* sessionManager.getSessionHistory(10);
         * ```
         */
        getSessionHistory: (
          limit?: number
        ): Effect.Effect<ReadonlyArray<ResearchSession>, never> =>
          Effect.gen(function* () {
            const history = yield* Ref.get(sessionHistory);
            const historyArray = Chunk.toReadonlyArray(history);

            if (limit !== undefined && limit > 0) {
              // Return the last N sessions
              return historyArray.slice(-limit);
            }

            return historyArray;
          }).pipe(
            Effect.withSpan("SessionManagerService.getSessionHistory", {
              attributes: { limit: limit ?? -1 },
            })
          ),

        /**
         * Get session statistics
         *
         * Returns aggregate statistics about active and historical sessions.
         *
         * @returns Statistics object
         */
        getSessionStats: (): Effect.Effect<
          {
            readonly activeSessions: number;
            readonly completedSessions: number;
            readonly failedSessions: number;
            readonly totalSessions: number;
            readonly averageDuration: number;
          },
          never
        > =>
          Effect.gen(function* () {
            const active = yield* Ref.get(activeSessions);
            const history = yield* Ref.get(sessionHistory);

            const historyArray = Chunk.toReadonlyArray(history);
            const completedSessions = historyArray.filter(
              (s) => s.status === "completed"
            );
            const failedSessions = historyArray.filter(
              (s) => s.status === "failed"
            );

            // Calculate average duration for completed sessions
            const totalDuration = completedSessions.reduce(
              (sum, s) => sum + (s.totalDuration ?? 0),
              0
            );
            const averageDuration =
              completedSessions.length > 0
                ? totalDuration / completedSessions.length / 1000 // Convert to seconds
                : 0;

            return {
              activeSessions: HashMap.size(active),
              completedSessions: completedSessions.length,
              failedSessions: failedSessions.length,
              totalSessions: HashMap.size(active) + historyArray.length,
              averageDuration,
            };
          }).pipe(Effect.withSpan("SessionManagerService.getSessionStats")),

        /**
         * Reactive status stream for a session
         */
        getSessionStatusStream: (
          sessionId: SessionId
        ): Stream.Stream<SessionStatus, SessionNotFoundError> =>
          Stream.unwrap(
            Effect.gen(function* () {
              const maybeStatusRef = HashMap.get(
                yield* Ref.get(statusRefs),
                sessionId
              );
              if (Option.isNone(maybeStatusRef)) {
                return yield* Effect.fail(
                  new SessionNotFoundError({ sessionId: sessionId as string })
                );
              }
              return maybeStatusRef.value.changes;
            })
          ),

        /** Publish an agent progress event */
        publishAgentProgress: (
          sessionId: SessionId,
          event: AgentProgressEvent
        ): Effect.Effect<void, SessionNotFoundError> =>
          Effect.gen(function* () {
            const maybeRef = HashMap.get(
              yield* Ref.get(progressRefs),
              sessionId
            );
            if (Option.isNone(maybeRef)) {
              return yield* Effect.fail(
                new SessionNotFoundError({ sessionId: sessionId as string })
              );
            }
            // persist to log file
            switch (event.type) {
              case "plan_update":
                yield* researchLog.append(
                  sessionId as string,
                  `PLAN ${event.text}`
                );
                break;
              case "task_declared":
                yield* researchLog.append(
                  sessionId as string,
                  `TASK DECLARED | #${event.agentIndex} ${event.taskName} expected="${event.expectedOutput ?? ""}"`
                );
                break;
              case "agent_progress":
                yield* researchLog.append(
                  sessionId as string,
                  `AGENT PROGRESS | #${event.agentIndex} sources=${event.sourcesFound} facts=${event.facts}`
                );
                break;
              case "tool_call":
                yield* researchLog.append(
                  sessionId as string,
                  `TOOL | #${event.agentIndex} ${event.tool} ${event.summary ?? ""}`
                );
                break;
              case "started":
                yield* researchLog.append(
                  sessionId as string,
                  `AGENT STARTED | #${event.agentIndex} ${event.taskName}`
                );
                break;
              case "completed":
                yield* researchLog.append(
                  sessionId as string,
                  `AGENT COMPLETED | #${event.agentIndex} ${event.taskName} sources=${event.sourcesFound} facts=${event.facts}`
                );
                break;
              case "failed":
                yield* researchLog.append(
                  sessionId as string,
                  `AGENT FAILED | #${event.agentIndex} ${event.taskName} error=${event.error}`
                );
                break;
            }
            yield* SubscriptionRef.set(maybeRef.value, event);
          }),

        /** Subscribe to per-agent progress events */
        getAgentProgressStream: (
          sessionId: SessionId
        ): Stream.Stream<AgentProgressEvent, SessionNotFoundError> =>
          Stream.unwrap(
            Effect.gen(function* () {
              const maybeRef = HashMap.get(
                yield* Ref.get(progressRefs),
                sessionId
              );
              if (Option.isNone(maybeRef)) {
                return yield* Effect.fail(
                  new SessionNotFoundError({ sessionId: sessionId as string })
                );
              }
              return maybeRef.value.changes;
            })
          ),
      };

      return service;
    }),
  }
) {}
