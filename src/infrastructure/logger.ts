/**
 * Structured Logging Infrastructure
 *
 * Provides production-ready logging context annotation helpers.
 *
 * **Logging Strategy:**
 * Effect's built-in logging (`Effect.logInfo`, `Effect.logDebug`, etc.) is already
 * excellent. This module provides context annotation helpers to add structured
 * metadata to logs.
 *
 * **Context Annotation:**
 * Use `Effect.annotateLogs` to add structured metadata to all logs within a scope.
 * This is superior to string interpolation as it enables filtering and aggregation.
 *
 * @example
 * ```typescript
 * import { withSessionContext } from "./logger.js";
 *
 * const program = Effect.gen(function* () {
 *   yield* Effect.logInfo("Processing started");
 *   // Logs will include sessionId in structured format
 * }).pipe(withSessionContext("session-123"));
 * ```
 */

import { Effect } from "effect";

// ============================================================================
// CONTEXT ANNOTATION HELPERS
// ============================================================================

/**
 * Add session context to all logs within a scope
 *
 * Automatically annotates logs with session metadata for traceability.
 *
 * @param sessionId - Unique session identifier
 * @param query - Optional query text (truncated to prevent log bloat)
 * @returns Effect transformer that adds context
 *
 * @example
 * ```typescript
 * const program = Effect.gen(function* () {
 *   yield* Effect.logInfo("Starting research");
 *   // Log will include: { sessionId: "abc", queryHash: "..." }
 * }).pipe(withSessionContext("abc", "What is Effect-TS?"));
 * ```
 */
export function withSessionContext<A, E, R>(sessionId: string, query?: string) {
  return (effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> => {
    const annotations: Record<string, unknown> = {
      sessionId,
    };

    if (query) {
      // Hash query to avoid logging sensitive content
      annotations.queryHash = hashString(query).slice(0, 8);
      annotations.queryLength = query.length;
    }

    return effect.pipe(Effect.annotateLogs(annotations));
  };
}

/**
 * Add agent context to all logs within a scope
 *
 * @param agentName - Name of the agent
 * @param taskName - Current task being executed
 * @returns Effect transformer that adds context
 *
 * @example
 * ```typescript
 * const agentWork = Effect.gen(function* () {
 *   yield* Effect.logInfo("Agent started");
 *   // Log includes: { agentName: "researcher-1", taskName: "search" }
 * }).pipe(withAgentContext("researcher-1", "search"));
 * ```
 */
export function withAgentContext<A, E, R>(agentName: string, taskName: string) {
  return (effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> => {
    return effect.pipe(
      Effect.annotateLogs({
        agentName,
        taskName,
      })
    );
  };
}

/**
 * Add operation timing context
 *
 * Automatically logs operation duration when the effect completes.
 *
 * @param operationName - Name of the operation
 * @returns Effect transformer that adds timing
 *
 * @example
 * ```typescript
 * const result = yield* slowOperation().pipe(
 *   withOperationTiming("database-query")
 * );
 * // Logs on completion: { operation: "database-query", durationMs: 1234 }
 * ```
 */
export function withOperationTiming<A, E, R>(operationName: string) {
  return (effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> => {
    return Effect.gen(function* () {
      const startTime = Date.now();

      // Execute the effect
      const result = yield* effect;

      // Log timing on success
      const durationMs = Date.now() - startTime;
      yield* Effect.logDebug(`${operationName} completed`, {
        operation: operationName,
        durationMs,
      });

      return result;
    });
  };
}

/**
 * Add error context for better debugging
 *
 * Enriches logs with error details when failures occur.
 *
 * @param context - Additional context about the operation
 * @returns Effect transformer
 *
 * @example
 * ```typescript
 * const result = yield* riskyOperation().pipe(
 *   withErrorContext({ userId: "123", action: "update" })
 * );
 * // On failure, logs include: { userId: "123", action: "update", error: ... }
 * ```
 */
export function withErrorContext<A, E, R>(context: Record<string, unknown>) {
  return (effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> => {
    return effect.pipe(
      Effect.tap(Effect.logDebug("Operation succeeded", context)),
      Effect.tapError((error) =>
        Effect.logError("Operation failed", {
          ...context,
          error: String(error),
        })
      )
    );
  };
}

// ============================================================================
// UTILITIES
// ============================================================================

/**
 * Simple string hashing function
 *
 * Used to create deterministic hashes of query text without logging sensitive content.
 * Not cryptographically secure - only for log correlation.
 */
function hashString(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return Math.abs(hash).toString(16).padStart(8, "0");
}

/**
 * Structured log helpers for common patterns
 */
export const LogPatterns = {
  /**
   * Log query processing start
   */
  queryStart: (query: string, sessionId: string) =>
    Effect.logInfo("Query processing started", {
      sessionId,
      queryHash: hashString(query).slice(0, 8),
      timestamp: new Date().toISOString(),
    }),

  /**
   * Log query processing completion
   */
  queryComplete: (
    sessionId: string,
    durationMs: number,
    findingsCount: number
  ) =>
    Effect.logInfo("Query processing completed", {
      sessionId,
      durationMs,
      findingsCount,
      timestamp: new Date().toISOString(),
    }),

  /**
   * Log agent execution start
   */
  agentStart: (agentName: string, taskName: string) =>
    Effect.logInfo("Agent execution started", {
      agentName,
      taskName,
      timestamp: new Date().toISOString(),
    }),

  /**
   * Log agent execution completion
   */
  agentComplete: (
    agentName: string,
    sourcesFound: number,
    durationMs: number
  ) =>
    Effect.logInfo("Agent execution completed", {
      agentName,
      sourcesFound,
      durationMs,
      timestamp: new Date().toISOString(),
    }),

  /**
   * Log error with full context
   */
  errorWithContext: (
    message: string,
    error: unknown,
    context: Record<string, unknown>
  ) =>
    Effect.logError(message, {
      error: error instanceof Error ? error.message : String(error),
      errorStack: error instanceof Error ? error.stack : undefined,
      ...context,
      timestamp: new Date().toISOString(),
    }),
};
