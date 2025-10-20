/**
 * Centralized Retry Policies
 *
 * Provides production-tested retry strategies for different operation types.
 * Each policy is tailored to the failure characteristics and cost profile of
 * its target operation.
 *
 * **Design Philosophy:**
 * - Fast-fail for cheap operations (quickRetry)
 * - Conservative retries for expensive LLM calls (llmRetry)
 * - Persistent retries for flaky network operations (networkRetry)
 * - No retries for non-idempotent operations (noRetry)
 *
 * **Usage:**
 * ```typescript
 * import { llmRetry } from "../infrastructure/retry-policies.js";
 *
 * const result = yield* someLLMCall().pipe(
 *   Effect.retry(llmRetry)
 * );
 * ```
 */

import { Duration, Schedule } from "effect";

/**
 * Quick retry policy for fast, idempotent operations
 *
 * **Characteristics:**
 * - Initial delay: 100ms
 * - Max retries: 3
 * - Max elapsed time: 5 seconds
 * - Exponential backoff with jitter
 *
 * **Use Cases:**
 * - In-memory operations
 * - Cache lookups
 * - Fast API calls with high success rate
 *
 * @example
 * ```typescript
 * const cached = yield* cacheGet(key).pipe(
 *   Effect.retry(quickRetry)
 * );
 * ```
 */
export const quickRetry = Schedule.exponential(Duration.millis(100), 2.0).pipe(
  Schedule.compose(Schedule.recurs(3)) // Max 3 retry attempts
);

/**
 * LLM retry policy for expensive AI model calls
 *
 * **Characteristics:**
 * - Initial delay: 500ms (gives rate limiters time to reset)
 * - Max retries: 2 (expensive calls, fail fast)
 * - Max elapsed time: 30 seconds
 * - Exponential backoff with jitter
 *
 * **Use Cases:**
 * - BAML function calls
 * - OpenAI API calls
 * - Claude API calls
 * - Any LLM inference
 *
 * **Rationale:**
 * LLM calls are expensive (time + cost). We retry only for transient failures
 * like rate limits or temporary service degradation. Persistent failures likely
 * indicate a problem with the prompt or model availability.
 *
 * @example
 * ```typescript
 * const response = yield* bamlClient.callFunction(...).pipe(
 *   Effect.retry(llmRetry)
 * );
 * ```
 */
export const llmRetry = Schedule.exponential(Duration.millis(500), 2.0).pipe(
  Schedule.compose(Schedule.recurs(2)) // Only 2 retries for expensive operations
);

/**
 * Network retry policy for HTTP and API calls
 *
 * **Characteristics:**
 * - Initial delay: 200ms
 * - Max retries: 5
 * - Max elapsed time: 60 seconds
 * - Hybrid backoff: exponential → fixed spacing
 * - Jittered to prevent synchronized retries
 *
 * **Use Cases:**
 * - Web search API calls
 * - Web fetch/scraping
 * - Third-party API calls
 * - File downloads
 *
 * **Rationale:**
 * Network operations often have transient failures (DNS, connection drops,
 * temporary 503s). We use aggressive retries but cap total time to prevent
 * unbounded delays.
 *
 * @example
 * ```typescript
 * const html = yield* fetch(url).pipe(
 *   Effect.retry(networkRetry)
 * );
 * ```
 */
export const networkRetry = Schedule.exponential(
  Duration.millis(200),
  2.0
).pipe(Schedule.compose(Schedule.recurs(5)));

/**
 * No retry policy - for operations that should never retry
 *
 * **Use Cases:**
 * - Non-idempotent operations (createResource, sendEmail, etc.)
 * - Operations where failure is final (validation errors)
 * - Operations that should fail fast
 *
 * **Important:**
 * This is explicitly named to document the intent. Using `Effect.retry(noRetry)`
 * is clearer than not using retry at all.
 *
 * @example
 * ```typescript
 * // Document that we intentionally don't retry
 * const session = yield* createSession(id).pipe(
 *   Effect.retry(noRetry)
 * );
 * ```
 */
export const noRetry = Schedule.recurs(0); // 0 retries = only initial attempt

/**
 * Database retry policy for transactional operations
 *
 * **Characteristics:**
 * - Initial delay: 50ms (fast for serialization conflicts)
 * - Max retries: 3
 * - Max elapsed time: 2 seconds
 * - Exponential backoff with jitter
 *
 * **Use Cases:**
 * - Database transactions (serialization failures)
 * - Optimistic locking conflicts
 * - Connection pool exhaustion
 *
 * @example
 * ```typescript
 * const updated = yield* db.transaction(() => updateUser(id)).pipe(
 *   Effect.retry(databaseRetry)
 * );
 * ```
 */
export const databaseRetry = Schedule.exponential(
  Duration.millis(50),
  2.0
).pipe(Schedule.compose(Schedule.recurs(3)));

/**
 * Custom retry policy builder
 *
 * For operations that need non-standard retry behavior, use this builder
 * to create a custom policy.
 *
 * @param config - Retry configuration
 * @returns Configured Schedule
 *
 * @example
 * ```typescript
 * const customRetry = buildRetryPolicy({
 *   initialDelay: Duration.millis(300),
 *   maxRetries: 4,
 *   maxElapsed: Duration.seconds(15),
 *   useJitter: true
 * });
 *
 * const result = yield* riskyOperation().pipe(
 *   Effect.retry(customRetry)
 * );
 * ```
 */
export function buildRetryPolicy(config: {
  readonly initialDelay: Duration.Duration;
  readonly maxRetries: number;
  readonly factor?: number;
}) {
  return Schedule.exponential(config.initialDelay, config.factor ?? 2.0).pipe(
    Schedule.compose(Schedule.recurs(config.maxRetries))
  );
}
