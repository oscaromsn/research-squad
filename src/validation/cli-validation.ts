/**
 * CLI Validation Bridge
 *
 * This module wraps the existing validation logic from validate.ts
 * in Effect-compatible functions for use with @effect/cli.
 *
 * This is a pragmatic bridge that maintains working validation code
 * while integrating with the unified Effect-based CLI.
 */

import { writeFile } from "node:fs/promises";
import chalk from "chalk";
import { Effect } from "effect";
import glob from "fast-glob";
import { analyzeValidationResults } from "./analyzers/stats-analyzer.js";
import { type HarParseResult, parseHarFiles } from "./parsers/har-parser.js";
import { type JsonParseResult, parseJsonFiles } from "./parsers/json-parser.js";
import { consoleReporter } from "./reporters/console-reporter.js";
import {
  type ValidationResult,
  validateToolInputs,
} from "./validators/tool-validator.js";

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
// HELPER FUNCTIONS
// ============================================================================

async function discoverFiles(
  logPath: string,
  includeHar: boolean,
  verbose: boolean
): Promise<{ jsonFiles: string[]; harFiles: string[] }> {
  if (verbose) {
    console.log(chalk.cyan("📁 Discovering files..."));
  }

  const jsonFiles = await glob("**/*.json", {
    cwd: logPath,
    absolute: true,
    ignore: ["**/node_modules/**", "**/dist/**"],
  });

  const harFiles = includeHar
    ? await glob("**/*.har", {
        cwd: logPath,
        absolute: true,
        ignore: ["**/node_modules/**", "**/dist/**"],
      })
    : [];

  if (verbose) {
    console.log(`  Found ${jsonFiles.length} JSON files`);
    console.log(`  Found ${harFiles.length} HAR files`);
  }

  return { jsonFiles, harFiles };
}

async function parseLogFiles(
  jsonFiles: string[],
  harFiles: string[],
  quiet: boolean
): Promise<{
  jsonResults: JsonParseResult[];
  harResults: HarParseResult[] | undefined;
}> {
  if (!quiet) {
    console.log(chalk.cyan("\n📄 Parsing JSON research session files..."));
  }

  const jsonResults: JsonParseResult[] = [];
  let jsonFileIndex = 0;
  for (const filePath of jsonFiles) {
    jsonFileIndex++;
    if (!quiet) {
      consoleReporter.reportProgress(
        jsonFileIndex,
        jsonFiles.length,
        "Parsing JSON files"
      );
    }
    const result = await parseJsonFiles([filePath]);
    jsonResults.push(...result);
  }

  if (!quiet && jsonResults.length > 0) {
    console.log(
      chalk.green(`✓ Successfully parsed ${jsonResults.length} JSON files`)
    );
  }

  let harResults: HarParseResult[] | undefined;
  if (harFiles.length > 0) {
    if (!quiet) {
      console.log(chalk.cyan("\n📊 Parsing HAR files..."));
    }
    harResults = await parseHarFiles(harFiles);
    if (!quiet && harResults.length > 0) {
      console.log(
        chalk.green(`✓ Successfully parsed ${harResults.length} HAR files`)
      );
    }
  }

  return { jsonResults, harResults };
}

function validateToolCalls(
  jsonResults: JsonParseResult[],
  quiet: boolean
): ValidationResult[] {
  if (!quiet) {
    console.log(chalk.cyan("\n🔍 Validating tool call schemas..."));
  }

  const allToolCalls = jsonResults.flatMap((result) => result.toolCalls);
  const validationResults = validateToolInputs(allToolCalls);

  return validationResults;
}

async function generateReports(
  format: "console" | "json" | "both",
  stats: ReturnType<typeof analyzeValidationResults>,
  validationResults: ValidationResult[],
  options: {
    samples: number;
    outputReport?: string | undefined;
    outputDir?: string | undefined;
    quiet: boolean;
  }
): Promise<void> {
  if (format === "console" || format === "both") {
    if (!options.quiet) {
      console.log(chalk.cyan("\n📊 Validation Results:"));
      console.log(
        `  Overall validation rate: ${stats.overallValidationRate.toFixed(2)}%`
      );
      console.log(`  Total tool calls validated: ${stats.totalToolCalls}`);
    }
  }

  if ((format === "json" || format === "both") && options.outputReport) {
    const report = {
      statistics: stats,
      validationResults,
      timestamp: new Date().toISOString(),
    };

    await writeFile(options.outputReport, JSON.stringify(report, null, 2));
    if (!options.quiet) {
      console.log(
        chalk.green(`\n✅ JSON report saved to: ${options.outputReport}`)
      );
    }
  }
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
): Effect.Effect<boolean, Error> =>
  Effect.gen(function* () {
    const startTime = Date.now();

    try {
      if (!options.quiet) {
        console.log(chalk.bold.blue("🔍 Research Squad Validation Suite"));
        console.log(
          chalk.gray("Validating tool call schemas against research logs...\n")
        );
      }

      // Discover files
      const { jsonFiles, harFiles } = yield* Effect.promise(() =>
        discoverFiles(options.logPath, options.includeHar, options.verbose)
      );

      if (jsonFiles.length === 0) {
        console.log(
          chalk.yellow("⚠️  No JSON files found in the specified path")
        );
        return false;
      }

      // Parse files
      const { jsonResults } = yield* Effect.promise(() =>
        parseLogFiles(jsonFiles, harFiles, options.quiet)
      );

      // Extract and validate tool calls
      const allToolCalls = jsonResults.flatMap((result) => result.toolCalls);

      if (allToolCalls.length === 0) {
        console.log(chalk.yellow("⚠️  No tool calls found in JSON files"));
        return false;
      }

      const validationResults = validateToolCalls(jsonResults, options.quiet);

      // Analyze results
      const executionTime = Date.now() - startTime;
      const stats = analyzeValidationResults(validationResults, executionTime);

      // Generate reports
      yield* Effect.promise(() =>
        generateReports(options.format, stats, validationResults, {
          samples: options.samples,
          outputReport: options.outputReport,
          outputDir: options.outputDir,
          quiet: options.quiet,
        })
      );

      // Determine success
      const success = stats.overallValidationRate >= 90;
      if (!options.quiet) {
        console.log(
          chalk.bold(
            success
              ? chalk.green("\n✅ Validation completed successfully!")
              : chalk.red("\n❌ Validation completed with issues")
          )
        );
      }

      return success;
    } catch (error) {
      return yield* Effect.fail(
        new Error(
          `Validation failed: ${error instanceof Error ? error.message : String(error)}`
        )
      );
    }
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
): Effect.Effect<void, Error> =>
  Effect.gen(function* () {
    if (!options.quiet) {
      console.log(chalk.bold.blue("📊 Research Squad Usage Analysis"));
      console.log(chalk.gray("Analyzing tool usage patterns...\n"));
    }

    // Discover and parse files
    const { jsonFiles } = yield* Effect.promise(() =>
      discoverFiles(options.logPath, false, options.verbose)
    );

    if (jsonFiles.length === 0) {
      console.log(chalk.yellow("⚠️  No JSON files found"));
      return;
    }

    const { jsonResults } = yield* Effect.promise(() =>
      parseLogFiles(jsonFiles, [], options.quiet)
    );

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
      console.log(chalk.cyan("\n📈 Tool Usage Statistics:"));
      for (const [tool, count] of Array.from(toolCounts.entries()).sort(
        (a, b) => b[1] - a[1]
      )) {
        console.log(`  ${tool}: ${count} calls`);
      }
    }

    if (options.outputReport) {
      const report = {
        totalCalls: allToolCalls.length,
        toolUsage: Object.fromEntries(toolCounts),
        timestamp: new Date().toISOString(),
      };

      yield* Effect.promise(() =>
        writeFile(options.outputReport!, JSON.stringify(report, null, 2))
      );

      if (!options.quiet) {
        console.log(
          chalk.green(`\n✅ Analysis report saved to: ${options.outputReport}`)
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
): Effect.Effect<boolean, Error> =>
  Effect.gen(function* () {
    if (!options.quiet) {
      console.log(chalk.bold.blue("🔄 Report Comparison"));
      console.log(chalk.gray("Comparing validation reports...\n"));
    }

    // Read both reports
    const fs = yield* Effect.promise(() => import("node:fs/promises"));

    const [baselineContent, currentContent] = yield* Effect.all([
      Effect.promise(() => fs.readFile(options.baseline, "utf-8")),
      Effect.promise(() => fs.readFile(options.current, "utf-8")),
    ]);

    const baseline = JSON.parse(baselineContent);
    const current = JSON.parse(currentContent);

    // Compare validation rates
    const baselineRate = baseline.statistics?.overallValidationRate || 0;
    const currentRate = current.statistics?.overallValidationRate || 0;
    const diff = currentRate - baselineRate;

    if (!options.quiet) {
      console.log(chalk.cyan("📊 Comparison Results:"));
      console.log(`  Baseline: ${baselineRate.toFixed(2)}%`);
      console.log(`  Current:  ${currentRate.toFixed(2)}%`);
      console.log(
        diff >= 0
          ? chalk.green(`  Change:   +${diff.toFixed(2)}%`)
          : chalk.red(`  Change:   ${diff.toFixed(2)}%`)
      );
    }

    const improved = diff >= 0;
    if (!options.quiet) {
      console.log(
        improved
          ? chalk.green("\n✅ Validation rate stable or improved")
          : chalk.red("\n❌ Validation rate regressed")
      );
    }

    return improved;
  });
