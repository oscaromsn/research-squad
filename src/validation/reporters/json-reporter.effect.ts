/**
 * JSON Reporter (Effect-based)
 *
 * Generates JSON reports for validation and parsing results using FileSystem service.
 * This is the Effect-native version that replaces the promise-based json-reporter.ts.
 */

import { FileSystem, Path } from "@effect/platform";
import { Effect } from "effect";
import type { ValidationResults } from "../../core/schemas/index.js";
import type {
  OverallStatistics,
  ToolStatistics,
} from "../analyzers/stats-analyzer.js";
import type { HarParseResult } from "../parsers/har-parser.effect.js";
import type { JsonParseResult } from "../parsers/json-parser.effect.js";

type ValidationResult = ValidationResults.ValidationResult;

// ============================================================================
// JSON REPORT INTERFACES
// ============================================================================

export interface ValidationReport {
  metadata: {
    generatedAt: string;
    version: string;
    executionTime: number;
    reportType: "validation";
  };
  summary: OverallStatistics;
  toolStatistics: Record<string, ToolStatistics>;
  fileResults: Array<{
    filename: string;
    success: boolean;
    toolCallCount: number;
    validCount: number;
    invalidCount: number;
    errors: string[];
  }>;
  validationResults: ValidationResult[];
  samples: {
    validSamples: Array<{
      toolName: string;
      toolInput: Record<string, unknown>;
      sourceFile?: string | undefined;
    }>;
    invalidSamples: Array<{
      toolName: string;
      toolInput: Record<string, unknown>;
      errors: string[];
      sourceFile?: string | undefined;
    }>;
  };
}

export interface ParseReport {
  metadata: {
    generatedAt: string;
    version: string;
    executionTime: number;
    reportType: "parsing";
  };
  jsonResults: JsonParseResult[];
  harResults?: HarParseResult[] | undefined;
  summary: {
    totalJsonFiles: number;
    successfulJsonFiles: number;
    failedJsonFiles: number;
    totalHarFiles: number;
    successfulHarFiles: number;
    failedHarFiles: number;
    totalToolCallsExtracted: number;
    totalHttpRequestsProcessed: number;
    toolCallDistribution: Record<string, number>;
  };
}

export interface CombinedReport {
  metadata: {
    generatedAt: string;
    version: string;
    executionTime: number;
    reportType: "combined";
  };
  validation: ValidationReport;
  parsing: ParseReport;
  crossValidation?: {
    consistencyRate: number;
    discrepancies: Array<{
      type: string;
      description: string;
      severity: "error" | "warning" | "info";
    }>;
  };
}

// ============================================================================
// CONSTANTS
// ============================================================================

const REPORTER_VERSION = "1.0.0";

// ============================================================================
// HELPER FUNCTIONS (Pure - no file I/O)
// ============================================================================

function ensureJsonExtension(filePath: string): string {
  return filePath.endsWith(".json") ? filePath : `${filePath}.json`;
}

function generateSamples(
  validationResults: ValidationResult[]
): ValidationReport["samples"] {
  const validResults = validationResults.filter((r) => r.isValid);
  const invalidResults = validationResults.filter((r) => !r.isValid);

  const validSamples: ValidationReport["samples"]["validSamples"] = [];
  const invalidSamples: ValidationReport["samples"]["invalidSamples"] = [];

  const toolGroups = groupResultsByTool(validResults);
  for (const [toolName, results] of Object.entries(toolGroups)) {
    for (const result of results.slice(0, 5)) {
      validSamples.push({
        toolName,
        toolInput: result.toolInput,
        sourceFile: result.metadata?.sourceFile,
      });
    }
  }

  const invalidToolGroups = groupResultsByTool(invalidResults);
  for (const [toolName, results] of Object.entries(invalidToolGroups)) {
    for (const result of results.slice(0, 5)) {
      invalidSamples.push({
        toolName,
        toolInput: result.toolInput,
        errors: result.errors.map((e) => e.message),
        sourceFile: result.metadata?.sourceFile,
      });
    }
  }

  return { validSamples, invalidSamples };
}

function generateParseSummary(
  jsonResults: JsonParseResult[],
  harResults?: HarParseResult[]
): ParseReport["summary"] {
  const toolCallDistribution: Record<string, number> = {};

  for (const result of jsonResults) {
    for (const toolCall of result.toolCalls) {
      toolCallDistribution[toolCall.toolName] =
        (toolCallDistribution[toolCall.toolName] || 0) + 1;
    }
  }

  return {
    totalJsonFiles: jsonResults.length,
    successfulJsonFiles: jsonResults.filter((r) => r.success).length,
    failedJsonFiles: jsonResults.filter((r) => !r.success).length,
    totalHarFiles: harResults?.length || 0,
    successfulHarFiles: harResults?.filter((r) => r.success).length || 0,
    failedHarFiles: harResults?.filter((r) => !r.success).length || 0,
    totalToolCallsExtracted: jsonResults.reduce(
      (sum, r) => sum + r.toolCalls.length,
      0
    ),
    totalHttpRequestsProcessed:
      harResults?.reduce((sum, r) => sum + r.totalRequests, 0) || 0,
    toolCallDistribution,
  };
}

function groupResultsByTool(
  results: ValidationResult[]
): Record<string, ValidationResult[]> {
  const grouped: Record<string, ValidationResult[]> = {};
  for (const result of results) {
    if (!grouped[result.toolName]) {
      grouped[result.toolName] = [];
    }
    grouped[result.toolName]?.push(result);
  }
  return grouped;
}

function extractTopErrors(
  toolStatistics: Record<string, ToolStatistics>
): Array<{
  error: string;
  count: number;
  tools: string[];
}> {
  const errorCounts: Record<string, { count: number; tools: Set<string> }> = {};

  for (const [toolName, stats] of Object.entries(toolStatistics)) {
    for (const error of stats.commonErrors) {
      if (!errorCounts[error.error]) {
        errorCounts[error.error] = { count: 0, tools: new Set() };
      }
      const errorEntry = errorCounts[error.error];
      if (errorEntry) {
        errorEntry.count += error.count;
        errorEntry.tools.add(toolName);
      }
    }
  }

  return Object.entries(errorCounts)
    .map(([error, { count, tools }]) => ({
      error,
      count,
      tools: Array.from(tools),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
}

export function mergeSummaryStats(
  summaries: OverallStatistics[]
): OverallStatistics {
  if (summaries.length === 0) {
    throw new Error("Cannot merge empty summaries array");
  }

  const firstSummary = summaries[0];
  if (!firstSummary) {
    throw new Error(
      "Unexpected: array length > 0 but first element is undefined"
    );
  }
  const merged = { ...firstSummary };

  for (const summary of summaries.slice(1)) {
    merged.totalFiles += summary.totalFiles;
    merged.totalToolCalls += summary.totalToolCalls;
    merged.totalValidCalls += summary.totalValidCalls;
    merged.totalInvalidCalls += summary.totalInvalidCalls;
    merged.executionTime += summary.executionTime;

    for (const [tool, count] of Object.entries(summary.toolDistribution)) {
      merged.toolDistribution[tool] =
        (merged.toolDistribution[tool] || 0) + count;
    }
  }

  merged.overallValidationRate =
    merged.totalToolCalls > 0
      ? (merged.totalValidCalls / merged.totalToolCalls) * 100
      : 0;

  merged.timestamp = new Date().toISOString();

  return merged;
}

export function mergeToolStatistics(
  toolStats: Record<string, ToolStatistics>[]
): Record<string, ToolStatistics> {
  const merged: Record<string, ToolStatistics> = {};

  for (const stats of toolStats) {
    for (const [toolName, toolStat] of Object.entries(stats)) {
      if (!merged[toolName]) {
        merged[toolName] = { ...toolStat };
      } else {
        merged[toolName].totalCalls += toolStat.totalCalls;
        merged[toolName].validCalls += toolStat.validCalls;
        merged[toolName].invalidCalls += toolStat.invalidCalls;

        merged[toolName].validationRate =
          merged[toolName].totalCalls > 0
            ? (merged[toolName].validCalls / merged[toolName].totalCalls) * 100
            : 0;
        merged[toolName].errorRate =
          merged[toolName].totalCalls > 0
            ? (merged[toolName].invalidCalls / merged[toolName].totalCalls) *
              100
            : 0;
      }
    }
  }

  return merged;
}

export function mergeSamples(
  samples: ValidationReport["samples"][]
): ValidationReport["samples"] {
  return {
    validSamples: samples.flatMap((s) => s.validSamples).slice(0, 50),
    invalidSamples: samples.flatMap((s) => s.invalidSamples).slice(0, 50),
  };
}

function extractAllErrors(
  toolStatistics: Record<string, ToolStatistics>
): Array<{ message: string; count: number }> {
  const allErrors: Array<{ message: string; count: number }> = [];

  for (const stats of Object.values(toolStatistics)) {
    for (const error of stats.commonErrors) {
      allErrors.push({ message: error.error, count: error.count });
    }
  }

  return allErrors.sort((a, b) => b.count - a.count);
}

function generateComparisonSummary(comparison: {
  improved: boolean;
  validationRateDiff: number;
  toolCallsDiff: number;
  newErrors: string[];
  resolvedErrors: string[];
}): string {
  const parts: string[] = [];

  if (comparison.improved) {
    parts.push("✅ Overall improvement detected");
  } else {
    parts.push("❌ Regression detected");
  }

  parts.push(
    `Validation rate: ${comparison.validationRateDiff > 0 ? "+" : ""}${comparison.validationRateDiff.toFixed(2)}%`
  );
  parts.push(
    `Tool calls: ${comparison.toolCallsDiff > 0 ? "+" : ""}${comparison.toolCallsDiff}`
  );

  if (comparison.resolvedErrors.length > 0) {
    parts.push(`Resolved ${comparison.resolvedErrors.length} error types`);
  }

  if (comparison.newErrors.length > 0) {
    parts.push(`${comparison.newErrors.length} new error types introduced`);
  }

  return parts.join(" | ");
}

// ============================================================================
// EFFECT-BASED FILE I/O
// ============================================================================

/**
 * Write JSON file using FileSystem service
 */
function writeJsonFile(
  filePath: string,
  data: unknown
): Effect.Effect<void, Error, FileSystem.FileSystem | Path.Path> {
  return Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    // Ensure directory exists
    const dir = path.dirname(filePath);
    yield* fs
      .makeDirectory(dir, { recursive: true })
      .pipe(
        Effect.mapError(
          (error) =>
            new Error(
              `Failed to create directory: ${error.message || String(error)}`
            )
        )
      );

    // Write JSON with pretty formatting
    const jsonContent = JSON.stringify(data, null, 2);
    yield* fs
      .writeFileString(filePath, jsonContent)
      .pipe(
        Effect.mapError(
          (error) =>
            new Error(`Failed to write file: ${error.message || String(error)}`)
        )
      );
  });
}

// ============================================================================
// EXPORTED FUNCTIONS
// ============================================================================

/**
 * Generate and save validation report
 */
export const generateValidationReport = (
  stats: OverallStatistics,
  toolStatistics: Record<string, ToolStatistics>,
  validationResults: ValidationResult[],
  fileResults: Array<{
    filename: string;
    success: boolean;
    toolCallCount: number;
    validCount: number;
    invalidCount: number;
    errors: string[];
  }>,
  outputPath: string,
  executionTime: number = 0
): Effect.Effect<string, Error, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const report: ValidationReport = {
      metadata: {
        generatedAt: new Date().toISOString(),
        version: REPORTER_VERSION,
        executionTime,
        reportType: "validation",
      },
      summary: stats,
      toolStatistics,
      fileResults,
      validationResults,
      samples: generateSamples(validationResults),
    };

    const reportPath = ensureJsonExtension(outputPath);
    yield* writeJsonFile(reportPath, report);
    return reportPath;
  });

/**
 * Generate and save parsing report
 */
export const generateParseReport = (
  jsonResults: JsonParseResult[],
  harResults: HarParseResult[] | undefined,
  outputPath: string,
  executionTime: number = 0
): Effect.Effect<string, Error, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const summary = generateParseSummary(jsonResults, harResults);

    const report: ParseReport = {
      metadata: {
        generatedAt: new Date().toISOString(),
        version: REPORTER_VERSION,
        executionTime,
        reportType: "parsing",
      },
      jsonResults,
      harResults,
      summary,
    };

    const reportPath = ensureJsonExtension(outputPath);
    yield* writeJsonFile(reportPath, report);
    return reportPath;
  });

/**
 * Generate and save combined report
 */
export const generateCombinedReport = (
  validationReport: ValidationReport,
  parseReport: ParseReport,
  outputPath: string,
  executionTime: number = 0
): Effect.Effect<string, Error, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const combinedReport: CombinedReport = {
      metadata: {
        generatedAt: new Date().toISOString(),
        version: REPORTER_VERSION,
        executionTime,
        reportType: "combined",
      },
      validation: validationReport,
      parsing: parseReport,
    };

    const reportPath = ensureJsonExtension(outputPath);
    yield* writeJsonFile(reportPath, combinedReport);
    return reportPath;
  });

/**
 * Generate compact summary report (for CI/CD)
 */
export const generateCompactSummary = (
  stats: OverallStatistics,
  outputPath: string
): Effect.Effect<string, Error, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const summary = {
      timestamp: new Date().toISOString(),
      version: REPORTER_VERSION,
      totalFiles: stats.totalFiles,
      totalToolCalls: stats.totalToolCalls,
      validationRate: Math.round(stats.overallValidationRate * 100) / 100,
      passed: stats.overallValidationRate >= 90,
      toolDistribution: stats.toolDistribution,
      topErrors: extractTopErrors(stats.toolStatistics),
      executionTime: stats.executionTime,
    };

    const reportPath = ensureJsonExtension(outputPath);
    yield* writeJsonFile(reportPath, summary);
    return reportPath;
  });

/**
 * Load existing report from file
 */
export const loadReport = (
  filePath: string
): Effect.Effect<
  ValidationReport | ParseReport | CombinedReport,
  Error,
  FileSystem.FileSystem
> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const content = yield* fs
      .readFileString(filePath)
      .pipe(
        Effect.mapError(
          (error) =>
            new Error(`Failed to read file: ${error.message || String(error)}`)
        )
      );

    return yield* Effect.try({
      try: () =>
        JSON.parse(content) as ValidationReport | ParseReport | CombinedReport,
      catch: (error) =>
        new Error(
          `Failed to parse JSON: ${error instanceof Error ? error.message : String(error)}`
        ),
    });
  });

/**
 * Merge multiple validation reports (pure function)
 */
export function mergeValidationReports(
  reports: ValidationReport[]
): ValidationReport {
  if (reports.length === 0) {
    throw new Error("Cannot merge empty reports array");
  }

  const merged: ValidationReport = {
    metadata: {
      generatedAt: new Date().toISOString(),
      version: REPORTER_VERSION,
      executionTime: reports.reduce(
        (sum, r) => sum + r.metadata.executionTime,
        0
      ),
      reportType: "validation",
    },
    summary: mergeSummaryStats(reports.map((r) => r.summary)),
    toolStatistics: mergeToolStatistics(reports.map((r) => r.toolStatistics)),
    fileResults: reports.flatMap((r) => r.fileResults),
    validationResults: reports.flatMap((r) => r.validationResults),
    samples: mergeSamples(reports.map((r) => r.samples)),
  };

  return merged;
}

/**
 * Generate report comparison between two validation reports (pure function)
 */
export function compareReports(
  baselineReport: ValidationReport,
  currentReport: ValidationReport
): {
  improved: boolean;
  validationRateDiff: number;
  toolCallsDiff: number;
  newErrors: string[];
  resolvedErrors: string[];
  summary: string;
} {
  const validationRateDiff =
    currentReport.summary.overallValidationRate -
    baselineReport.summary.overallValidationRate;
  const toolCallsDiff =
    currentReport.summary.totalToolCalls -
    baselineReport.summary.totalToolCalls;

  const baselineErrors = extractAllErrors(
    baselineReport.summary.toolStatistics
  );
  const currentErrors = extractAllErrors(currentReport.summary.toolStatistics);

  const baselineErrorSet = new Set(baselineErrors.map((e) => e.message));
  const currentErrorSet = new Set(currentErrors.map((e) => e.message));

  const newErrors = currentErrors
    .filter((e) => !baselineErrorSet.has(e.message))
    .map((e) => e.message);

  const resolvedErrors = baselineErrors
    .filter((e) => !currentErrorSet.has(e.message))
    .map((e) => e.message);

  const improved =
    validationRateDiff > 0 || resolvedErrors.length > newErrors.length;

  const summary = generateComparisonSummary({
    improved,
    validationRateDiff,
    toolCallsDiff,
    newErrors,
    resolvedErrors,
  });

  return {
    improved,
    validationRateDiff,
    toolCallsDiff,
    newErrors,
    resolvedErrors,
    summary,
  };
}
