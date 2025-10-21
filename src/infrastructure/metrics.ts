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

import { Effect, Metric, MetricBoundaries, Ref } from "effect";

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
      // TIMING METRICS (Using Metric.histogram for distribution tracking)
      // ======================================================================

      /**
       * Query processing duration distribution (milliseconds)
       *
       * Tracks the distribution of query processing times, enabling
       * percentile-based performance analysis (p50, p95, p99).
       */
      const queryDurationHistogram = Metric.histogram(
        "query_duration_ms",
        // Define histogram boundaries for better distribution analysis
        // Boundaries: 0-100ms, 100-500ms, 500-1s, 1-5s, 5-10s, 10s+
        MetricBoundaries.linear({ start: 0, width: 100, count: 10 })
      );

      /**
       * Task execution duration distribution (milliseconds)
       */
      const taskDurationHistogram = Metric.histogram(
        "task_duration_ms",
        MetricBoundaries.linear({ start: 0, width: 50, count: 10 })
      );

      /**
       * Total findings across all queries (counter for total, not histogram)
       */
      const totalFindingsCounter = Metric.counter("total_findings");

      // ======================================================================
      // GAUGE METRICS (Using Ref + Metric.gauge for current state tracking)
      // ======================================================================

      /**
       * Number of currently active research sessions
       *
       * We use a Ref for mutable state and expose it via a gauge.
       * This pattern is common for values that increment/decrement.
       */
      const activeSessionsRef = yield* Ref.make(0);
      const activeSessionsGauge = Metric.gauge("active_sessions_current");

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
         * Records the duration to a histogram for distribution analysis.
         * Use this to track query performance and identify slow queries.
         *
         * @param durationMs - Duration in milliseconds
         *
         * @example
         * ```ts
         * const start = Date.now();
         * yield* processQuery(query);
         * yield* metrics.recordQueryDuration(Date.now() - start);
         * ```
         */
        recordQueryDuration: (durationMs: number) =>
          Metric.update(queryDurationHistogram, durationMs),

        /**
         * Record task execution duration
         *
         * Records the duration to a histogram for distribution analysis.
         *
         * @param durationMs - Duration in milliseconds
         */
        recordTaskDuration: (durationMs: number) =>
          Metric.update(taskDurationHistogram, durationMs),

        /**
         * Record findings count
         *
         * Increments the total findings counter by the specified amount.
         *
         * @param count - Number of findings to add
         */
        recordFindingsCount: (count: number) =>
          Metric.incrementBy(totalFindingsCounter, count),

        // ------------------------------------------------------------------
        // Gauge Methods
        // ------------------------------------------------------------------

        /**
         * Increment active sessions gauge
         *
         * Call this when a new research session starts.
         * Updates both the Ref and the gauge.
         */
        incrementActiveSessions: Effect.gen(function* () {
          const newCount = yield* Ref.updateAndGet(
            activeSessionsRef,
            (n) => n + 1
          );
          yield* Metric.set(activeSessionsGauge, newCount);
        }),

        /**
         * Decrement active sessions gauge
         *
         * Call this when a research session completes or fails.
         * Updates both the Ref and the gauge.
         */
        decrementActiveSessions: Effect.gen(function* () {
          const newCount = yield* Ref.updateAndGet(activeSessionsRef, (n) =>
            Math.max(0, n - 1)
          );
          yield* Metric.set(activeSessionsGauge, newCount);
        }),

        /**
         * Get current number of active sessions
         *
         * Returns the current value from the Ref.
         *
         * @example
         * ```ts
         * const activeSessions = yield* metrics.getActiveSessions;
         * console.log(`Active sessions: ${activeSessions}`);
         * ```
         */
        getActiveSessions: Ref.get(activeSessionsRef),

        // ------------------------------------------------------------------
        // Note: Metric Snapshots and Analysis
        // ------------------------------------------------------------------
        // The previous getSnapshot() method has been removed in favor of
        // Effect's native metrics system.
        //
        // **To access metrics data:**
        //
        // 1. Use Metric.value() for individual metrics:
        //    ```ts
        //    const activeCount = yield* Metric.value(activeSessionsGauge);
        //    ```
        //
        // 2. Use Effect.Metric.snapshot() for all metrics:
        //    ```ts
        //    import { Runtime } from "effect";
        //    const runtime = Runtime.make(MainLayer);
        //    const snapshot = Runtime.metrics(runtime);
        //    ```
        //
        // 3. Integrate with observability platforms:
        //    - Install @effect/opentelemetry
        //    - Configure metrics exporter (Prometheus, OTLP, etc.)
        //    - Metrics are automatically exported
        //
        // **For testing:**
        // Metrics are automatically isolated per test when using TestContext.
        // No manual reset is needed.
      };
    }),
  }
) {}
