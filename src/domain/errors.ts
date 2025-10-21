import { Data, type ParseResult, Schema } from "effect";

// ============================================================================
// BAML-RELATED ERRORS
// ============================================================================

/**
 * BamlExecutionError - Failures in LLM function calls
 *
 * These are EXPECTED and RECOVERABLE errors that occur during normal operation
 * when LLM calls fail due to rate limits, timeouts, or temporary issues.
 *
 * @example
 * ```ts
 * Effect.fail(new BamlExecutionError({
 *   functionName: "DetermineResearchNeed",
 *   input: { query, context },
 *   cause: "Rate limit exceeded"
 * }))
 * ```
 */
export class BamlExecutionError extends Data.TaggedError("BamlExecutionError")<{
  readonly functionName: string;
  readonly input: unknown;
  readonly cause: unknown;
}> {}

/**
 * BamlParseError - Contract violation between BAML and TypeScript
 *
 * These are DEFECTS (bugs), not expected errors. They indicate that BAML
 * generated output that doesn't match our schema, which should never happen
 * in a correctly configured system.
 *
 * USE Effect.die FOR THESE, NOT Effect.fail
 *
 * @example
 * ```ts
 * Effect.die(new BamlParseError({
 *   functionName: "PlanResearchStrategy",
 *   rawOutput: bamlResult,
 *   parseError: schemaError
 * }))
 * ```
 */
export class BamlParseError extends Data.TaggedError("BamlParseError")<{
  readonly functionName: string;
  readonly rawOutput: unknown;
  readonly parseError: ParseResult.ParseError;
}> {}

// ============================================================================
// ORCHESTRATION ERRORS
// ============================================================================

/**
 * OrchestrationError - Failures in multi-agent coordination
 *
 * These errors occur during the orchestration process when agents cannot
 * coordinate properly, resources are exhausted, or the research plan cannot
 * be executed as designed.
 */
export class OrchestrationError extends Data.TaggedError("OrchestrationError")<{
  readonly phase: "validation" | "planning" | "execution" | "synthesis";
  readonly reason: string;
  readonly context?: Record<string, unknown>;
}> {}

/**
 * SubagentExecutionError - Individual agent failures
 *
 * Tracks failures of individual research agents during execution.
 * The `canRetry` flag guides recovery strategy.
 */
export class SubagentExecutionError extends Data.TaggedError(
  "SubagentExecutionError"
)<{
  readonly agentName: string;
  readonly taskDescription: string;
  readonly cause: unknown;
  readonly canRetry: boolean;
}> {}

// ============================================================================
// TOOL-RELATED ERRORS
// ============================================================================

/**
 * ToolRoutingError - Tool execution and routing failures
 *
 * Covers three main failure modes:
 * - not_found: Tool doesn't exist in the registry
 * - invalid_input: Tool input validation failed
 * - execution_failed: Tool executed but encountered an error
 */
export class ToolRoutingError extends Data.TaggedError("ToolRoutingError")<{
  readonly toolName: string;
  readonly reason: "not_found" | "invalid_input" | "execution_failed";
  readonly details?: string;
}> {}

/**
 * ToolValidationError - Tool input validation failures
 *
 * Specifically for schema validation failures on tool inputs.
 * Provides detailed validation issues for debugging.
 */
export class ToolValidationError extends Data.TaggedError(
  "ToolValidationError"
)<{
  readonly toolName: string;
  readonly input: unknown;
  readonly issues: ReadonlyArray<string>;
}> {}

// ============================================================================
// SESSION MANAGEMENT ERRORS
// ============================================================================

/**
 * SessionNotFoundError - Missing session lookups
 *
 * Thrown when attempting to retrieve a session that doesn't exist
 * in the active sessions or history.
 */
export class SessionNotFoundError extends Data.TaggedError(
  "SessionNotFoundError"
)<{
  readonly sessionId: string;
}> {}

/**
 * SessionStateError - Invalid state transitions
 *
 * Prevents invalid state machine transitions in the session lifecycle.
 * Ensures sessions follow the correct flow: initializing → planning →
 * executing → synthesizing → completed/failed
 */
export class SessionStateError extends Data.TaggedError("SessionStateError")<{
  readonly sessionId: string;
  readonly currentState: string;
  readonly attemptedTransition: string;
}> {}

// ============================================================================
// VALIDATION ERRORS
// ============================================================================

/**
 * ValidationError - CLI and input validation errors
 *
 * General-purpose validation error for user inputs, CLI arguments,
 * and other validation scenarios that don't fit specific error types.
 */
export class ValidationError extends Data.TaggedError("ValidationError")<{
  readonly path: ReadonlyArray<string>;
  readonly issues: ReadonlyArray<string>;
}> {}

/**
 * ResearchDecisionValidationError - Research decision validation failures
 *
 * Occurs when the General Assistant's research decision output
 * doesn't meet quality or structural requirements.
 */
export class ResearchDecisionValidationError extends Data.TaggedError(
  "ResearchDecisionValidationError"
)<{
  readonly field: string;
  readonly reason: string;
  readonly value?: unknown;
}> {}

/**
 * ResearchStrategyValidationError - Research strategy validation failures
 *
 * Occurs when the Research Lead Agent's strategy output violates
 * business rules or schema constraints.
 */
export class ResearchStrategyValidationError extends Data.TaggedError(
  "ResearchStrategyValidationError"
)<{
  readonly field: string;
  readonly reason: string;
  readonly value?: unknown;
  readonly constraints?: Record<string, unknown>;
}> {}

/**
 * SubagentTaskValidationError - Subagent task definition validation failures
 *
 * Occurs when generated subagent tasks don't meet minimum
 * quality requirements for execution.
 */
export class SubagentTaskValidationError extends Data.TaggedError(
  "SubagentTaskValidationError"
)<{
  readonly taskName: string;
  readonly field: string;
  readonly reason: string;
  readonly value?: unknown;
}> {}

/**
 * AgentFindingValidationError - Agent finding validation failures
 *
 * Occurs when subagent research output doesn't meet quality
 * or completeness requirements.
 */
export class AgentFindingValidationError extends Data.TaggedError(
  "AgentFindingValidationError"
)<{
  readonly agentName: string;
  readonly field: string;
  readonly reason: string;
  readonly value?: unknown;
}> {}

/**
 * SourceValidationError - Source quality validation failures
 *
 * Occurs when research sources don't meet quality, authenticity,
 * or structural requirements.
 */
export class SourceValidationError extends Data.TaggedError(
  "SourceValidationError"
)<{
  readonly url: string;
  readonly field: string;
  readonly reason: string;
  readonly value?: unknown;
}> {}

/**
 * ReportQualityValidationError - Report quality validation failures
 *
 * Occurs when synthesized reports don't meet minimum
 * length, structure, or content requirements.
 */
export class ReportQualityValidationError extends Data.TaggedError(
  "ReportQualityValidationError"
)<{
  readonly field: string;
  readonly reason: string;
  readonly actual: number | string;
  readonly expected: number | string;
}> {}

// ============================================================================
// ERROR UNION TYPES FOR COMMON PATTERNS
// ============================================================================

/**
 * Union of all BAML-related errors for function signatures
 */
export type BamlError = BamlExecutionError | BamlParseError;

/**
 * Union of all tool-related errors for tool execution signatures
 */
export type ToolError = ToolRoutingError | ToolValidationError;

/**
 * Union of all session-related errors for session management signatures
 */
export type SessionError = SessionNotFoundError | SessionStateError;

/**
 * Union of all content validation errors for BAML output validation
 */
export type ContentValidationError =
  | ResearchDecisionValidationError
  | ResearchStrategyValidationError
  | SubagentTaskValidationError
  | AgentFindingValidationError
  | SourceValidationError
  | ReportQualityValidationError;

/**
 * Union of all orchestration-related errors for multi-agent coordination
 */
export type ResearchError =
  | OrchestrationError
  | SubagentExecutionError
  | BamlError
  | ToolError
  | SessionError
  | ContentValidationError;

// ============================================================================
// ERROR SCHEMA (for pattern matching)
// ============================================================================

/**
 * Union schema of all domain errors for type-safe pattern matching
 *
 * Use this schema when you have a known error from the Effect error channel
 * and want to use Match.value for exhaustive pattern matching:
 *
 * @example
 * ```ts
 * import { Match } from "effect";
 *
 * const handleDomainError = (error: ResearchError) =>
 *   Match.value(error).pipe(
 *     Match.tag("BamlExecutionError", (e) => Effect.logError(`BAML failed: ${e.functionName}`)),
 *     Match.tag("OrchestrationError", (e) => Effect.logError(`Orchestration failed in ${e.phase}`)),
 *     // ... handle all error types
 *     Match.exhaustive
 *   )
 * ```
 *
 * **Note:** This schema is NOT suitable for `unknown` error inputs (like in getErrorMessage)
 * where we need to handle any error type. For those cases, use `instanceof` checks.
 */
export const AnyDomainError = Schema.Union(
  Schema.instanceOf(BamlExecutionError),
  Schema.instanceOf(BamlParseError),
  Schema.instanceOf(OrchestrationError),
  Schema.instanceOf(SubagentExecutionError),
  Schema.instanceOf(ToolRoutingError),
  Schema.instanceOf(ToolValidationError),
  Schema.instanceOf(SessionNotFoundError),
  Schema.instanceOf(SessionStateError),
  Schema.instanceOf(ValidationError),
  Schema.instanceOf(ResearchDecisionValidationError),
  Schema.instanceOf(ResearchStrategyValidationError),
  Schema.instanceOf(SubagentTaskValidationError),
  Schema.instanceOf(AgentFindingValidationError),
  Schema.instanceOf(SourceValidationError),
  Schema.instanceOf(ReportQualityValidationError)
);

// ============================================================================
// ERROR HELPERS
// ============================================================================

/**
 * Helper to determine if an error is retryable
 */
export const isRetryableError = (
  error: unknown
): error is BamlExecutionError | SubagentExecutionError => {
  if (error instanceof BamlExecutionError) {
    return true;
  }
  if (
    error instanceof SubagentExecutionError &&
    (error as SubagentExecutionError).canRetry
  ) {
    return true;
  }
  return false;
};

/**
 * Helper to determine if an error is a defect (should use Effect.die)
 */
export const isDefect = (error: unknown): error is BamlParseError => {
  return error instanceof BamlParseError;
};

/**
 * Helper to extract error message for logging
 *
 * **Pattern Rationale - Why `instanceof` instead of `Match.value`:**
 *
 * This function accepts `unknown` (could be any error, not just our domain errors).
 * While `Match.value` with `Match.tag` is the idiomatic Effect pattern for known
 * discriminated unions, it requires a statically-typed input.
 *
 * **Why Schema-based approach doesn't work here:**
 * 1. Input type is `unknown` - could be any error from anywhere in the system
 * 2. Using `Schema.decodeUnknownSync(AnyDomainError)` would throw on non-domain errors
 * 3. We need to gracefully handle ALL errors, including unexpected ones
 * 4. The fallback `return String(error)` handles non-domain errors
 *
 * **Attempted alternatives (2025-10-20):**
 * - Schema + Match.value: TypeScript error "not assignable to parameter 'never'"
 * - This confirms `instanceof` is the correct pattern for `unknown` inputs
 *
 * **When to use Match.value instead:**
 * Use Match.value when the error type is already narrowed to a known union:
 * ```ts
 * const handleKnownError = (error: BamlError | ToolError) =>
 *   Match.value(error).pipe(
 *     Match.tag("BamlExecutionError", (e) => ...),
 *     Match.exhaustive
 *   )
 * ```
 */
export const getErrorMessage = (error: unknown): string => {
  if (error instanceof BamlExecutionError) {
    return `BAML ${error.functionName} failed: ${String(error.cause)}`;
  }
  if (error instanceof BamlParseError) {
    return `BAML ${error.functionName} parse error: Schema validation failed`;
  }
  if (error instanceof OrchestrationError) {
    return `Orchestration failed in ${error.phase}: ${error.reason}`;
  }
  if (error instanceof SubagentExecutionError) {
    return `Subagent ${error.agentName} failed: ${String(error.cause)}`;
  }
  if (error instanceof ToolRoutingError) {
    return `Tool ${error.toolName} ${error.reason}: ${error.details || "No details"}`;
  }
  if (error instanceof ToolValidationError) {
    return `Tool ${error.toolName} validation failed: ${error.issues.join(", ")}`;
  }
  if (error instanceof SessionNotFoundError) {
    return `Session not found: ${error.sessionId}`;
  }
  if (error instanceof SessionStateError) {
    return `Invalid session transition from ${error.currentState} to ${error.attemptedTransition}`;
  }
  if (error instanceof ValidationError) {
    return `Validation error at ${error.path.join(".")}: ${error.issues.join(", ")}`;
  }
  if (error instanceof ResearchDecisionValidationError) {
    return `Research decision validation failed: ${error.field} - ${error.reason}`;
  }
  if (error instanceof ResearchStrategyValidationError) {
    return `Research strategy validation failed: ${error.field} - ${error.reason}`;
  }
  if (error instanceof SubagentTaskValidationError) {
    return `Task "${error.taskName}" validation failed: ${error.field} - ${error.reason}`;
  }
  if (error instanceof AgentFindingValidationError) {
    return `Agent "${error.agentName}" finding validation failed: ${error.field} - ${error.reason}`;
  }
  if (error instanceof SourceValidationError) {
    return `Source "${error.url}" validation failed: ${error.field} - ${error.reason}`;
  }
  if (error instanceof ReportQualityValidationError) {
    return `Report quality validation failed: ${error.field} - ${error.reason} (expected: ${error.expected}, actual: ${error.actual})`;
  }
  return String(error);
};
