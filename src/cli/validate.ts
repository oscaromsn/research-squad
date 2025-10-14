#!/usr/bin/env node

import { writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import chalk from "chalk";
import { Command } from "commander";
import glob from "fast-glob";
import { analyzeValidationResults } from "../validation/analyzers/stats-analyzer";
import {
  type HarParseResult,
  parseHarFiles,
} from "../validation/parsers/har-parser";
// Import validation modules
import {
  type JsonParseResult,
  parseJsonFiles,
} from "../validation/parsers/json-parser";
import {
  consoleReporter,
  reportParsingResults,
  reportToolStatistics,
  reportValidationSummary,
} from "../validation/reporters/console-reporter";
import { jsonReporter } from "../validation/reporters/json-reporter";
import {
  type ValidationResult,
  validateToolInputs,
} from "../validation/validators/tool-validator";

// ============================================================================
// CLI INTERFACE
// ============================================================================

const program = new Command();

interface GlobalOptions {
  verbose: boolean;
  quiet: boolean;
  outputDir?: string;
}

// ============================================================================
// HELPER FUNCTIONS FOR VALIDATION WORKFLOW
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
  // Parse JSON files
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

  // Parse HAR files (if requested)
  let harResults: HarParseResult[] | undefined;
  if (harFiles.length > 0) {
    if (!quiet) {
      console.log(chalk.cyan("\n🌐 Parsing HAR archive files..."));
    }

    harResults = [];
    let harFileIndex = 0;
    for (const filePath of harFiles) {
      harFileIndex++;
      if (!quiet) {
        consoleReporter.reportProgress(
          harFileIndex,
          harFiles.length,
          "Parsing HAR files"
        );
      }
      const result = await parseHarFiles([filePath]);
      harResults.push(...result);
    }
  }

  return { jsonResults, harResults };
}

function validateToolCalls(
  jsonResults: JsonParseResult[],
  quiet: boolean
): ValidationResult[] {
  const allToolCalls = jsonResults.flatMap((result) => result.toolCalls);

  if (!quiet) {
    console.log(
      chalk.cyan(`\n✅ Validating ${allToolCalls.length} tool calls...`)
    );
  }

  const validationResults: ValidationResult[] = [];
  allToolCalls.forEach((toolCall, index) => {
    if (!quiet && index % 100 === 0) {
      consoleReporter.reportProgress(
        index + 1,
        allToolCalls.length,
        "Validating tool calls"
      );
    }

    const result = validateToolInputs([
      {
        toolName: toolCall.toolName,
        toolInput: toolCall.toolInput,
        metadata: {
          sourceFile: toolCall.metadata.sourceFile,
          agentName: toolCall.metadata.agentName,
        },
      },
    ]);

    validationResults.push(...result);
  });

  return validationResults;
}

async function generateReports(
  format: "console" | "json" | "both",
  stats: ReturnType<typeof analyzeValidationResults>,
  validationResults: ValidationResult[],
  jsonResults: JsonParseResult[],
  harResults: HarParseResult[] | undefined,
  options: {
    samples: number;
    outputReport: string | undefined;
    outputDir: string | undefined;
    quiet: boolean;
  }
): Promise<void> {
  if (format === "console" || format === "both") {
    if (!options.quiet) {
      reportValidationSummary(stats);
      reportToolStatistics(stats.toolStatistics);
      reportParsingResults(jsonResults, harResults);

      if (options.samples > 0) {
        consoleReporter.reportValidationSamples(
          validationResults,
          options.samples
        );
      }
    }
  }

  if (format === "json" || format === "both") {
    const outputPath =
      options.outputReport ||
      join(
        options.outputDir || "./reports",
        `validation-report-${Date.now()}.json`
      );

    const fileResults = jsonResults.map((result) => ({
      filename: result.filename,
      success: result.success,
      toolCallCount: result.toolCalls.length,
      validCount: validationResults.filter(
        (v) => v.metadata?.sourceFile === result.filename && v.isValid
      ).length,
      invalidCount: validationResults.filter(
        (v) => v.metadata?.sourceFile === result.filename && !v.isValid
      ).length,
      errors: result.errors,
    }));

    const reportPath = await jsonReporter.generateValidationReport(
      stats,
      stats.toolStatistics,
      validationResults,
      fileResults,
      outputPath,
      stats.executionTime
    );

    if (!options.quiet) {
      console.log(chalk.green(`\n📊 Report saved to: ${reportPath}`));
    }
  }
}

// ============================================================================
// MAIN VALIDATION COMMAND
// ============================================================================

async function validateCommand(
  logPath: string,
  options: {
    includeHar: boolean;
    outputReport?: string;
    format: "console" | "json" | "both";
    samples: number;
  } & GlobalOptions
): Promise<void> {
  const startTime = Date.now();

  try {
    if (!options.quiet) {
      console.log(chalk.bold.blue("🔍 Research Squad Validation Suite"));
      console.log(
        chalk.gray("Validating tool call schemas against research logs...\n")
      );
    }

    // 1. Discover files
    const { jsonFiles, harFiles } = await discoverFiles(
      logPath,
      options.includeHar,
      options.verbose
    );

    if (jsonFiles.length === 0) {
      console.log(chalk.yellow("⚠️  No JSON files found in the specified path"));
      return;
    }

    // 2. Parse files
    const { jsonResults, harResults } = await parseLogFiles(
      jsonFiles,
      harFiles,
      options.quiet
    );

    // 3. Extract and validate tool calls
    const allToolCalls = jsonResults.flatMap((result) => result.toolCalls);

    if (allToolCalls.length === 0) {
      console.log(chalk.yellow("⚠️  No tool calls found in JSON files"));
      return;
    }

    const validationResults = validateToolCalls(jsonResults, options.quiet);

    // 4. Analyze results
    const executionTime = Date.now() - startTime;
    const stats = analyzeValidationResults(validationResults, executionTime);

    // 5. Generate reports
    await generateReports(
      options.format,
      stats,
      validationResults,
      jsonResults,
      harResults,
      {
        samples: options.samples,
        outputReport: options.outputReport,
        outputDir: options.outputDir,
        quiet: options.quiet,
      }
    );

    // 6. Exit with appropriate status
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

    process.exit(success ? 0 : 1);
  } catch (error) {
    console.error(chalk.red("❌ Validation failed:"));
    console.error(error instanceof Error ? error.message : String(error));

    if (options.verbose && error instanceof Error && error.stack) {
      console.error(chalk.gray(error.stack));
    }

    process.exit(1);
  }
}

// ============================================================================
// ANALYZE COMMAND
// ============================================================================

async function analyzeCommand(
  logPath: string,
  options: {
    outputReport?: string;
    includeUsage: boolean;
  } & GlobalOptions
): Promise<void> {
  try {
    if (!options.quiet) {
      console.log(chalk.bold.blue("📊 Research Squad Usage Analysis"));
      console.log(
        chalk.gray("Analyzing tool usage patterns and statistics...\n")
      );
    }

    // Similar file discovery and parsing logic as validate command
    const jsonFiles = await glob("**/*.json", {
      cwd: logPath,
      absolute: true,
      ignore: ["**/node_modules/**", "**/dist/**"],
    });

    if (jsonFiles.length === 0) {
      console.log(chalk.yellow("⚠️  No JSON files found in the specified path"));
      return;
    }

    const jsonResults = await parseJsonFiles(jsonFiles);
    const allToolCalls = jsonResults.flatMap((result) => result.toolCalls);

    // Perform usage analysis
    const { analyzeParsedToolCalls } = await import(
      "../validation/analyzers/stats-analyzer"
    );
    const usageAnalysis = analyzeParsedToolCalls(allToolCalls);

    // Display results
    if (!options.quiet) {
      console.log(chalk.bold.yellow("\nTool Usage Statistics:"));
      for (const [toolName, stats] of Object.entries(
        usageAnalysis.toolUsageStats
      )) {
        console.log(
          `  ${toolName}: ${stats.count} calls (${stats.percentage.toFixed(1)}%)`
        );
        console.log(`    Avg input size: ${stats.averageInputSize} chars`);
        console.log(
          `    Used by ${stats.uniqueAgents} agents across ${stats.uniqueFiles} files`
        );
      }

      console.log(chalk.bold.yellow("\nAgent Statistics:"));
      const topAgents = Object.entries(usageAnalysis.agentStats)
        .sort(([, a], [, b]) => b.toolCallCount - a.toolCallCount)
        .slice(0, 10);

      for (const [agentName, stats] of topAgents) {
        console.log(
          `  ${agentName}: ${stats.toolCallCount} calls, ${stats.uniqueTools} unique tools`
        );
      }
    }

    // Save detailed report if requested
    if (options.outputReport) {
      const reportPath = resolve(options.outputReport);
      await writeFile(
        reportPath,
        JSON.stringify(
          {
            timestamp: new Date().toISOString(),
            analysis: usageAnalysis,
            summary: {
              totalToolCalls: allToolCalls.length,
              uniqueTools: Object.keys(usageAnalysis.toolUsageStats).length,
              uniqueAgents: Object.keys(usageAnalysis.agentStats).length,
              uniqueFiles: Object.keys(usageAnalysis.fileStats).length,
            },
          },
          null,
          2
        )
      );

      if (!options.quiet) {
        console.log(
          chalk.green(`\n📄 Analysis report saved to: ${reportPath}`)
        );
      }
    }
  } catch (error) {
    console.error(chalk.red("❌ Analysis failed:"));
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

// ============================================================================
// COMPARE COMMAND
// ============================================================================

async function compareCommand(
  baseline: string,
  current: string,
  options: GlobalOptions
): Promise<void> {
  try {
    if (!options.quiet) {
      console.log(chalk.bold.blue("📈 Validation Report Comparison"));
      console.log(chalk.gray("Comparing validation results...\n"));
    }

    // Load reports
    const baselineReportRaw = await jsonReporter.loadReport(baseline);
    const currentReportRaw = await jsonReporter.loadReport(current);

    // Ensure both are validation reports with type guard
    if (baselineReportRaw.metadata.reportType !== "validation") {
      throw new Error(
        `Baseline file must be a validation report, got: ${baselineReportRaw.metadata.reportType}`
      );
    }
    if (currentReportRaw.metadata.reportType !== "validation") {
      throw new Error(
        `Current file must be a validation report, got: ${currentReportRaw.metadata.reportType}`
      );
    }

    // Type assertions are safe after runtime checks above
    const baselineReport =
      baselineReportRaw as import("../validation/reporters/json-reporter").ValidationReport;
    const currentReport =
      currentReportRaw as import("../validation/reporters/json-reporter").ValidationReport;

    // Perform comparison
    const comparison = jsonReporter.compareReports(
      baselineReport,
      currentReport
    );

    // Display results
    if (!options.quiet) {
      console.log(
        chalk.bold(
          comparison.improved
            ? chalk.green("✅ Improvement detected")
            : chalk.red("❌ Regression detected")
        )
      );

      console.log(chalk.bold("\nComparison Summary:"));
      console.log(comparison.summary);

      if (comparison.validationRateDiff !== 0) {
        const color = comparison.validationRateDiff > 0 ? "green" : "red";
        console.log(
          chalk[color](
            `  Validation rate change: ${comparison.validationRateDiff > 0 ? "+" : ""}${comparison.validationRateDiff.toFixed(2)}%`
          )
        );
      }

      if (comparison.resolvedErrors.length > 0) {
        console.log(
          chalk.green(
            `\n✅ Resolved errors (${comparison.resolvedErrors.length}):`
          )
        );
        for (const error of comparison.resolvedErrors.slice(0, 5)) {
          console.log(`  • ${error}`);
        }
      }

      if (comparison.newErrors.length > 0) {
        console.log(
          chalk.red(`\n❌ New errors (${comparison.newErrors.length}):`)
        );
        for (const error of comparison.newErrors.slice(0, 5)) {
          console.log(`  • ${error}`);
        }
      }
    }

    process.exit(comparison.improved ? 0 : 1);
  } catch (error) {
    console.error(chalk.red("❌ Comparison failed:"));
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

// ============================================================================
// CLI SETUP
// ============================================================================

program
  .name("validate-schemas")
  .description("Research Squad multi-agent system validation suite")
  .version("1.0.0");

// Global options
program
  .option("-v, --verbose", "Enable verbose output", false)
  .option("-q, --quiet", "Suppress non-essential output", false)
  .option(
    "-o, --output-dir <dir>",
    "Output directory for reports",
    "./reports"
  );

// Validate command
program
  .command("validate")
  .description("Validate tool call schemas against research logs")
  .argument("<log-path>", "Path to directory containing research logs")
  .option("--include-har", "Also parse HAR files for cross-validation", false)
  .option("-r, --output-report <path>", "Path for JSON report output")
  .option(
    "-f, --format <format>",
    "Output format: console, json, or both",
    "console"
  )
  .option("-s, --samples <count>", "Number of validation samples to show", "3")
  .action(async (logPath, options) => {
    const globalOptions = program.opts() as GlobalOptions;
    await validateCommand(logPath, {
      ...options,
      ...globalOptions,
      samples: parseInt(options.samples, 10),
    });
  });

// Analyze command
program
  .command("analyze")
  .description("Analyze tool usage patterns and statistics")
  .argument("<log-path>", "Path to directory containing research logs")
  .option("-r, --output-report <path>", "Path for analysis report output")
  .option("--include-usage", "Include detailed usage analysis", true)
  .action(async (logPath, options) => {
    const globalOptions = program.opts() as GlobalOptions;
    await analyzeCommand(logPath, { ...options, ...globalOptions });
  });

// Compare command
program
  .command("compare")
  .description("Compare two validation reports")
  .argument("<baseline>", "Path to baseline validation report")
  .argument("<current>", "Path to current validation report")
  .action(async (baseline, current) => {
    const globalOptions = program.opts() as GlobalOptions;
    await compareCommand(baseline, current, globalOptions);
  });

// Help command
program
  .command("help")
  .description("Show detailed help information")
  .action(() => {
    console.log(chalk.bold.blue("Research Squad Validation Suite"));
    console.log(
      chalk.gray(
        "TypeScript-based validation for multi-agent research system\n"
      )
    );

    console.log(chalk.bold("Commands:"));
    console.log("  validate <path>     Validate tool schemas against logs");
    console.log("  analyze <path>      Analyze tool usage patterns");
    console.log("  compare <a> <b>     Compare two validation reports");
    console.log("");

    console.log(chalk.bold("Examples:"));
    console.log("  validate-schemas validate ./research-logs --include-har");
    console.log("  validate-schemas validate ./logs -f json -r report.json");
    console.log("  validate-schemas analyze ./logs --output-report usage.json");
    console.log("  validate-schemas compare baseline.json current.json");
    console.log("");

    console.log(chalk.bold("For detailed options:"));
    console.log("  validate-schemas <command> --help");
  });

// Parse CLI arguments
if (process.argv.length <= 2) {
  program.outputHelp();
  process.exit(0);
}

program.parse();
