import { Schema } from "effect";

// ============================================================================
// VALIDATION RESULT SCHEMAS (@effect/schema)
// ============================================================================

/**
 * Individual field validation error
 */
export class ValidationError extends Schema.Class<ValidationError>(
  "ValidationError"
)({
  field: Schema.String,
  message: Schema.String,
  code: Schema.String,
  received: Schema.optional(Schema.Unknown),
  expected: Schema.optional(Schema.String),
}) {}

/**
 * Result of validating a single tool input
 */
export class ValidationResult extends Schema.Class<ValidationResult>(
  "ValidationResult"
)({
  isValid: Schema.Boolean,
  toolName: Schema.String,
  toolInput: Schema.Record({ key: Schema.String, value: Schema.Unknown }),
  errors: Schema.Array(Schema.asSchema(ValidationError)),
  warnings: Schema.Array(Schema.String),
  metadata: Schema.optional(
    Schema.Struct({
      sourceFile: Schema.optional(Schema.String),
      lineNumber: Schema.optional(Schema.Number),
      timestamp: Schema.optional(Schema.String),
      agentName: Schema.optional(Schema.String),
    })
  ),
}) {}

/**
 * Statistical information about string fields
 */
export class StringStats extends Schema.Class<StringStats>("StringStats")({
  count: Schema.Number,
  minLength: Schema.Number,
  maxLength: Schema.Number,
  avgLength: Schema.Number,
  medianLength: Schema.Number,
  samples: Schema.Array(Schema.String),
}) {}

/**
 * Analysis results for a specific tool type
 */
export class ToolAnalysis extends Schema.Class<ToolAnalysis>("ToolAnalysis")({
  toolName: Schema.String,
  totalCalls: Schema.Number,
  validCalls: Schema.Number,
  invalidCalls: Schema.Number,
  validationRate: Schema.Number, // percentage
  fieldFrequency: Schema.Record({ key: Schema.String, value: Schema.Number }), // field name -> occurrence count
  stringStats: Schema.Record({
    key: Schema.String,
    value: Schema.asSchema(StringStats),
  }), // field name -> string statistics
  commonErrors: Schema.Record({ key: Schema.String, value: Schema.Number }), // error message -> occurrence count
  dataTypes: Schema.Record({
    key: Schema.String,
    value: Schema.Record({ key: Schema.String, value: Schema.Number }),
  }), // field name -> type -> count
}) {}

/**
 * File-level validation result summary
 */
export class FileResult extends Schema.Class<FileResult>("FileResult")({
  filename: Schema.String,
  toolCallCount: Schema.Number,
  validCount: Schema.Number,
  invalidCount: Schema.Number,
}) {}

/**
 * Comprehensive validation summary across all tools and files
 */
export class ValidationSummary extends Schema.Class<ValidationSummary>(
  "ValidationSummary"
)({
  totalFiles: Schema.Number,
  totalToolCalls: Schema.Number,
  totalValidCalls: Schema.Number,
  totalInvalidCalls: Schema.Number,
  overallValidationRate: Schema.Number,
  toolAnalysis: Schema.Record({
    key: Schema.String,
    value: Schema.asSchema(ToolAnalysis),
  }), // tool name -> analysis
  fileResults: Schema.Array(Schema.asSchema(FileResult)),
  executionTime: Schema.Number, // milliseconds
  timestamp: Schema.String,
}) {}

/**
 * HAR file analysis result
 */
export class HarAnalysis extends Schema.Class<HarAnalysis>("HarAnalysis")({
  filename: Schema.String,
  totalRequests: Schema.Number,
  claudeApiRequests: Schema.Number,
  toolCallRequests: Schema.Number,
  uniqueUrls: Schema.Array(Schema.String),
  requestsByMethod: Schema.Record({ key: Schema.String, value: Schema.Number }),
  errors: Schema.Array(Schema.String),
}) {}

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
 */
export class Discrepancy extends Schema.Class<Discrepancy>("Discrepancy")({
  type: DiscrepancyType,
  toolName: Schema.String,
  description: Schema.String,
}) {}

/**
 * Cross-validation result between JSON logs and HAR files
 */
export class CrossValidationResult extends Schema.Class<CrossValidationResult>(
  "CrossValidationResult"
)({
  jsonFile: Schema.String,
  harFile: Schema.String,
  jsonToolCalls: Schema.Number,
  harToolCalls: Schema.Number,
  matchedCalls: Schema.Number,
  missingInHar: Schema.Number,
  extraInHar: Schema.Number,
  consistencyRate: Schema.Number, // percentage
  discrepancies: Schema.Array(Schema.asSchema(Discrepancy)),
}) {}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Create an empty validation result
 */
export function createValidationResult(
  toolName: string,
  toolInput: Record<string, unknown>,
  isValid = false
): ValidationResult {
  return new ValidationResult({
    isValid,
    toolName,
    toolInput,
    errors: [],
    warnings: [],
  });
}

/**
 * Create an error validation result
 */
export function createErrorResult(
  toolName: string,
  toolInput: Record<string, unknown>,
  errors: ValidationError[]
): ValidationResult {
  return new ValidationResult({
    isValid: false,
    toolName,
    toolInput,
    errors,
    warnings: [],
  });
}

/**
 * Create a successful validation result
 */
export function createSuccessResult(
  toolName: string,
  toolInput: Record<string, unknown>,
  warnings: string[] = []
): ValidationResult {
  return new ValidationResult({
    isValid: true,
    toolName,
    toolInput,
    errors: [],
    warnings,
  });
}
