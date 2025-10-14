import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type {
  OverallStatistics,
  ToolStatistics,
} from "../analyzers/stats-analyzer";
import type { HarParseResult } from "../parsers/har-parser";
import type { JsonParseResult } from "../parsers/json-parser";
import type { ValidationResult } from "../schemas/validation-result-schemas";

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
// JSON REPORTER CLASS
// ============================================================================

export class JsonReporter {
  private readonly version = "1.0.0";

  /**
   * Generate and save validation report
   */
  public async generateValidationReport(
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
  ): Promise<string> {
    const report: ValidationReport = {
      metadata: {
        generatedAt: new Date().toISOString(),
        version: this.version,
        executionTime,
        reportType: "validation",
      },
      summary: stats,
      toolStatistics,
      fileResults,
      validationResults,
      samples: this.generateSamples(validationResults),
    };

    const reportPath = this.ensureJsonExtension(outputPath);
    await this.writeJsonFile(reportPath, report);
    return reportPath;
  }

  /**
   * Generate and save parsing report
   */
  public async generateParseReport(
    jsonResults: JsonParseResult[],
    harResults: HarParseResult[] | undefined,
    outputPath: string,
    executionTime: number = 0
  ): Promise<string> {
    const summary = this.generateParseSummary(jsonResults, harResults);

    const report: ParseReport = {
      metadata: {
        generatedAt: new Date().toISOString(),
        version: this.version,
        executionTime,
        reportType: "parsing",
      },
      jsonResults,
      harResults,
      summary,
    };

    const reportPath = this.ensureJsonExtension(outputPath);
    await this.writeJsonFile(reportPath, report);
    return reportPath;
  }

  /**
   * Generate and save combined report
   */
  public async generateCombinedReport(
    validationReport: ValidationReport,
    parseReport: ParseReport,
    outputPath: string,
    executionTime: number = 0
  ): Promise<string> {
    const combinedReport: CombinedReport = {
      metadata: {
        generatedAt: new Date().toISOString(),
        version: this.version,
        executionTime,
        reportType: "combined",
      },
      validation: validationReport,
      parsing: parseReport,
    };

    const reportPath = this.ensureJsonExtension(outputPath);
    await this.writeJsonFile(reportPath, combinedReport);
    return reportPath;
  }

  /**
   * Generate compact summary report (for CI/CD)
   */
  public async generateCompactSummary(
    stats: OverallStatistics,
    outputPath: string
  ): Promise<string> {
    const summary = {
      timestamp: new Date().toISOString(),
      version: this.version,
      totalFiles: stats.totalFiles,
      totalToolCalls: stats.totalToolCalls,
      validationRate: Math.round(stats.overallValidationRate * 100) / 100,
      passed: stats.overallValidationRate >= 90,
      toolDistribution: stats.toolDistribution,
      topErrors: this.extractTopErrors(stats.toolStatistics),
      executionTime: stats.executionTime,
    };

    const reportPath = this.ensureJsonExtension(outputPath);
    await this.writeJsonFile(reportPath, summary);
    return reportPath;
  }

  /**
   * Load existing report from file
   */
  public async loadReport(
    filePath: string
  ): Promise<ValidationReport | ParseReport | CombinedReport> {
    const content = await readFile(filePath, "utf-8");
    return JSON.parse(content);
  }

  /**
   * Merge multiple validation reports
   */
  public mergeValidationReports(reports: ValidationReport[]): ValidationReport {
    if (reports.length === 0) {
      throw new Error("Cannot merge empty reports array");
    }

    const merged: ValidationReport = {
      metadata: {
        generatedAt: new Date().toISOString(),
        version: this.version,
        executionTime: reports.reduce(
          (sum, r) => sum + r.metadata.executionTime,
          0
        ),
        reportType: "validation",
      },
      summary: this.mergeSummaryStats(reports.map((r) => r.summary)),
      toolStatistics: this.mergeToolStatistics(
        reports.map((r) => r.toolStatistics)
      ),
      fileResults: reports.flatMap((r) => r.fileResults),
      validationResults: reports.flatMap((r) => r.validationResults),
      samples: this.mergeSamples(reports.map((r) => r.samples)),
    };

    return merged;
  }

  /**
   * Generate report comparison between two validation reports
   */
  public compareReports(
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

    const baselineErrors = this.extractAllErrors(
      baselineReport.summary.toolStatistics
    );
    const currentErrors = this.extractAllErrors(
      currentReport.summary.toolStatistics
    );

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

    const summary = this.generateComparisonSummary({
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

  // ============================================================================
  // PRIVATE HELPER METHODS
  // ============================================================================

  private async writeJsonFile(filePath: string, data: unknown): Promise<void> {
    // Ensure directory exists
    const dir = dirname(filePath);
    await mkdir(dir, { recursive: true });

    // Write JSON with pretty formatting
    const jsonContent = JSON.stringify(data, null, 2);
    await writeFile(filePath, jsonContent, "utf-8");
  }

  private ensureJsonExtension(filePath: string): string {
    return filePath.endsWith(".json") ? filePath : `${filePath}.json`;
  }

  private generateSamples(
    validationResults: ValidationResult[]
  ): ValidationReport["samples"] {
    const validResults = validationResults.filter((r) => r.isValid);
    const invalidResults = validationResults.filter((r) => !r.isValid);

    // Take up to 5 samples of each type per tool
    const validSamples: ValidationReport["samples"]["validSamples"] = [];
    const invalidSamples: ValidationReport["samples"]["invalidSamples"] = [];

    const toolGroups = this.groupResultsByTool(validResults);
    for (const [toolName, results] of Object.entries(toolGroups)) {
      for (const result of results.slice(0, 5)) {
        validSamples.push({
          toolName,
          toolInput: result.toolInput,
          sourceFile: result.metadata?.sourceFile,
        });
      }
    }

    const invalidToolGroups = this.groupResultsByTool(invalidResults);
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

  private generateParseSummary(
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

  private groupResultsByTool(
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

  private extractTopErrors(
    toolStatistics: Record<string, ToolStatistics>
  ): Array<{
    error: string;
    count: number;
    tools: string[];
  }> {
    const errorCounts: Record<string, { count: number; tools: Set<string> }> =
      {};

    for (const [toolName, stats] of Object.entries(toolStatistics)) {
      for (const error of stats.commonErrors) {
        if (!errorCounts[error.error]) {
          errorCounts[error.error] = { count: 0, tools: new Set() };
        }
        // Use nullish coalescing for safe increment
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

  private mergeSummaryStats(summaries: OverallStatistics[]): OverallStatistics {
    if (summaries.length === 0) {
      throw new Error("Cannot merge empty summaries array");
    }

    // Type guard: Length check ensures first element exists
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

      // Merge tool distribution
      for (const [tool, count] of Object.entries(summary.toolDistribution)) {
        merged.toolDistribution[tool] =
          (merged.toolDistribution[tool] || 0) + count;
      }
    }

    // Recalculate validation rate
    merged.overallValidationRate =
      merged.totalToolCalls > 0
        ? (merged.totalValidCalls / merged.totalToolCalls) * 100
        : 0;

    merged.timestamp = new Date().toISOString();

    return merged;
  }

  private mergeToolStatistics(
    toolStats: Record<string, ToolStatistics>[]
  ): Record<string, ToolStatistics> {
    const merged: Record<string, ToolStatistics> = {};

    for (const stats of toolStats) {
      for (const [toolName, toolStat] of Object.entries(stats)) {
        if (!merged[toolName]) {
          merged[toolName] = { ...toolStat };
        } else {
          // Merge statistics (simplified - would need more complex logic for proper merging)
          merged[toolName].totalCalls += toolStat.totalCalls;
          merged[toolName].validCalls += toolStat.validCalls;
          merged[toolName].invalidCalls += toolStat.invalidCalls;

          // Recalculate rates
          merged[toolName].validationRate =
            merged[toolName].totalCalls > 0
              ? (merged[toolName].validCalls / merged[toolName].totalCalls) *
                100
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

  private mergeSamples(
    samples: ValidationReport["samples"][]
  ): ValidationReport["samples"] {
    return {
      validSamples: samples.flatMap((s) => s.validSamples).slice(0, 50),
      invalidSamples: samples.flatMap((s) => s.invalidSamples).slice(0, 50),
    };
  }

  private extractAllErrors(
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

  private generateComparisonSummary(comparison: {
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
}

// ============================================================================
// SINGLETON INSTANCE AND CONVENIENCE FUNCTIONS
// ============================================================================

/**
 * Default JSON reporter instance
 */
export const jsonReporter = new JsonReporter();

/**
 * Generate validation report (convenience function)
 */
export async function generateValidationReport(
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
  executionTime?: number
): Promise<string> {
  return jsonReporter.generateValidationReport(
    stats,
    toolStatistics,
    validationResults,
    fileResults,
    outputPath,
    executionTime
  );
}
