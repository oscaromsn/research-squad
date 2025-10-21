import { Schema } from "effect";

// ============================================================================
// VALIDATION RESULT SCHEMAS (@effect/schema)
// ============================================================================

/**
 * Individual field validation error
 *
 * Uses Schema.Struct as this is a plain DTO without methods.
 */
export const ValidationError = Schema.Struct({
  field: Schema.String,
  message: Schema.String,
  code: Schema.String,
  received: Schema.optional(Schema.Unknown),
  expected: Schema.optional(Schema.String),
});
export type ValidationError = Schema.Schema.Type<typeof ValidationError>;

/**
 * Result of validating a single tool input
 *
 * Uses Schema.Struct as this is a plain DTO without methods.
 */
export const ValidationResult = Schema.Struct({
  isValid: Schema.Boolean,
  toolName: Schema.String,
  toolInput: Schema.Record({ key: Schema.String, value: Schema.Unknown }),
  errors: Schema.Array(ValidationError),
  warnings: Schema.Array(Schema.String),
  metadata: Schema.optional(
    Schema.Struct({
      sourceFile: Schema.optional(Schema.String),
      lineNumber: Schema.optional(Schema.Number),
      timestamp: Schema.optional(Schema.String),
      agentName: Schema.optional(Schema.String),
    })
  ),
});
export type ValidationResult = Schema.Schema.Type<typeof ValidationResult>;

/**
 * Statistical information about string fields
 *
 * Uses Schema.Struct as this is a plain DTO without methods.
 */
export const StringStats = Schema.Struct({
  count: Schema.Number,
  minLength: Schema.Number,
  maxLength: Schema.Number,
  avgLength: Schema.Number,
  medianLength: Schema.Number,
  samples: Schema.Array(Schema.String),
});
export type StringStats = Schema.Schema.Type<typeof StringStats>;

/**
 * Analysis results for a specific tool type
 *
 * Uses Schema.Struct as this is a plain DTO without methods.
 */
export const ToolAnalysis = Schema.Struct({
  toolName: Schema.String,
  totalCalls: Schema.Number,
  validCalls: Schema.Number,
  invalidCalls: Schema.Number,
  validationRate: Schema.Number, // percentage
  fieldFrequency: Schema.Record({ key: Schema.String, value: Schema.Number }), // field name -> occurrence count
  stringStats: Schema.Record({
    key: Schema.String,
    value: StringStats,
  }), // field name -> string statistics
  commonErrors: Schema.Record({ key: Schema.String, value: Schema.Number }), // error message -> occurrence count
  dataTypes: Schema.Record({
    key: Schema.String,
    value: Schema.Record({ key: Schema.String, value: Schema.Number }),
  }), // field name -> type -> count
});
export type ToolAnalysis = Schema.Schema.Type<typeof ToolAnalysis>;

/**
 * File-level validation result summary
 *
 * Uses Schema.Struct as this is a plain DTO without methods.
 */
export const FileResult = Schema.Struct({
  filename: Schema.String,
  toolCallCount: Schema.Number,
  validCount: Schema.Number,
  invalidCount: Schema.Number,
});
export type FileResult = Schema.Schema.Type<typeof FileResult>;

/**
 * Comprehensive validation summary across all tools and files
 *
 * Uses Schema.Struct as this is a plain DTO without methods.
 */
export const ValidationSummary = Schema.Struct({
  totalFiles: Schema.Number,
  totalToolCalls: Schema.Number,
  totalValidCalls: Schema.Number,
  totalInvalidCalls: Schema.Number,
  overallValidationRate: Schema.Number,
  toolAnalysis: Schema.Record({
    key: Schema.String,
    value: ToolAnalysis,
  }), // tool name -> analysis
  fileResults: Schema.Array(FileResult),
  executionTime: Schema.Number, // milliseconds
  timestamp: Schema.String,
});
export type ValidationSummary = Schema.Schema.Type<typeof ValidationSummary>;

/**
 * HAR file analysis result
 *
 * Uses Schema.Struct as this is a plain DTO without methods.
 */
export const HarAnalysis = Schema.Struct({
  filename: Schema.String,
  totalRequests: Schema.Number,
  claudeApiRequests: Schema.Number,
  toolCallRequests: Schema.Number,
  uniqueUrls: Schema.Array(Schema.String),
  requestsByMethod: Schema.Record({ key: Schema.String, value: Schema.Number }),
  errors: Schema.Array(Schema.String),
});
export type HarAnalysis = Schema.Schema.Type<typeof HarAnalysis>;

/**
 * Discrepancy type for cross-validation
 */
export const DiscrepancyType = Schema.Literal(
  "missing_in_har",
  "extra_in_har",
  "parameter_mismatch"
);

/**
 * Individual discrepancy in cross-validation
 *
 * Uses Schema.Struct as this is a plain DTO without methods.
 */
export const Discrepancy = Schema.Struct({
  type: DiscrepancyType,
  toolName: Schema.String,
  description: Schema.String,
});
export type Discrepancy = Schema.Schema.Type<typeof Discrepancy>;

/**
 * Cross-validation result between JSON logs and HAR files
 *
 * Uses Schema.Struct as this is a plain DTO without methods.
 */
export const CrossValidationResult = Schema.Struct({
  jsonFile: Schema.String,
  harFile: Schema.String,
  jsonToolCalls: Schema.Number,
  harToolCalls: Schema.Number,
  matchedCalls: Schema.Number,
  missingInHar: Schema.Number,
  extraInHar: Schema.Number,
  consistencyRate: Schema.Number, // percentage
  discrepancies: Schema.Array(Discrepancy),
});
export type CrossValidationResult = Schema.Schema.Type<
  typeof CrossValidationResult
>;

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Create an empty validation result
 *
 * Note: No 'new' needed with Schema.Struct - returns plain object
 */
export function createValidationResult(
  toolName: string,
  toolInput: Record<string, unknown>,
  isValid = false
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
 *
 * Note: No 'new' needed with Schema.Struct - returns plain object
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
 *
 * Note: No 'new' needed with Schema.Struct - returns plain object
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
