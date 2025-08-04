import chalk from "chalk";
import type {
  OverallStatistics,
  ToolStatistics,
} from "../analyzers/stats-analyzer.js";
import type { HarParseResult } from "../parsers/har-parser.js";
import type { JsonParseResult } from "../parsers/json-parser.js";
import type { ValidationResult } from "../schemas/validation-result-schemas.js";

// ============================================================================
// CONSOLE REPORTER CLASS
// ============================================================================

export class ConsoleReporter {
  private readonly symbols = {
    success: "✅",
    error: "❌",
    warning: "⚠️",
    info: "ℹ️",
    arrow: "→",
    bullet: "•",
  };

  /**
   * Report validation results summary
   */
  public reportValidationSummary(stats: OverallStatistics): void {
    console.log(chalk.bold.blue("\n" + "=".repeat(80)));
    console.log(chalk.bold.blue("VALIDATION RESULTS SUMMARY"));
    console.log(chalk.bold.blue("=".repeat(80)));

    // Overall metrics
    const validationColor =
      stats.overallValidationRate >= 90
        ? "green"
        : stats.overallValidationRate >= 70
          ? "yellow"
          : "red";

    console.log(chalk.bold("\nOverall Statistics:"));
    console.log(`  Total Files: ${chalk.cyan(stats.totalFiles.toString())}`);
    console.log(
      `  Total Tool Calls: ${chalk.cyan(stats.totalToolCalls.toString())}`
    );
    console.log(
      `  Valid Calls: ${chalk.green(stats.totalValidCalls.toString())}`
    );
    console.log(
      `  Invalid Calls: ${chalk.red(stats.totalInvalidCalls.toString())}`
    );
    console.log(
      `  Validation Rate: ${chalk[validationColor](stats.overallValidationRate.toFixed(1) + "%")}`
    );
    console.log(
      `  Execution Time: ${chalk.gray(stats.executionTime.toFixed(0) + "ms")}`
    );

    // Tool distribution
    console.log(chalk.bold("\nTool Distribution:"));
    const sortedTools = Object.entries(stats.toolDistribution).sort(
      ([, a], [, b]) => b - a
    );

    for (const [toolName, count] of sortedTools) {
      const percentage = ((count / stats.totalToolCalls) * 100).toFixed(1);
      const bar = this.createProgressBar(count, stats.totalToolCalls, 20);
      console.log(
        `  ${this.padRight(toolName, 25)} ${chalk.cyan(count.toString().padStart(4))} ${chalk.gray(`(${percentage}%)`)} ${bar}`
      );
    }

    // Top validation issues
    console.log(chalk.bold("\nTop Validation Issues:"));
    const allErrors = this.collectAllErrors(stats);
    if (allErrors.length === 0) {
      console.log(`  ${this.symbols.success} No validation errors found!`);
    } else {
      for (const error of allErrors.slice(0, 5)) {
        console.log(
          `  ${this.symbols.error} ${error.message} ${chalk.gray(`(${error.count} times)`)}`
        );
      }
    }
  }

  /**
   * Report detailed tool statistics
   */
  public reportToolStatistics(toolStats: Record<string, ToolStatistics>): void {
    console.log(chalk.bold.blue("\n" + "=".repeat(80)));
    console.log(chalk.bold.blue("DETAILED TOOL ANALYSIS"));
    console.log(chalk.bold.blue("=".repeat(80)));

    for (const [toolName, stats] of Object.entries(toolStats)) {
      console.log(chalk.bold.yellow(`\n${toolName.toUpperCase()}`));
      console.log("-".repeat(40));

      // Basic statistics
      const validationColor =
        stats.validationRate >= 90
          ? "green"
          : stats.validationRate >= 70
            ? "yellow"
            : "red";

      console.log(`  Total Calls: ${chalk.cyan(stats.totalCalls.toString())}`);
      console.log(
        `  Valid: ${chalk.green(stats.validCalls.toString())} | Invalid: ${chalk.red(stats.invalidCalls.toString())}`
      );
      console.log(
        `  Validation Rate: ${chalk[validationColor](stats.validationRate.toFixed(1) + "%")}`
      );
      console.log(
        `  Average Input Size: ${chalk.gray(stats.averageInputSize + " chars")}`
      );

      // Field analysis
      if (Object.keys(stats.fieldStatistics).length > 0) {
        console.log(chalk.bold("\n  Field Analysis:"));
        for (const [fieldName, fieldStats] of Object.entries(
          stats.fieldStatistics
        )) {
          const presenceColor =
            fieldStats.presenceRate >= 95
              ? "green"
              : fieldStats.presenceRate >= 80
                ? "yellow"
                : "red";
          console.log(
            `    ${fieldName}: ${chalk[presenceColor](fieldStats.presenceRate.toFixed(1) + "%")} present`
          );
        }
      }

      // String field statistics
      if (Object.keys(stats.stringFieldStatistics).length > 0) {
        console.log(chalk.bold("\n  String Field Statistics:"));
        for (const [fieldName, stringStats] of Object.entries(
          stats.stringFieldStatistics
        )) {
          const ss = stringStats.stringStats;
          console.log(`    ${fieldName}:`);
          console.log(
            `      Length: ${ss.minLength}-${ss.maxLength} (avg: ${ss.avgLength.toFixed(1)})`
          );
          console.log(
            `      Total chars: ${chalk.gray(ss.totalChars.toLocaleString())}`
          );
        }
      }

      // Common errors
      if (stats.commonErrors.length > 0) {
        console.log(chalk.bold("\n  Common Errors:"));
        for (const error of stats.commonErrors.slice(0, 3)) {
          console.log(
            `    ${this.symbols.error} ${error.error} ${chalk.gray(`(${error.count} times)`)}`
          );
        }
      }

      // Warnings
      if (stats.commonWarnings.length > 0) {
        console.log(chalk.bold("\n  Common Warnings:"));
        for (const warning of stats.commonWarnings.slice(0, 3)) {
          console.log(
            `    ${this.symbols.warning} ${warning.warning} ${chalk.gray(`(${warning.count} times)`)}`
          );
        }
      }
    }
  }

  /**
   * Report file parsing results
   */
  public reportParsingResults(
    jsonResults: JsonParseResult[],
    harResults?: HarParseResult[]
  ): void {
    console.log(chalk.bold.blue("\n" + "=".repeat(80)));
    console.log(chalk.bold.blue("FILE PARSING RESULTS"));
    console.log(chalk.bold.blue("=".repeat(80)));

    // JSON parsing results
    console.log(chalk.bold.yellow("\nJSON Research Session Files:"));
    const successfulJson = jsonResults.filter((r) => r.success).length;
    const failedJson = jsonResults.length - successfulJson;

    console.log(`  Total Files: ${chalk.cyan(jsonResults.length.toString())}`);
    console.log(
      `  Successfully Parsed: ${chalk.green(successfulJson.toString())}`
    );
    console.log(`  Failed to Parse: ${chalk.red(failedJson.toString())}`);

    if (failedJson > 0) {
      console.log(chalk.bold("\n  Parsing Errors:"));
      for (const result of jsonResults.filter((r) => !r.success)) {
        console.log(`    ${this.symbols.error} ${result.filename}`);
        for (const error of result.errors.slice(0, 2)) {
          console.log(`      ${this.symbols.arrow} ${chalk.red(error)}`);
        }
      }
    }

    // Tool call extraction summary
    console.log(chalk.bold("\n  Tool Call Extraction:"));
    const totalToolCalls = jsonResults.reduce(
      (sum, r) => sum + r.toolCalls.length,
      0
    );
    const totalAgents = jsonResults.reduce((sum, r) => sum + r.agentCount, 0);
    const totalSnippets = jsonResults.reduce(
      (sum, r) => sum + r.snippetCount,
      0
    );

    console.log(
      `    Total Tool Calls: ${chalk.cyan(totalToolCalls.toString())}`
    );
    console.log(`    Total Agents: ${chalk.cyan(totalAgents.toString())}`);
    console.log(`    Total Snippets: ${chalk.cyan(totalSnippets.toString())}`);

    // HAR parsing results (if available)
    if (harResults && harResults.length > 0) {
      console.log(chalk.bold.yellow("\nHAR HTTP Archive Files:"));
      const successfulHar = harResults.filter((r) => r.success).length;
      const failedHar = harResults.length - successfulHar;

      console.log(`  Total Files: ${chalk.cyan(harResults.length.toString())}`);
      console.log(
        `  Successfully Parsed: ${chalk.green(successfulHar.toString())}`
      );
      console.log(`  Failed to Parse: ${chalk.red(failedHar.toString())}`);

      const totalRequests = harResults.reduce(
        (sum, r) => sum + r.totalRequests,
        0
      );
      const totalClaudeRequests = harResults.reduce(
        (sum, r) => sum + r.claudeApiRequests.length,
        0
      );
      const totalExtractedCalls = harResults.reduce(
        (sum, r) => sum + r.extractedToolCalls.length,
        0
      );

      console.log(
        `  Total HTTP Requests: ${chalk.cyan(totalRequests.toString())}`
      );
      console.log(
        `  Claude API Requests: ${chalk.cyan(totalClaudeRequests.toString())}`
      );
      console.log(
        `  Extracted Tool Calls: ${chalk.cyan(totalExtractedCalls.toString())}`
      );
    }
  }

  /**
   * Report validation samples
   */
  public reportValidationSamples(
    results: ValidationResult[],
    maxSamples: number = 3
  ): void {
    console.log(chalk.bold.blue("\n" + "=".repeat(80)));
    console.log(chalk.bold.blue("VALIDATION SAMPLES"));
    console.log(chalk.bold.blue("=".repeat(80)));

    // Group by tool name
    const resultsByTool: Record<string, ValidationResult[]> = {};
    for (const result of results) {
      if (!resultsByTool[result.toolName]) {
        resultsByTool[result.toolName] = [];
      }
      resultsByTool[result.toolName].push(result);
    }

    for (const [toolName, toolResults] of Object.entries(resultsByTool)) {
      console.log(chalk.bold.yellow(`\n${toolName.toUpperCase()} SAMPLES:`));

      // Valid samples
      const validSamples = toolResults
        .filter((r) => r.isValid)
        .slice(0, maxSamples);
      if (validSamples.length > 0) {
        console.log(
          chalk.bold.green(`\n  Valid Samples (${validSamples.length}):`)
        );
        for (let i = 0; i < validSamples.length; i++) {
          const sample = validSamples[i];
          const preview = this.truncateObject(sample.toolInput, 100);
          console.log(
            `    ${i + 1}. ${chalk.gray(sample.metadata?.sourceFile || "unknown")} ${this.symbols.arrow} ${preview}`
          );
        }
      }

      // Invalid samples
      const invalidSamples = toolResults
        .filter((r) => !r.isValid)
        .slice(0, maxSamples);
      if (invalidSamples.length > 0) {
        console.log(
          chalk.bold.red(`\n  Invalid Samples (${invalidSamples.length}):`)
        );
        for (let i = 0; i < invalidSamples.length; i++) {
          const sample = invalidSamples[i];
          const preview = this.truncateObject(sample.toolInput, 100);
          console.log(
            `    ${i + 1}. ${chalk.gray(sample.metadata?.sourceFile || "unknown")}`
          );
          console.log(`       Input: ${preview}`);
          console.log(
            `       Errors: ${sample.errors.map((e) => e.message).join(", ")}`
          );
        }
      }
    }
  }

  /**
   * Report progress during processing
   */
  public reportProgress(current: number, total: number, message: string): void {
    const percentage = Math.round((current / total) * 100);
    const bar = this.createProgressBar(current, total, 30);
    process.stdout.write(
      `\r${message} ${bar} ${percentage}% (${current}/${total})`
    );

    if (current === total) {
      console.log(); // New line when complete
    }
  }

  /**
   * Report errors and warnings
   */
  public reportIssues(errors: string[], warnings: string[]): void {
    if (errors.length > 0) {
      console.log(chalk.bold.red("\nErrors:"));
      for (const error of errors) {
        console.log(`  ${this.symbols.error} ${error}`);
      }
    }

    if (warnings.length > 0) {
      console.log(chalk.bold.yellow("\nWarnings:"));
      for (const warning of warnings) {
        console.log(`  ${this.symbols.warning} ${warning}`);
      }
    }
  }

  // ============================================================================
  // PRIVATE HELPER METHODS
  // ============================================================================

  private createProgressBar(
    current: number,
    total: number,
    width: number
  ): string {
    const filled = Math.round((current / total) * width);
    const empty = width - filled;
    return chalk.green("█".repeat(filled)) + chalk.gray("░".repeat(empty));
  }

  private padRight(str: string, length: number): string {
    return str.length >= length ? str : str + " ".repeat(length - str.length);
  }

  private truncateObject(obj: unknown, maxLength: number): string {
    const str = JSON.stringify(obj);
    return str.length > maxLength ? str.substring(0, maxLength) + "..." : str;
  }

  private collectAllErrors(
    stats: OverallStatistics
  ): Array<{ message: string; count: number }> {
    const errorCounts: Record<string, number> = {};

    for (const toolStats of Object.values(stats.toolStatistics)) {
      for (const error of toolStats.commonErrors) {
        errorCounts[error.error] =
          (errorCounts[error.error] || 0) + error.count;
      }
    }

    return Object.entries(errorCounts)
      .map(([message, count]) => ({ message, count }))
      .sort((a, b) => b.count - a.count);
  }
}

// ============================================================================
// SINGLETON INSTANCE AND CONVENIENCE FUNCTIONS
// ============================================================================

/**
 * Default console reporter instance
 */
export const consoleReporter = new ConsoleReporter();

/**
 * Report validation summary (convenience function)
 */
export function reportValidationSummary(stats: OverallStatistics): void {
  consoleReporter.reportValidationSummary(stats);
}

/**
 * Report tool statistics (convenience function)
 */
export function reportToolStatistics(
  toolStats: Record<string, ToolStatistics>
): void {
  consoleReporter.reportToolStatistics(toolStats);
}

/**
 * Report parsing results (convenience function)
 */
export function reportParsingResults(
  jsonResults: JsonParseResult[],
  harResults?: HarParseResult[]
): void {
  consoleReporter.reportParsingResults(jsonResults, harResults);
}
