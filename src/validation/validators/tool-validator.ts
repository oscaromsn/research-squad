import { type ZodIssue, z } from "zod";
import {
  ToolInputSchemas,
  type ToolInputType,
  type ToolName,
} from "../schemas/tool-input-schemas.js";
import {
  createErrorResult,
  createSuccessResult,
  type ValidationError,
  type ValidationResult,
} from "../schemas/validation-result-schemas.js";

// Re-export ValidationResult for external use
export type { ValidationResult };

// ============================================================================
// CORE TOOL VALIDATOR
// ============================================================================

export class ToolValidator {
  /**
   * Validate a tool input against its corresponding schema
   */
  public validateToolInput(
    toolName: string,
    toolInput: unknown,
    metadata?: {
      sourceFile?: string;
      lineNumber?: number;
      timestamp?: string;
      agentName?: string;
    }
  ): ValidationResult {
    // Check if tool name is valid
    if (!this.isValidToolName(toolName)) {
      return createErrorResult(toolName, this.ensureRecord(toolInput), [
        {
          field: "toolName",
          message: `Unknown tool: ${toolName}`,
          code: "invalid_tool_name",
          received: toolName,
          expected: `One of: ${Object.keys(ToolInputSchemas).join(", ")}`,
        },
      ]);
    }

    // Ensure tool input is an object
    if (!this.isRecord(toolInput)) {
      return createErrorResult(toolName, this.ensureRecord(toolInput), [
        {
          field: "toolInput",
          message: `Tool input must be an object, got ${typeof toolInput}`,
          code: "invalid_input_type",
          received: typeof toolInput,
          expected: "object",
        },
      ]);
    }

    // Get the appropriate schema
    const schema = ToolInputSchemas[toolName as ToolName];

    try {
      // Validate against schema
      const validatedInput = schema.parse(toolInput);

      // Create successful result
      const result = createSuccessResult(toolName, validatedInput);

      // Add metadata if provided
      if (metadata) {
        result.metadata = metadata;
      }

      // Add warnings for potential issues
      result.warnings = this.generateWarnings(
        toolName as ToolName,
        validatedInput
      );

      return result;
    } catch (error) {
      if (error instanceof z.ZodError) {
        const validationErrors = this.convertZodErrors(error);
        const result = createErrorResult(toolName, toolInput, validationErrors);

        // Add metadata if provided
        if (metadata) {
          result.metadata = metadata;
        }

        return result;
      }

      // Unexpected error
      return createErrorResult(toolName, toolInput, [
        {
          field: "unknown",
          message: `Unexpected validation error: ${error instanceof Error ? error.message : String(error)}`,
          code: "unexpected_error",
        },
      ]);
    }
  }

  /**
   * Validate multiple tool inputs in batch
   */
  public validateBatch(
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
  ): ValidationResult[] {
    return toolCalls.map(({ toolName, toolInput, metadata }) =>
      this.validateToolInput(toolName, toolInput, metadata)
    );
  }

  /**
   * Get validation schema for a specific tool
   */
  public getSchemaForTool(toolName: string): z.ZodSchema | null {
    if (!this.isValidToolName(toolName)) {
      return null;
    }
    return ToolInputSchemas[toolName as ToolName];
  }

  /**
   * Get list of all supported tool names
   */
  public getSupportedTools(): string[] {
    return Object.keys(ToolInputSchemas);
  }

  /**
   * Check if a tool name is valid
   */
  private isValidToolName(toolName: string): toolName is ToolName {
    return toolName in ToolInputSchemas;
  }

  /**
   * Type guard to check if value is a record
   */
  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  /**
   * Ensure value is a record (convert if necessary)
   */
  private ensureRecord(value: unknown): Record<string, unknown> {
    if (this.isRecord(value)) {
      return value;
    }
    return { _originalValue: value };
  }

  /**
   * Convert Zod validation errors to our ValidationError format
   */
  private convertZodErrors(zodError: z.ZodError): ValidationError[] {
    return zodError.issues.map((issue: ZodIssue) => ({
      field: issue.path.join(".") || "root",
      message: issue.message,
      code: issue.code,
      received: "received" in issue ? issue.received : undefined,
      expected: this.getExpectedFromIssue(issue),
    }));
  }

  /**
   * Extract expected value description from Zod issue
   */
  private getExpectedFromIssue(issue: ZodIssue): string {
    switch (issue.code) {
      case "invalid_type":
        return issue.expected;
      case "too_small":
        return `minimum ${issue.minimum}`;
      case "too_big":
        return `maximum ${issue.maximum}`;
      case "custom":
        return "valid value";
      default:
        // Handle all other issue codes
        return "valid value";
    }
  }

  /**
   * Generate warnings for potential issues that don't fail validation
   */
  private generateWarnings(
    toolName: ToolName,
    toolInput: ToolInputType
  ): string[] {
    const warnings: string[] = [];

    switch (toolName) {
      case "run_blocking_subagent": {
        // Use 'in' operator to narrow the union type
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
}

// ============================================================================
// SINGLETON INSTANCE
// ============================================================================

/**
 * Default tool validator instance
 */
export const toolValidator = new ToolValidator();

// ============================================================================
// CONVENIENCE FUNCTIONS
// ============================================================================

/**
 * Validate a single tool input (convenience function)
 */
export function validateToolInput(
  toolName: string,
  toolInput: unknown,
  metadata?: {
    sourceFile?: string;
    lineNumber?: number;
    timestamp?: string;
    agentName?: string;
  }
): ValidationResult {
  return toolValidator.validateToolInput(toolName, toolInput, metadata);
}

/**
 * Validate multiple tool inputs (convenience function)
 */
export function validateToolInputs(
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
): ValidationResult[] {
  return toolValidator.validateBatch(toolCalls);
}

/**
 * Check if a tool name is supported
 */
export function isValidTool(toolName: string): boolean {
  return toolValidator.getSupportedTools().includes(toolName);
}

/**
 * Get all supported tool names
 */
export function getSupportedTools(): string[] {
  return toolValidator.getSupportedTools();
}
