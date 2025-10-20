/**
 * Tool Validator (Effect-based)
 *
 * Provides validation functionality for tool inputs using Effect and @effect/schema.
 * This replaces the zod-based tool-validator.ts with an idiomatic Effect implementation.
 */

import { Effect, Either } from "effect";
import {
  type ToolInputType,
  type ToolName,
  validateToolInput as validateToolInputDomain,
} from "../../domain/models/tool-inputs.js";
import {
  createErrorResult,
  createSuccessResult,
  ValidationError as ValidationErrorClass,
  ValidationResult,
} from "../../domain/models/validation-results.js";

// ============================================================================
// CORE TOOL VALIDATOR (Effect-based)
// ============================================================================

/**
 * Validate a tool input against its corresponding schema
 *
 * Returns an Effect that resolves to a ValidationResult with detailed
 * information about validation success or failure.
 *
 * @param toolName - The name of the tool
 * @param toolInput - The tool input (can be string or object)
 * @param metadata - Optional metadata about the validation context
 * @returns Effect resolving to ValidationResult
 */
export const validateToolInputEffect = (
  toolName: string,
  toolInput: unknown,
  metadata?: {
    sourceFile?: string;
    lineNumber?: number;
    timestamp?: string;
    agentName?: string;
  }
): Effect.Effect<ValidationResult, never> =>
  Effect.gen(function* () {
    // Ensure tool input is a string (JSON) or convert it
    const inputString =
      typeof toolInput === "string" ? toolInput : JSON.stringify(toolInput);

    // Validate the tool name is supported
    const supportedTools = [
      "run_blocking_subagent",
      "web_search",
      "web_fetch",
      "google_drive_search",
      "gmail_search",
      "gcal_search",
      "slack_search",
      "complete_task",
      "launch_extended_search_task",
    ];

    if (!supportedTools.includes(toolName)) {
      return createErrorResult(
        toolName,
        typeof toolInput === "object" && toolInput !== null
          ? (toolInput as Record<string, unknown>)
          : { _originalValue: toolInput },
        [
          new ValidationErrorClass({
            field: "toolName",
            message: `Unknown tool: ${toolName}`,
            code: "invalid_tool_name",
            received: toolName,
            expected: `One of: ${supportedTools.join(", ")}`,
          }),
        ]
      );
    }

    // Validate using the domain validation function
    const validationEffect = validateToolInputDomain(
      toolName as ToolName,
      inputString
    );

    // Convert the validation effect result to ValidationResult
    const result = yield* Effect.either(validationEffect);

    if (Either.isLeft(result)) {
      // Validation failed - convert ToolValidationError to ValidationResult
      const error = result.left;
      return createErrorResult(
        toolName,
        typeof toolInput === "object" && toolInput !== null
          ? (toolInput as Record<string, unknown>)
          : { _originalValue: toolInput },
        error.issues.map(
          (issue) =>
            new ValidationErrorClass({
              field: "input",
              message: issue,
              code: "validation_error",
            })
        )
      );
    }

    // Validation succeeded
    const validatedInput = result.right;

    // Convert class instance to plain object for ValidationResult
    const inputAsRecord: Record<string, unknown> = { ...validatedInput };

    const result_final = createSuccessResult(
      toolName,
      inputAsRecord,
      generateWarnings(toolName as ToolName, validatedInput)
    );

    // Add metadata if provided
    if (metadata) {
      return new ValidationResult({
        isValid: result_final.isValid,
        toolName: result_final.toolName,
        toolInput: result_final.toolInput,
        errors: result_final.errors,
        warnings: result_final.warnings,
        metadata,
      });
    }

    return result_final;
  });

/**
 * Validate multiple tool inputs in batch
 *
 * @param toolCalls - Array of tool calls to validate
 * @returns Effect resolving to array of ValidationResults
 */
export const validateBatchEffect = (
  toolCalls: Array<{
    toolName: string;
    toolInput: unknown;
    metadata?: {
      sourceFile?: string;
      lineNumber?: number;
      timestamp?: string;
      agentName?: string;
    };
  }>
): Effect.Effect<ValidationResult[], never> =>
  Effect.all(
    toolCalls.map(({ toolName, toolInput, metadata }) =>
      validateToolInputEffect(toolName, toolInput, metadata)
    ),
    { concurrency: "unbounded" }
  );

/**
 * Get list of all supported tool names
 */
export function getSupportedTools(): string[] {
  return [
    "run_blocking_subagent",
    "web_search",
    "web_fetch",
    "google_drive_search",
    "gmail_search",
    "gcal_search",
    "slack_search",
    "complete_task",
    "launch_extended_search_task",
  ];
}

/**
 * Check if a tool name is supported
 */
export function isValidTool(toolName: string): boolean {
  return getSupportedTools().includes(toolName);
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Generate warnings for potential issues that don't fail validation
 */
function generateWarnings(
  toolName: ToolName,
  toolInput: ToolInputType
): string[] {
  const warnings: string[] = [];

  switch (toolName) {
    case "run_blocking_subagent": {
      if (
        "prompt" in toolInput &&
        toolInput.prompt &&
        toolInput.prompt.length > 5000
      ) {
        warnings.push("Very long prompt may impact performance");
      }
      if (
        "name" in toolInput &&
        toolInput.name &&
        /^\d+$/.test(toolInput.name)
      ) {
        warnings.push(
          "Agent name is purely numeric, consider using descriptive name"
        );
      }
      break;
    }

    case "web_search": {
      if (
        "query" in toolInput &&
        toolInput.query &&
        toolInput.query.length < 5
      ) {
        warnings.push("Very short query may not yield good results");
      }
      break;
    }

    case "web_fetch": {
      if ("url" in toolInput && toolInput.url && toolInput.url.length > 500) {
        warnings.push("Very long URL may indicate malformed request");
      }
      break;
    }

    case "complete_task": {
      if (
        "result" in toolInput &&
        toolInput.result &&
        toolInput.result.length > 20000
      ) {
        warnings.push("Very long result may impact readability");
      }
      break;
    }
  }

  return warnings;
}
