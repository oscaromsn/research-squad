import { z } from "zod";

// ============================================================================
// VALIDATION RESULT SCHEMAS
// ============================================================================

/**
 * Individual field validation error
 */
export const ValidationErrorSchema = z.object({
  field: z.string(),
  message: z.string(),
  code: z.string(),
  received: z.unknown().optional(),
  expected: z.string().optional(),
});

/**
 * Result of validating a single tool input
 */
export const ValidationResultSchema = z.object({
  isValid: z.boolean(),
  toolName: z.string(),
  toolInput: z.record(z.string(), z.unknown()),
  errors: z.array(ValidationErrorSchema),
  warnings: z.array(z.string()).default([]),
  metadata: z
    .object({
      sourceFile: z.string().optional(),
      lineNumber: z.number().optional(),
      timestamp: z.string().optional(),
      agentName: z.string().optional(),
    })
    .optional(),
});

/**
 * Statistical information about string fields
 */
export const StringStatsSchema = z.object({
  count: z.number(),
  minLength: z.number(),
  maxLength: z.number(),
  avgLength: z.number(),
  medianLength: z.number(),
  samples: z.array(z.string()).default([]),
});

/**
 * Analysis results for a specific tool type
 */
export const ToolAnalysisSchema = z.object({
  toolName: z.string(),
  totalCalls: z.number(),
  validCalls: z.number(),
  invalidCalls: z.number(),
  validationRate: z.number(), // percentage
  fieldFrequency: z.record(z.string(), z.number()), // field name -> occurrence count
  stringStats: z.record(z.string(), StringStatsSchema), // field name -> string statistics
  commonErrors: z.record(z.string(), z.number()), // error message -> occurrence count
  dataTypes: z.record(z.string(), z.record(z.string(), z.number())), // field name -> type -> count
});

/**
 * Comprehensive validation summary across all tools and files
 */
export const ValidationSummarySchema = z.object({
  totalFiles: z.number(),
  totalToolCalls: z.number(),
  totalValidCalls: z.number(),
  totalInvalidCalls: z.number(),
  overallValidationRate: z.number(),
  toolAnalysis: z.record(z.string(), ToolAnalysisSchema), // tool name -> analysis
  fileResults: z.array(
    z.object({
      filename: z.string(),
      toolCallCount: z.number(),
      validCount: z.number(),
      invalidCount: z.number(),
    })
  ),
  executionTime: z.number(), // milliseconds
  timestamp: z.string(),
});

/**
 * HAR file analysis result
 */
export const HarAnalysisSchema = z.object({
  filename: z.string(),
  totalRequests: z.number(),
  claudeApiRequests: z.number(),
  toolCallRequests: z.number(),
  uniqueUrls: z.array(z.string()),
  requestsByMethod: z.record(z.string(), z.number()),
  errors: z.array(z.string()),
});

/**
 * Cross-validation result between JSON logs and HAR files
 */
export const CrossValidationResultSchema = z.object({
  jsonFile: z.string(),
  harFile: z.string(),
  jsonToolCalls: z.number(),
  harToolCalls: z.number(),
  matchedCalls: z.number(),
  missingInHar: z.number(),
  extraInHar: z.number(),
  consistencyRate: z.number(), // percentage
  discrepancies: z.array(
    z.object({
      type: z.enum(["missing_in_har", "extra_in_har", "parameter_mismatch"]),
      toolName: z.string(),
      description: z.string(),
    })
  ),
});

// ============================================================================
// TYPE EXPORTS
// ============================================================================

export type ValidationError = z.infer<typeof ValidationErrorSchema>;
export type ValidationResult = z.infer<typeof ValidationResultSchema>;
export type StringStats = z.infer<typeof StringStatsSchema>;
export type ToolAnalysis = z.infer<typeof ToolAnalysisSchema>;
export type ValidationSummary = z.infer<typeof ValidationSummarySchema>;
export type HarAnalysis = z.infer<typeof HarAnalysisSchema>;
export type CrossValidationResult = z.infer<typeof CrossValidationResultSchema>;

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Create an empty validation result
 */
export function createValidationResult(
  toolName: string,
  toolInput: Record<string, unknown>,
  isValid: boolean = false
): ValidationResult {
  return {
    isValid,
    toolName,
    toolInput,
    errors: [],
    warnings: [],
  };
}

/**
 * Create an error validation result
 */
export function createErrorResult(
  toolName: string,
  toolInput: Record<string, unknown>,
  errors: ValidationError[]
): ValidationResult {
  return {
    isValid: false,
    toolName,
    toolInput,
    errors,
    warnings: [],
  };
}

/**
 * Create a successful validation result
 */
export function createSuccessResult(
  toolName: string,
  toolInput: Record<string, unknown>,
  warnings: string[] = []
): ValidationResult {
  return {
    isValid: true,
    toolName,
    toolInput,
    errors: [],
    warnings,
  };
}
