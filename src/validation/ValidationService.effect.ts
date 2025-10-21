/**
 * Effect-Native ValidationService
 *
 * Provides type-safe, composable validation for BAML outputs and research artifacts.
 * All validations return Effect<void, ValidationError> instead of throwing exceptions.
 *
 * @module validation/ValidationService.effect
 */

import { Effect, Schema } from "effect";
import type {
  AgentFinding,
  ResearchDecision,
  ResearchStrategy,
  Source,
  SubagentTask,
  ToolCall,
} from "../../baml_client/types.js";
import {
  AgentFindingValidationError,
  ReportQualityValidationError,
  ResearchDecisionValidationError,
  ResearchStrategyValidationError,
  SourceValidationError,
  SubagentTaskValidationError,
} from "../domain/errors.js";
import {
  ResearchStrategy as ResearchStrategySchema,
  SourceQuality as SourceQualitySchema,
  SubagentTask as SubagentTaskSchema,
} from "../domain/models/agent-types.js";

// ============================================================================
// RESEARCH DECISION VALIDATION
// ============================================================================

/**
 * Validate research decision from General Assistant
 *
 * Checks:
 * - Reasoning is not too brief (min 10 characters)
 * - Suggested clarifications are reasonable (max 3)
 *
 * @param decision - Research decision from BAML
 * @returns Effect that succeeds if valid, fails with ResearchDecisionValidationError
 *
 * @example
 * ```ts
 * yield* validateResearchDecision(decision).pipe(
 *   Effect.catchTag("ResearchDecisionValidationError", (error) =>
 *     Effect.log(`Validation failed: ${error.reason}`)
 *   )
 * );
 * ```
 */
export const validateResearchDecision = (
  decision: ResearchDecision
): Effect.Effect<void, ResearchDecisionValidationError> =>
  Effect.gen(function* () {
    // Validate reasoning length
    if (!decision.reasoning || decision.reasoning.length < 10) {
      return yield* Effect.fail(
        new ResearchDecisionValidationError({
          field: "reasoning",
          reason: "Reasoning is too brief (minimum 10 characters)",
          value: decision.reasoning,
        })
      );
    }

    // Warn if too many clarifications (non-blocking)
    if (
      decision.suggested_clarifications &&
      decision.suggested_clarifications.length > 3
    ) {
      yield* Effect.logWarning(
        `Too many clarifying questions suggested (${decision.suggested_clarifications.length}). Consider limiting to 3 most important questions.`
      );
    }
  });

// ============================================================================
// RESEARCH STRATEGY VALIDATION
// ============================================================================

/**
 * Validate research strategy from Research Lead Agent
 *
 * Checks:
 * - Schema compliance (via Effect schema validation)
 * - Business rules (subagent count 1-20, minimum time)
 *
 * @param strategy - Research strategy from BAML
 * @returns Effect that succeeds if valid, fails with ResearchStrategyValidationError
 */
export const validateResearchStrategy = (
  strategy: ResearchStrategy
): Effect.Effect<void, ResearchStrategyValidationError> =>
  Effect.gen(function* () {
    // Validate schema compliance
    const strategyData = {
      type: strategy.query_type,
      approach: strategy.approach,
      subagent_count: strategy.subagent_count,
      methodology: strategy.methodology,
    };

    yield* Schema.decode(ResearchStrategySchema)(strategyData).pipe(
      Effect.mapError(
        (parseError) =>
          new ResearchStrategyValidationError({
            field: "schema",
            reason: `Schema validation failed: ${parseError.message}`,
            value: strategyData,
          })
      ),
      Effect.asVoid
    );

    // Validate business rule: subagent count range
    if (strategy.subagent_count < 1 || strategy.subagent_count > 20) {
      return yield* Effect.fail(
        new ResearchStrategyValidationError({
          field: "subagent_count",
          reason: "Subagent count must be between 1 and 20",
          value: strategy.subagent_count,
          constraints: { min: 1, max: 20 },
        })
      );
    }

    // Warn if estimated time is very low (non-blocking)
    if (strategy.estimated_time_minutes < 1) {
      yield* Effect.logWarning(
        `Estimated time is very low (${strategy.estimated_time_minutes} minutes). Consider adjusting to minimum 1 minute.`
      );
    }
  });

// ============================================================================
// SUBAGENT TASK VALIDATION
// ============================================================================

/**
 * Validate subagent task definition
 *
 * Checks:
 * - Schema compliance
 * - Prompt is sufficiently detailed (min 100 characters)
 * - Key questions are defined
 * - Scope boundaries are defined
 *
 * @param task - Subagent task from BAML
 * @returns Effect that succeeds if valid, fails with SubagentTaskValidationError
 */
export const validateSubagentTask = (
  task: SubagentTask
): Effect.Effect<void, SubagentTaskValidationError> =>
  Effect.gen(function* () {
    // Validate schema compliance
    const taskData = {
      name: task.name,
      prompt: task.prompt,
      priority: task.priority,
      dependencies: task.dependencies,
    };

    yield* Schema.decode(SubagentTaskSchema)(taskData).pipe(
      Effect.mapError(
        (parseError) =>
          new SubagentTaskValidationError({
            taskName: task.name,
            field: "schema",
            reason: `Schema validation failed: ${parseError.message}`,
            value: taskData,
          })
      ),
      Effect.asVoid
    );

    // Validate prompt length
    if (task.prompt.length < 100) {
      return yield* Effect.fail(
        new SubagentTaskValidationError({
          taskName: task.name,
          field: "prompt",
          reason: "Task prompt too brief (minimum 100 characters)",
          value: task.prompt.length,
        })
      );
    }

    // Warn about missing key questions (non-blocking)
    if (task.key_questions.length === 0) {
      yield* Effect.logWarning(
        `No key questions defined for task: ${task.name}. Consider adding guiding questions.`
      );
    }

    // Warn about missing scope boundaries (non-blocking)
    if (task.scope_boundaries.length === 0) {
      yield* Effect.logWarning(
        `No scope boundaries defined for task: ${task.name}. Consider defining constraints.`
      );
    }
  });

// ============================================================================
// AGENT FINDING VALIDATION
// ============================================================================

/**
 * Validate agent finding from subagent execution
 *
 * Checks:
 * - Required fields are present
 * - Summary is not too brief
 * - Sources count is non-negative
 * - Tool calls are valid
 *
 * @param finding - Agent finding from BAML
 * @returns Effect that succeeds if valid, fails with AgentFindingValidationError
 */
export const validateAgentFinding = (
  finding: AgentFinding
): Effect.Effect<void, AgentFindingValidationError> =>
  Effect.gen(function* () {
    // Validate agent name
    if (!finding.agent_name || finding.agent_name.length === 0) {
      return yield* Effect.fail(
        new AgentFindingValidationError({
          agentName: finding.agent_name || "Unknown",
          field: "agent_name",
          reason: "Agent name is required",
        })
      );
    }

    // Validate task name
    if (!finding.task_name || finding.task_name.length === 0) {
      return yield* Effect.fail(
        new AgentFindingValidationError({
          agentName: finding.agent_name,
          field: "task_name",
          reason: "Task name is required",
        })
      );
    }

    // Validate summary length
    if (!finding.summary || finding.summary.length < 10) {
      return yield* Effect.fail(
        new AgentFindingValidationError({
          agentName: finding.agent_name,
          field: "summary",
          reason: "Agent summary is too brief (minimum 10 characters)",
          value: finding.summary?.length || 0,
        })
      );
    }

    // Validate sources count
    if (finding.sources_found < 0) {
      return yield* Effect.fail(
        new AgentFindingValidationError({
          agentName: finding.agent_name,
          field: "sources_found",
          reason: "Sources found cannot be negative",
          value: finding.sources_found,
        })
      );
    }

    // Warn if completed without tool calls
    if (finding.tool_calls.length === 0 && finding.status === "completed") {
      yield* Effect.logWarning(
        `Agent ${finding.agent_name} completed without any tool calls. This may indicate incomplete research.`
      );
    }

    // Validate all tool calls
    yield* Effect.forEach(
      finding.tool_calls,
      (toolCall, index) =>
        validateToolCall(toolCall, finding.agent_name, index),
      { concurrency: "unbounded" }
    );
  });

/**
 * Validate individual tool call
 *
 * Checks:
 * - Tool name is present
 * - Description is present
 * - Tool input is valid JSON
 * - Execution time is reasonable
 *
 * @param toolCall - Tool call from agent finding
 * @param agentName - Name of agent for error context
 * @param index - Index of tool call for error context
 * @returns Effect that succeeds if valid, fails with AgentFindingValidationError
 */
export const validateToolCall = (
  toolCall: ToolCall,
  agentName: string,
  index: number
): Effect.Effect<void, AgentFindingValidationError> =>
  Effect.gen(function* () {
    // Validate tool name
    if (!toolCall.tool_name) {
      return yield* Effect.fail(
        new AgentFindingValidationError({
          agentName,
          field: `tool_calls[${index}].tool_name`,
          reason: "Tool name is required",
        })
      );
    }

    // Warn about missing description (non-blocking)
    if (!toolCall.description) {
      yield* Effect.logWarning(
        `Tool call ${index} for agent ${agentName} missing description`
      );
    }

    // Validate tool input is valid JSON if present
    if (toolCall.tool_input) {
      // ✅ SAFE: This is Effect.try's declarative API, not a try-catch block in Effect.gen
      // The 'try' and 'catch' properties define how to handle sync operations that may throw
      yield* Effect.try({
        try: () => JSON.parse(toolCall.tool_input),
        catch: () =>
          new AgentFindingValidationError({
            agentName,
            field: `tool_calls[${index}].tool_input`,
            reason: "Tool input is not valid JSON",
            value: toolCall.tool_input,
          }),
      }).pipe(Effect.asVoid);
    }

    // Warn if execution time is excessive (non-blocking)
    if (toolCall.execution_time_ms && toolCall.execution_time_ms > 60000) {
      yield* Effect.logWarning(
        `Tool call ${index} for agent ${agentName} took very long: ${toolCall.execution_time_ms}ms (>1 minute)`
      );
    }
  });

// ============================================================================
// SOURCE VALIDATION
// ============================================================================

/**
 * Validate research source quality
 *
 * Checks:
 * - Schema compliance
 * - URL is valid
 * - Quality score is in valid range (1-10)
 * - Title is present
 *
 * @param source - Research source from BAML
 * @returns Effect that succeeds if valid, fails with SourceValidationError
 */
export const validateSource = (
  source: Source
): Effect.Effect<void, SourceValidationError> =>
  Effect.gen(function* () {
    // Validate schema compliance
    const sourceData = {
      is_primary_source: source.is_primary_source,
      authority_level: source.authority_level,
      recency: source.recency,
      reliability_indicators:
        source.potential_issues.length === 0 ? ["clean_source"] : [],
      potential_issues: source.potential_issues,
    };

    yield* Schema.decode(SourceQualitySchema)(sourceData).pipe(
      Effect.mapError(
        (parseError) =>
          new SourceValidationError({
            url: source.url,
            field: "schema",
            reason: `Schema validation failed: ${parseError.message}`,
            value: sourceData,
          })
      ),
      Effect.asVoid
    );

    // Validate URL format
    yield* Effect.try({
      try: () => new URL(source.url),
      catch: () =>
        new SourceValidationError({
          url: source.url,
          field: "url",
          reason: "Invalid URL format",
          value: source.url,
        }),
    }).pipe(Effect.asVoid);

    // Validate quality score range
    if (source.quality_score < 1 || source.quality_score > 10) {
      return yield* Effect.fail(
        new SourceValidationError({
          url: source.url,
          field: "quality_score",
          reason: "Quality score must be between 1-10",
          value: source.quality_score,
        })
      );
    }

    // Warn about missing title (non-blocking)
    if (!source.title || source.title.length === 0) {
      yield* Effect.logWarning(`Source missing title: ${source.url}`);
    }
  });

// ============================================================================
// REPORT QUALITY VALIDATION
// ============================================================================

/**
 * Validate synthesized report quality
 *
 * Checks:
 * - Minimum length (100 characters)
 * - Minimum word count (50 words)
 * - Sufficient sentence count (5 sentences)
 * - Markdown structure present
 * - Contains specific data (numbers/dates)
 *
 * @param report - Synthesized report text
 * @returns Effect that succeeds if valid, fails with ReportQualityValidationError
 */
export const validateReportQuality = (
  report: string
): Effect.Effect<void, ReportQualityValidationError> =>
  Effect.gen(function* () {
    // Validate minimum length
    if (!report || report.length < 100) {
      return yield* Effect.fail(
        new ReportQualityValidationError({
          field: "length",
          reason: "Report is too brief",
          actual: report?.length || 0,
          expected: 100,
        })
      );
    }

    // Validate word count
    const wordCount = report.split(/\s+/).length;
    if (wordCount < 50) {
      return yield* Effect.fail(
        new ReportQualityValidationError({
          field: "word_count",
          reason: "Report word count is too low",
          actual: wordCount,
          expected: 50,
        })
      );
    }

    // Check sentence count (non-blocking warning)
    const sentences = report.split(/[.!?]+/).filter((s) => s.trim().length > 0);
    if (sentences.length < 5) {
      yield* Effect.logWarning(
        `Report has very few sentences (${sentences.length}). May lack depth.`
      );
    }

    // Check for markdown structure (non-blocking warning)
    const hasHeaders = /^#+\s/m.test(report);
    if (!hasHeaders) {
      yield* Effect.logWarning(
        "Report lacks markdown headers. May not be well-structured."
      );
    }

    // Check for specific facts (non-blocking warning)
    const hasNumbers = /\d+/.test(report);
    const hasDates =
      /\b(19|20)\d{2}\b|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/i.test(
        report
      );

    if (!hasNumbers && !hasDates) {
      yield* Effect.logWarning(
        "Report lacks specific numerical data or dates. Consider adding concrete facts."
      );
    }
  });

// ============================================================================
// COMPOSITE VALIDATION
// ============================================================================

/**
 * Comprehensive validation of a complete research session
 *
 * Validates strategy, findings, sources, and report in parallel.
 * Returns a structured summary of issues and warnings.
 *
 * @param params - Research session components to validate
 * @returns Effect with validation summary
 */
export const validateResearchSession = (params: {
  readonly strategy: ResearchStrategy;
  readonly findings: ReadonlyArray<AgentFinding>;
  readonly sources: ReadonlyArray<Source>;
  readonly report: string;
}): Effect.Effect<
  {
    readonly isValid: boolean;
    readonly errors: ReadonlyArray<string>;
    readonly warnings: ReadonlyArray<string>;
  },
  never
> =>
  Effect.gen(function* () {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Validate strategy
    yield* validateResearchStrategy(params.strategy).pipe(
      Effect.catchAll((error) =>
        Effect.sync(() => {
          errors.push(`Strategy: ${error.reason}`);
        })
      )
    );

    // Validate findings in parallel
    yield* Effect.forEach(
      params.findings,
      (finding, index) =>
        validateAgentFinding(finding).pipe(
          Effect.catchAll((error) =>
            Effect.sync(() => {
              errors.push(`Finding ${index}: ${error.reason}`);
            })
          )
        ),
      { concurrency: "unbounded" }
    );

    // Validate sources in parallel
    yield* Effect.forEach(
      params.sources,
      (source, index) =>
        validateSource(source).pipe(
          Effect.catchAll((error) =>
            Effect.sync(() => {
              errors.push(`Source ${index}: ${error.reason}`);
            })
          )
        ),
      { concurrency: "unbounded" }
    );

    // Validate report
    yield* validateReportQuality(params.report).pipe(
      Effect.catchAll((error) =>
        Effect.sync(() => {
          errors.push(`Report: ${error.reason}`);
        })
      )
    );

    // Cross-validation checks
    if (params.findings.length !== params.strategy.subagent_count) {
      warnings.push(
        `Expected ${params.strategy.subagent_count} agents, got ${params.findings.length}`
      );
    }

    const totalSources = params.findings.reduce(
      (sum, f) => sum + f.sources_found,
      0
    );
    if (params.sources.length !== totalSources) {
      warnings.push(
        `Source count mismatch: extracted ${params.sources.length}, agents reported ${totalSources}`
      );
    }

    const completedAgents = params.findings.filter(
      (f) => f.status === "completed"
    ).length;
    const successRate = completedAgents / params.findings.length;
    if (successRate < 0.8) {
      warnings.push(
        `Low agent success rate: ${(successRate * 100).toFixed(1)}%`
      );
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  });
