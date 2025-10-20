/**
 * Metrics Collection Service
 *
 * Provides production-ready metrics using Effect's built-in Metric API.
 *
 * **Metrics Types:**
 * - **Counters:** Monotonically increasing values (queries processed, errors)
 * - **Gauges:** Current values that can go up/down (active sessions)
 * - **Histograms:** Distribution of values (query duration, task duration)
 *
 * **Usage:**
 * ```typescript
 * import { MetricsService } from "./metrics.js";
 *
 * Effect.gen(function* () {
 *   const metrics = yield* MetricsService;
 *
 *   // Track a query
 *   yield* metrics.incrementQueriesProcessed;
 *   yield* metrics.recordQueryDuration(1234);
 * }).pipe(Effect.provide(MetricsService.Default));
 * ```
 *
 * **Metrics Export:**
 * Effect metrics can be exported to Prometheus, OpenTelemetry, or custom backends.
 * For now, metrics are collected in-memory and can be queried via the service.
 */

import { Effect, Metric, Ref } from "effect";

/**
 * MetricsService - Centralized metrics collection
 *
 * Tracks key performance indicators for the multi-agent research system.
 */
export class MetricsService extends Effect.Service<MetricsService>()(
  "app/MetricsService",
  {
    effect: Effect.gen(function* () {
      // ======================================================================
      // COUNTER METRICS
      // ======================================================================

      /**
       * Total number of queries processed (successful + failed)
       */
      const queriesProcessedTotal = Metric.counter("queries_processed_total");

      /**
       * Total number of queries that failed
       */
      const queriesFailedTotal = Metric.counter("queries_failed_total");

      /**
       * Total number of subagent tasks executed
       */
      const subagentTasksExecutedTotal = Metric.counter(
        "subagent_tasks_executed_total"
      );

      /**
       * Total number of subagent tasks that failed
       */
      const subagentTasksFailedTotal = Metric.counter(
        "subagent_tasks_failed_total"
      );

      /**
       * Total number of BAML (LLM) calls made
       */
      const bamlCallsTotal = Metric.counter("baml_calls_total");

      /**
       * Total number of tool calls (web search, fetch, etc.)
       */
      const toolCallsTotal = Metric.counter("tool_calls_total");

      // ======================================================================
      // TIMING METRICS (Using Ref for average tracking)
      // ======================================================================

      /**
       * Total query processing time (for calculating average)
       */
      const totalQueryTimeMs = yield* Ref.make(0);
      const totalQueryCount = yield* Ref.make(0);

      /**
       * Total task processing time (for calculating average)
       */
      const totalTaskTimeMs = yield* Ref.make(0);
      const totalTaskCount = yield* Ref.make(0);

      /**
       * Total findings across all queries
       */
      const totalFindings = yield* Ref.make(0);

      // ======================================================================
      // GAUGE METRICS (Using Ref for mutable state)
      // ======================================================================

      /**
       * Number of currently active research sessions
       */
      const activeSessionsRef = yield* Ref.make(0);

      yield* Effect.logInfo("MetricsService initialized");

      // ======================================================================
      // SERVICE INTERFACE
      // ======================================================================

      return {
        // ------------------------------------------------------------------
        // Counter Methods
        // ------------------------------------------------------------------

        /**
         * Increment total queries processed
         */
        incrementQueriesProcessed: Metric.increment(queriesProcessedTotal),

        /**
         * Increment total queries failed
         */
        incrementQueriesFailed: Metric.increment(queriesFailedTotal),

        /**
         * Increment subagent tasks executed
         */
        incrementSubagentTasksExecuted: Metric.increment(
          subagentTasksExecutedTotal
        ),

        /**
         * Increment subagent tasks failed
         */
        incrementSubagentTasksFailed: Metric.increment(
          subagentTasksFailedTotal
        ),

        /**
         * Increment BAML calls
         */
        incrementBamlCalls: Metric.increment(bamlCallsTotal),

        /**
         * Increment tool calls
         */
        incrementToolCalls: Metric.increment(toolCallsTotal),

        // ------------------------------------------------------------------
        // Timing and Count Methods
        // ------------------------------------------------------------------

        /**
         * Record query processing duration
         *
         * @param durationMs - Duration in milliseconds
         */
        recordQueryDuration: (durationMs: number) =>
          Effect.gen(function* () {
            yield* Ref.update(totalQueryTimeMs, (t) => t + durationMs);
            yield* Ref.update(totalQueryCount, (c) => c + 1);
          }),

        /**
         * Record task execution duration
         *
         * @param durationMs - Duration in milliseconds
         */
        recordTaskDuration: (durationMs: number) =>
          Effect.gen(function* () {
            yield* Ref.update(totalTaskTimeMs, (t) => t + durationMs);
            yield* Ref.update(totalTaskCount, (c) => c + 1);
          }),

        /**
         * Record findings count
         *
         * @param count - Number of findings
         */
        recordFindingsCount: (count: number) =>
          Ref.update(totalFindings, (f) => f + count),

        // ------------------------------------------------------------------
        // Gauge Methods
        // ------------------------------------------------------------------

        /**
         * Increment active sessions counter
         */
        incrementActiveSessions: Ref.update(activeSessionsRef, (n) => n + 1),

        /**
         * Decrement active sessions counter
         */
        decrementActiveSessions: Ref.update(activeSessionsRef, (n) =>
          Math.max(0, n - 1)
        ),

        /**
         * Get current number of active sessions
         */
        getActiveSessions: Ref.get(activeSessionsRef),

        // ------------------------------------------------------------------
        // Utility Methods
        // ------------------------------------------------------------------

        /**
         * Get average query duration
         */
        getAverageQueryDuration: Effect.gen(function* () {
          const total = yield* Ref.get(totalQueryTimeMs);
          const count = yield* Ref.get(totalQueryCount);
          return count > 0 ? total / count : 0;
        }),

        /**
         * Get average task duration
         */
        getAverageTaskDuration: Effect.gen(function* () {
          const total = yield* Ref.get(totalTaskTimeMs);
          const count = yield* Ref.get(totalTaskCount);
          return count > 0 ? total / count : 0;
        }),

        /**
         * Get all metric snapshots (for debugging/monitoring)
         *
         * This is a simplified version - in production, you'd integrate with
         * a metrics backend (Prometheus, OpenTelemetry, etc.)
         */
        getSnapshot: Effect.gen(function* () {
          const activeSessions = yield* Ref.get(activeSessionsRef);

          // Calculate average query duration
          const totalQueryMs = yield* Ref.get(totalQueryTimeMs);
          const queryCount = yield* Ref.get(totalQueryCount);
          const avgQueryDuration =
            queryCount > 0 ? totalQueryMs / queryCount : 0;

          // Calculate average task duration
          const totalTaskMs = yield* Ref.get(totalTaskTimeMs);
          const taskCount = yield* Ref.get(totalTaskCount);
          const avgTaskDuration = taskCount > 0 ? totalTaskMs / taskCount : 0;

          const findingsTotal = yield* Ref.get(totalFindings);

          return {
            activeSessions,
            avgQueryDurationMs: avgQueryDuration,
            avgTaskDurationMs: avgTaskDuration,
            totalFindings: findingsTotal,
            timestamp: new Date().toISOString(),
          };
        }),

        /**
         * Reset all metrics (for testing)
         */
        reset: Effect.gen(function* () {
          yield* Ref.set(activeSessionsRef, 0);
          yield* Ref.set(totalQueryTimeMs, 0);
          yield* Ref.set(totalQueryCount, 0);
          yield* Ref.set(totalTaskTimeMs, 0);
          yield* Ref.set(totalTaskCount, 0);
          yield* Ref.set(totalFindings, 0);
          yield* Effect.logDebug("Metrics reset");
        }),
      };
    }),
  }
) {}
