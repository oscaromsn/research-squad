/**
 * CLI Validation Functions
 *
 * Effect-based validation functions for use with @effect/cli commands.
 * Provides validation, analysis, and comparison capabilities for research logs.
 *
 * All functions use Effect for composable, type-safe execution with
 * integrated logging, error handling, and FileSystem operations.
 */

import { FileSystem } from "@effect/platform";
import chalk from "chalk";
import { Effect } from "effect";
import glob from "fast-glob";
import type { ValidationResult } from "../domain/models/validation-results.js";
import { analyzeValidationResults } from "./analyzers/stats-analyzer.js";
import {
  type HarParseResult,
  parseHarFiles as parseHarFilesEffect,
} from "./parsers/har-parser.effect.js";
import {
  type JsonParseResult,
  parseJsonFiles as parseJsonFilesEffect,
} from "./parsers/json-parser.effect.js";
import { validateBatchEffect } from "./validators/tool-validator.effect.js";

// ============================================================================
// TYPES
// ============================================================================

interface ValidationOptions {
  logPath: string;
  includeHar: boolean;
  outputReport?: string | undefined;
  format: "console" | "json" | "both";
  samples: number;
  verbose: boolean;
  quiet: boolean;
  outputDir?: string | undefined;
}

interface AnalysisOptions {
  logPath: string;
  outputReport?: string | undefined;
  includeUsage: boolean;
  verbose: boolean;
  quiet: boolean;
}

interface ComparisonOptions {
  baseline: string;
  current: string;
  verbose: boolean;
  quiet: boolean;
}

// ============================================================================
// HELPER FUNCTIONS (EFFECT-BASED)
// ============================================================================

/**
 * Discover JSON and HAR files in the specified directory
 */
function discoverFiles(
  logPath: string,
  includeHar: boolean,
  verbose: boolean
): Effect.Effect<{ jsonFiles: string[]; harFiles: string[] }, Error> {
  return Effect.gen(function* () {
    if (verbose) {
      yield* Effect.log(chalk.cyan("📁 Discovering files..."));
    }

    const jsonFiles = yield* Effect.tryPromise({
      try: () =>
        glob("**/*.json", {
          cwd: logPath,
          absolute: true,
          ignore: ["**/node_modules/**", "**/dist/**"],
        }),
      catch: (error) =>
        new Error(
          `Failed to discover JSON files: ${error instanceof Error ? error.message : String(error)}`
        ),
    });

    const harFiles = includeHar
      ? yield* Effect.tryPromise({
          try: () =>
            glob("**/*.har", {
              cwd: logPath,
              absolute: true,
              ignore: ["**/node_modules/**", "**/dist/**"],
            }),
          catch: (error) =>
            new Error(
              `Failed to discover HAR files: ${error instanceof Error ? error.message : String(error)}`
            ),
        })
      : [];

    if (verbose) {
      yield* Effect.log(`  Found ${jsonFiles.length} JSON files`);
      yield* Effect.log(`  Found ${harFiles.length} HAR files`);
    }

    return { jsonFiles, harFiles };
  });
}

/**
 * Parse JSON and HAR log files
 */
function parseLogFiles(
  jsonFiles: string[],
  harFiles: string[],
  quiet: boolean
): Effect.Effect<
  {
    jsonResults: JsonParseResult[];
    harResults: HarParseResult[] | undefined;
  },
  Error,
  FileSystem.FileSystem
> {
  return Effect.gen(function* () {
    if (!quiet) {
      yield* Effect.log(
        chalk.cyan("\n📄 Parsing JSON research session files...")
      );
    }

    // Parse JSON files using Effect-based parser
    const jsonResults = yield* parseJsonFilesEffect(jsonFiles);

    if (!quiet && jsonResults.length > 0) {
      yield* Effect.log(
        chalk.green(`✓ Successfully parsed ${jsonResults.length} JSON files`)
      );
    }

    // Parse HAR files if present
    let harResults: HarParseResult[] | undefined;
    if (harFiles.length > 0) {
      if (!quiet) {
        yield* Effect.log(chalk.cyan("\n📊 Parsing HAR files..."));
      }
      harResults = yield* parseHarFilesEffect(harFiles);
      if (!quiet && harResults.length > 0) {
        yield* Effect.log(
          chalk.green(`✓ Successfully parsed ${harResults.length} HAR files`)
        );
      }
    }

    return { jsonResults, harResults };
  });
}

/**
 * Validate tool calls extracted from JSON files
 */
function validateToolCalls(
  jsonResults: JsonParseResult[],
  quiet: boolean
): Effect.Effect<ValidationResult[], never> {
  return Effect.gen(function* () {
    if (!quiet) {
      yield* Effect.log(chalk.cyan("\n🔍 Validating tool call schemas..."));
    }

    const allToolCalls = jsonResults.flatMap((result) => result.toolCalls);
    const validationResults = yield* validateBatchEffect(allToolCalls);

    return validationResults;
  });
}

/**
 * Generate validation reports (console and/or JSON)
 */
function generateReports(
  format: "console" | "json" | "both",
  stats: ReturnType<typeof analyzeValidationResults>,
  validationResults: ValidationResult[],
  options: {
    samples: number;
    outputReport?: string | undefined;
    outputDir?: string | undefined;
    quiet: boolean;
  }
): Effect.Effect<void, Error, FileSystem.FileSystem> {
  return Effect.gen(function* () {
    // Console output
    if (format === "console" || format === "both") {
      if (!options.quiet) {
        yield* Effect.log(chalk.cyan("\n📊 Validation Results:"));
        yield* Effect.log(
          `  Overall validation rate: ${stats.overallValidationRate.toFixed(2)}%`
        );
        yield* Effect.log(
          `  Total tool calls validated: ${stats.totalToolCalls}`
        );
      }
    }

    // JSON file output
    if ((format === "json" || format === "both") && options.outputReport) {
      const report = {
        statistics: stats,
        validationResults,
        timestamp: new Date().toISOString(),
      };

      const fs = yield* FileSystem.FileSystem;
      yield* fs
        .writeFileString(options.outputReport, JSON.stringify(report, null, 2))
        .pipe(
          Effect.mapError(
            (error) =>
              new Error(
                `Failed to write report: ${error.message || String(error)}`
              )
          )
        );

      if (!options.quiet) {
        yield* Effect.log(
          chalk.green(`\n✅ JSON report saved to: ${options.outputReport}`)
        );
      }
    }
  });
}

// ============================================================================
// EXPORTED EFFECT FUNCTIONS
// ============================================================================

/**
 * Run validation suite
 *
 * Validates tool call schemas against research logs and generates reports.
 *
 * @param options - Validation options
 * @returns Effect that resolves to true if validation passes, false otherwise
 */
export const runValidation = (
  options: ValidationOptions
): Effect.Effect<boolean, Error, FileSystem.FileSystem> =>
  Effect.gen(function* () {
    const startTime = Date.now();

    if (!options.quiet) {
      yield* Effect.log(chalk.bold.blue("🔍 Research Squad Validation Suite"));
      yield* Effect.log(
        chalk.gray("Validating tool call schemas against research logs...\n")
      );
    }

    // Discover files
    const { jsonFiles, harFiles } = yield* discoverFiles(
      options.logPath,
      options.includeHar,
      options.verbose
    );

    if (jsonFiles.length === 0) {
      yield* Effect.log(
        chalk.yellow("⚠️  No JSON files found in the specified path")
      );
      return false;
    }

    // Parse files
    const { jsonResults } = yield* parseLogFiles(
      jsonFiles,
      harFiles,
      options.quiet
    );

    // Extract and validate tool calls
    const allToolCalls = jsonResults.flatMap((result) => result.toolCalls);

    if (allToolCalls.length === 0) {
      yield* Effect.log(chalk.yellow("⚠️  No tool calls found in JSON files"));
      return false;
    }

    const validationResults = yield* validateToolCalls(
      jsonResults,
      options.quiet
    );

    // Analyze results
    const executionTime = Date.now() - startTime;
    const stats = analyzeValidationResults(validationResults, executionTime);

    // Generate reports
    yield* generateReports(options.format, stats, validationResults, {
      samples: options.samples,
      outputReport: options.outputReport,
      outputDir: options.outputDir,
      quiet: options.quiet,
    });

    // Determine success
    const success = stats.overallValidationRate >= 90;
    if (!options.quiet) {
      yield* Effect.log(
        chalk.bold(
          success
            ? chalk.green("\n✅ Validation completed successfully!")
            : chalk.red("\n❌ Validation completed with issues")
        )
      );
    }

    return success;
  });

/**
 * Run usage analysis
 *
 * Analyzes tool usage patterns from research logs.
 *
 * @param options - Analysis options
 * @returns Effect that completes when analysis is done
 */
export const runAnalysis = (
  options: AnalysisOptions
): Effect.Effect<void, Error, FileSystem.FileSystem> =>
  Effect.gen(function* () {
    if (!options.quiet) {
      yield* Effect.log(chalk.bold.blue("📊 Research Squad Usage Analysis"));
      yield* Effect.log(chalk.gray("Analyzing tool usage patterns...\n"));
    }

    // Discover and parse files
    const { jsonFiles } = yield* discoverFiles(
      options.logPath,
      false,
      options.verbose
    );

    if (jsonFiles.length === 0) {
      yield* Effect.log(chalk.yellow("⚠️  No JSON files found"));
      return;
    }

    const { jsonResults } = yield* parseLogFiles(jsonFiles, [], options.quiet);

    // Analyze tool usage
    const allToolCalls = jsonResults.flatMap((result) => result.toolCalls);
    const toolCounts = new Map<string, number>();

    for (const toolCall of allToolCalls) {
      toolCounts.set(
        toolCall.toolName,
        (toolCounts.get(toolCall.toolName) || 0) + 1
      );
    }

    if (!options.quiet) {
      yield* Effect.log(chalk.cyan("\n📈 Tool Usage Statistics:"));
      for (const [tool, count] of Array.from(toolCounts.entries()).sort(
        (a, b) => b[1] - a[1]
      )) {
        yield* Effect.log(`  ${tool}: ${count} calls`);
      }
    }

    if (options.outputReport !== undefined) {
      const outputPath = options.outputReport;
      const report = {
        totalCalls: allToolCalls.length,
        toolUsage: Object.fromEntries(toolCounts),
        timestamp: new Date().toISOString(),
      };

      const fs = yield* FileSystem.FileSystem;
      yield* fs
        .writeFileString(outputPath, JSON.stringify(report, null, 2))
        .pipe(
          Effect.mapError(
            (error) =>
              new Error(
                `Failed to write report: ${error.message || String(error)}`
              )
          )
        );

      if (!options.quiet) {
        yield* Effect.log(
          chalk.green(`\n✅ Analysis report saved to: ${outputPath}`)
        );
      }
    }
  });

/**
 * Run comparison between two validation reports
 *
 * Compares baseline and current validation reports to detect regressions.
 *
 * @param options - Comparison options
 * @returns Effect that resolves to true if improved/stable, false if regressed
 */
export const runComparison = (
  options: ComparisonOptions
): Effect.Effect<boolean, Error, FileSystem.FileSystem> =>
  Effect.gen(function* () {
    if (!options.quiet) {
      yield* Effect.log(chalk.bold.blue("🔄 Report Comparison"));
      yield* Effect.log(chalk.gray("Comparing validation reports...\n"));
    }

    // Read both reports using FileSystem service
    const fs = yield* FileSystem.FileSystem;

    const [baselineContent, currentContent] = yield* Effect.all([
      fs
        .readFileString(options.baseline)
        .pipe(
          Effect.mapError(
            (error) =>
              new Error(
                `Failed to read baseline file: ${error.message || String(error)}`
              )
          )
        ),
      fs
        .readFileString(options.current)
        .pipe(
          Effect.mapError(
            (error) =>
              new Error(
                `Failed to read current file: ${error.message || String(error)}`
              )
          )
        ),
    ]);

    // Parse JSON with error handling
    const baseline = yield* Effect.try({
      try: () => JSON.parse(baselineContent),
      catch: (error) =>
        new Error(
          `Failed to parse baseline JSON: ${error instanceof Error ? error.message : String(error)}`
        ),
    });

    const current = yield* Effect.try({
      try: () => JSON.parse(currentContent),
      catch: (error) =>
        new Error(
          `Failed to parse current JSON: ${error instanceof Error ? error.message : String(error)}`
        ),
    });

    // Compare validation rates
    const baselineRate = baseline.statistics?.overallValidationRate || 0;
    const currentRate = current.statistics?.overallValidationRate || 0;
    const diff = currentRate - baselineRate;

    if (!options.quiet) {
      yield* Effect.log(chalk.cyan("📊 Comparison Results:"));
      yield* Effect.log(`  Baseline: ${baselineRate.toFixed(2)}%`);
      yield* Effect.log(`  Current:  ${currentRate.toFixed(2)}%`);
      yield* Effect.log(
        diff >= 0
          ? chalk.green(`  Change:   +${diff.toFixed(2)}%`)
          : chalk.red(`  Change:   ${diff.toFixed(2)}%`)
      );
    }

    const improved = diff >= 0;
    if (!options.quiet) {
      yield* Effect.log(
        improved
          ? chalk.green("\n✅ Validation rate stable or improved")
          : chalk.red("\n❌ Validation rate regressed")
      );
    }

    return improved;
  });
