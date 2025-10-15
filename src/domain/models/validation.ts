import { Schema } from "effect";

// ============================================================================
// VALIDATION ERROR SCHEMAS
// ============================================================================

/**
 * Individual field validation error
 * Represents a single validation failure for a specific field
 */
export class ValidationError extends Schema.Class<ValidationError>(
  "ValidationError"
)({
  field: Schema.String.pipe(
    Schema.annotations({
      description: "Name of the field that failed validation",
    })
  ),
  message: Schema.String.pipe(
    Schema.annotations({
      description: "Human-readable error message",
    })
  ),
  code: Schema.String.pipe(
    Schema.annotations({
      description: "Error code for programmatic handling",
    })
  ),
  received: Schema.optional(
    Schema.Unknown.pipe(
      Schema.annotations({
        description: "Actual value that was received",
      })
    )
  ),
  expected: Schema.optional(
    Schema.String.pipe(
      Schema.annotations({
        description: "Expected value or format description",
      })
    )
  ),
}) {}

/**
 * Metadata for validation context
 */
export class ValidationMetadata extends Schema.Class<ValidationMetadata>(
  "ValidationMetadata"
)({
  sourceFile: Schema.optional(Schema.String),
  lineNumber: Schema.optional(
    Schema.Number.pipe(Schema.int(), Schema.positive())
  ),
  timestamp: Schema.optional(Schema.String),
  agentName: Schema.optional(Schema.String),
}) {}

/**
 * Result of validating a single tool input
 */
export class ValidationResult extends Schema.Class<ValidationResult>(
  "ValidationResult"
)({
  isValid: Schema.Boolean.pipe(
    Schema.annotations({
      description: "Whether the tool input passed validation",
    })
  ),
  toolName: Schema.String.pipe(
    Schema.annotations({
      description: "Name of the tool being validated",
    })
  ),
  toolInput: Schema.Record({
    key: Schema.String,
    value: Schema.Unknown,
  }).pipe(
    Schema.annotations({
      description: "The tool input data that was validated",
    })
  ),
  errors: Schema.Array(ValidationError).pipe(
    Schema.annotations({
      description: "List of validation errors, empty if valid",
    })
  ),
  warnings: Schema.Array(Schema.String).pipe(
    Schema.annotations({
      description: "Non-critical warnings about the input",
    })
  ),
  metadata: Schema.optional(ValidationMetadata),
}) {}

// ============================================================================
// STATISTICAL ANALYSIS SCHEMAS
// ============================================================================

/**
 * Statistical information about string fields
 */
export class StringStats extends Schema.Class<StringStats>("StringStats")({
  count: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Total number of string values analyzed",
    })
  ),
  minLength: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Minimum string length observed",
    })
  ),
  maxLength: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Maximum string length observed",
    })
  ),
  avgLength: Schema.Number.pipe(
    Schema.nonNegative(),
    Schema.annotations({
      description: "Average string length",
    })
  ),
  medianLength: Schema.Number.pipe(
    Schema.nonNegative(),
    Schema.annotations({
      description: "Median string length",
    })
  ),
  samples: Schema.Array(Schema.String).pipe(
    Schema.annotations({
      description: "Sample string values for reference",
    })
  ),
}) {}

/**
 * Analysis results for a specific tool type
 */
export class ToolAnalysis extends Schema.Class<ToolAnalysis>("ToolAnalysis")({
  toolName: Schema.String.pipe(
    Schema.annotations({
      description: "Name of the analyzed tool",
    })
  ),
  totalCalls: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Total number of calls to this tool",
    })
  ),
  validCalls: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Number of valid calls",
    })
  ),
  invalidCalls: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Number of invalid calls",
    })
  ),
  validationRate: Schema.Number.pipe(
    Schema.between(0, 100),
    Schema.annotations({
      description: "Validation success rate as percentage",
    })
  ),
  fieldFrequency: Schema.Record({
    key: Schema.String,
    value: Schema.Number.pipe(Schema.int(), Schema.nonNegative()),
  }).pipe(
    Schema.annotations({
      description: "Frequency of each field appearing",
    })
  ),
  stringStats: Schema.Record({
    key: Schema.String,
    value: StringStats,
  }).pipe(
    Schema.annotations({
      description: "Statistical analysis of string fields",
    })
  ),
  commonErrors: Schema.Record({
    key: Schema.String,
    value: Schema.Number.pipe(Schema.int(), Schema.nonNegative()),
  }).pipe(
    Schema.annotations({
      description: "Frequency of common error messages",
    })
  ),
  dataTypes: Schema.Record({
    key: Schema.String,
    value: Schema.Record({
      key: Schema.String,
      value: Schema.Number.pipe(Schema.int(), Schema.nonNegative()),
    }),
  }).pipe(
    Schema.annotations({
      description: "Distribution of data types for each field",
    })
  ),
}) {}

/**
 * File-level validation result summary
 */
export class FileValidationResult extends Schema.Class<FileValidationResult>(
  "FileValidationResult"
)({
  filename: Schema.String,
  toolCallCount: Schema.Number.pipe(Schema.int(), Schema.nonNegative()),
  validCount: Schema.Number.pipe(Schema.int(), Schema.nonNegative()),
  invalidCount: Schema.Number.pipe(Schema.int(), Schema.nonNegative()),
}) {}

/**
 * Comprehensive validation summary across all tools and files
 */
export class ValidationSummary extends Schema.Class<ValidationSummary>(
  "ValidationSummary"
)({
  totalFiles: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Total number of files analyzed",
    })
  ),
  totalToolCalls: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Total number of tool calls across all files",
    })
  ),
  totalValidCalls: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Total number of valid tool calls",
    })
  ),
  totalInvalidCalls: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Total number of invalid tool calls",
    })
  ),
  overallValidationRate: Schema.Number.pipe(
    Schema.between(0, 100),
    Schema.annotations({
      description: "Overall validation success rate as percentage",
    })
  ),
  toolAnalysis: Schema.Record({
    key: Schema.String,
    value: ToolAnalysis,
  }).pipe(
    Schema.annotations({
      description: "Per-tool analysis results",
    })
  ),
  fileResults: Schema.Array(FileValidationResult).pipe(
    Schema.annotations({
      description: "Per-file validation results",
    })
  ),
  executionTime: Schema.Number.pipe(
    Schema.nonNegative(),
    Schema.annotations({
      description: "Total execution time in milliseconds",
    })
  ),
  timestamp: Schema.String.pipe(
    Schema.annotations({
      description: "ISO timestamp of when validation was performed",
    })
  ),
}) {}

// ============================================================================
// HAR FILE ANALYSIS SCHEMAS
// ============================================================================

/**
 * HAR file analysis result
 */
export class HarAnalysis extends Schema.Class<HarAnalysis>("HarAnalysis")({
  filename: Schema.String.pipe(
    Schema.annotations({
      description: "Name of the HAR file analyzed",
    })
  ),
  totalRequests: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Total number of HTTP requests in the HAR",
    })
  ),
  claudeApiRequests: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Number of requests to Claude API",
    })
  ),
  toolCallRequests: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Number of tool call requests identified",
    })
  ),
  uniqueUrls: Schema.Array(Schema.String).pipe(
    Schema.annotations({
      description: "List of unique URLs found in the HAR",
    })
  ),
  requestsByMethod: Schema.Record({
    key: Schema.String,
    value: Schema.Number.pipe(Schema.int(), Schema.nonNegative()),
  }).pipe(
    Schema.annotations({
      description: "Count of requests grouped by HTTP method",
    })
  ),
  errors: Schema.Array(Schema.String).pipe(
    Schema.annotations({
      description: "List of errors encountered during analysis",
    })
  ),
}) {}

/**
 * Discrepancy types for cross-validation
 */
export const DiscrepancyType = Schema.Literal(
  "missing_in_har",
  "extra_in_har",
  "parameter_mismatch"
);

/**
 * Individual discrepancy found during cross-validation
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
  jsonFile: Schema.String.pipe(
    Schema.annotations({
      description: "Path to the JSON log file",
    })
  ),
  harFile: Schema.String.pipe(
    Schema.annotations({
      description: "Path to the HAR file",
    })
  ),
  jsonToolCalls: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Number of tool calls found in JSON",
    })
  ),
  harToolCalls: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Number of tool calls found in HAR",
    })
  ),
  matchedCalls: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Number of matched tool calls between JSON and HAR",
    })
  ),
  missingInHar: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Tool calls present in JSON but missing in HAR",
    })
  ),
  extraInHar: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Tool calls present in HAR but not in JSON",
    })
  ),
  consistencyRate: Schema.Number.pipe(
    Schema.between(0, 100),
    Schema.annotations({
      description: "Consistency rate as percentage",
    })
  ),
  discrepancies: Schema.Array(Discrepancy).pipe(
    Schema.annotations({
      description: "List of identified discrepancies",
    })
  ),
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
