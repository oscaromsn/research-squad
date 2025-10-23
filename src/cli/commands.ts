/**
 * Research Squad CLI Commands
 *
 * Defines command-line interface using @effect/cli for Effect-based execution.
 * All commands are Effects that are provided with the MainLayer at runtime.
 *
 * **Commands:**
 * - `query` - Process a research query through the multi-agent system
 * - `list-sessions` - List active or historical research sessions
 * - `validate-baml` - Validate BAML client connectivity
 */

import { Args, Command, Options } from "@effect/cli";
import chalk from "chalk";
import { Array, Console, Effect, Option, Stream } from "effect";
import { handleStatusUpdate, runRepl } from "../core/repl.js";
import { BamlClientService } from "../services/BamlClientService.js";
import { MultiAgentOrchestratorService } from "../services/MultiAgentOrchestratorService.js";
import { SessionManagerService } from "../services/SessionManagerService.js";

/**
 * Query command - Process a research query
 *
 * Executes the full multi-agent research pipeline and outputs results.
 * Provides verbose mode for detailed progress information.
 *
 * @example
 * ```bash
 * bun run query "What is Effect-TS?" --context "Learning functional programming" --verbose
 * ```
 */
export const queryCommand = Command.make(
  "query",
  {
    query: Args.text({ name: "query" }).pipe(Args.atLeast(1)),
    context: Options.text("context").pipe(Options.withDefault("")),
    verbose: Options.boolean("verbose").pipe(
      Options.withAlias("v"),
      Options.withDefault(false)
    ),
    maxAgents: Options.integer("max-agents").pipe(
      Options.withDefault(10),
      Options.withDescription("Maximum number of parallel subagents")
    ),
  },
  ({ query: queryWords, context, verbose, maxAgents }) =>
    Effect.gen(function* () {
      // Join the array of words into a single query string
      const query = Array.join(queryWords, " ");

      if (verbose) {
        yield* Effect.logInfo("Starting query processing", {
          query,
          contextLength: context.length,
          maxAgents,
        });
      }

      const orchestrator = yield* MultiAgentOrchestratorService;
      const sessionManager = yield* SessionManagerService;
      const baml = yield* BamlClientService;

      // Decide using the fast decision function first
      const decision = yield* baml.determineResearchNeed(
        query,
        context,
        new Date().toISOString()
      );

      if (!decision.needs_research) {
        yield* baml.streamSimpleResponseToStdout(
          query,
          context,
          new Date().toISOString()
        );
        return;
      }
      if (
        decision.requires_clarification &&
        decision.suggested_clarifications.length > 0
      ) {
        for (const q of decision.suggested_clarifications) {
          yield* Console.log(q);
        }
        return;
      }

      if (verbose) {
        // Start async pipeline and stream status updates
        const started = yield* orchestrator.startStreamingQuery(
          query,
          context,
          {
            preDecision: decision,
            maxParallelSubagents: maxAgents,
          }
        );

        const status$ = sessionManager.getSessionStatusStream(
          started.sessionId
        );
        const progress$ = sessionManager.getAgentProgressStream(
          started.sessionId
        );

        // Print per-agent progress concurrently
        yield* progress$
          .pipe(
            Stream.filter((e) => (e as any).type !== "init"),
            Stream.runForEach((e) =>
              Effect.sync(() => {
                switch ((e as any).type) {
                  case "plan_update":
                    console.log(`📋 ${(e as any).text}`);
                    break;
                  case "task_declared":
                    console.log(
                      `🧩 Agent ${(e as any).agentIndex}: ${(e as any).taskName}`
                    );
                    break;
                  case "agent_progress":
                    console.log(
                      `☑️  Agent ${(e as any).agentIndex}: ${(e as any).sourcesFound} sources, ${(e as any).facts} facts`
                    );
                    break;
                  case "tool_call":
                    console.log(
                      `🔧 Agent ${(e as any).agentIndex}: ${(e as any).tool}`
                    );
                    break;
                  case "started":
                    console.log(
                      `🔎 Agent ${(e as any).agentIndex}: ${(e as any).taskName}`
                    );
                    break;
                  case "completed":
                    console.log(
                      `✅ Agent ${(e as any).agentIndex}: ${(e as any).taskName} — ${(e as any).sourcesFound} sources, ${(e as any).facts} facts`
                    );
                    break;
                  case "failed":
                    console.log(
                      `⚠️  Agent ${(e as any).agentIndex}: ${(e as any).taskName} failed`
                    );
                    break;
                }
              })
            )
          )
          .pipe(Effect.forkDaemon);
        yield* status$.pipe(
          Stream.tap((s) => handleStatusUpdate(s)),
          Stream.filter((s) => s === "completed" || s === "failed"),
          Stream.take(1),
          Stream.runDrain
        );

        // Fetch final state from history and print report
        const history = yield* sessionManager.getSessionHistory();
        const final = history.find((s) => s.sessionId === started.sessionId);
        if (!final) {
          yield* Console.log(
            chalk.red("Research session not found in history.")
          );
          return;
        }
        if (final.status === "failed") {
          yield* Console.log(
            chalk.red("\n❌ Research Failed\n") +
              chalk.gray(`Reason: ${final.errorMessage ?? "Unknown error"}\n`)
          );
          return yield* Effect.fail(
            new Error(final.errorMessage ?? "Research failed")
          );
        }
        if (final.synthesizedResult) {
          // The orchestrator streamed the final answer during synthesis.
          // Print only additional sections for verbose mode.
          yield* Console.log("\n=== Key Findings ===\n");
          for (const [
            i,
            finding,
          ] of final.synthesizedResult.key_findings.entries()) {
            yield* Console.log(`${i + 1}. ${finding}`);
          }

          yield* Console.log("\n=== Sources ===\n");
          for (const [
            i,
            source,
          ] of final.synthesizedResult.sources_used.entries()) {
            yield* Console.log(`${i + 1}. ${source}`);
          }

          yield* Console.log(
            `\n=== Confidence: ${(final.synthesizedResult.confidence_level * 100).toFixed(1)}% ===\n`
          );
        } else {
          yield* Console.log("Research completed (no result)");
        }
      } else {
        // Non-verbose: show a brief progress note, stream per-agent updates, then stream final answer during synthesis.
        yield* Console.log(
          chalk.gray(
            "\n🧠 Researching... you'll see the answer stream in a moment.\n"
          )
        );

        const started = yield* orchestrator.startStreamingQuery(
          query,
          context,
          { preDecision: decision, maxParallelSubagents: maxAgents }
        );

        const status$ = sessionManager.getSessionStatusStream(
          started.sessionId
        );
        const progress$ = sessionManager.getAgentProgressStream(
          started.sessionId
        );

        // Print condensed per-agent updates to stderr to avoid mixing with streamed answer
        yield* progress$
          .pipe(
            Stream.filter((e) => (e as any).type !== "init"),
            Stream.runForEach((e) =>
              Effect.sync(() => {
                switch ((e as any).type) {
                  case "started":
                    console.error(
                      `🔎 Agent ${(e as any).agentIndex}: ${(e as any).taskName}`
                    );
                    break;
                  case "completed":
                    console.error(
                      `✅ Agent ${(e as any).agentIndex}: ${(e as any).taskName} — ${(e as any).sourcesFound} sources, ${(e as any).facts} facts`
                    );
                    break;
                  case "failed":
                    console.error(
                      `⚠️  Agent ${(e as any).agentIndex}: ${(e as any).taskName} failed`
                    );
                    break;
                }
              })
            )
          )
          .pipe(Effect.forkDaemon);

        // Wait for terminal status; synthesis streaming happens in orchestrator
        yield* status$.pipe(
          Stream.filter((s) => s === "completed" || s === "failed"),
          Stream.take(1),
          Stream.runDrain
        );
      }
    })
);

/**
 * List sessions command - Display active or historical sessions
 *
 * Shows all research sessions with their status, query, and timing information.
 * Can filter to show only active sessions or include historical ones.
 *
 * @example
 * ```bash
 * bun run list-sessions --active
 * bun run list-sessions --all
 * ```
 */
export const listSessionsCommand = Command.make(
  "list-sessions",
  {
    active: Options.boolean("active").pipe(
      Options.withDefault(true),
      Options.withDescription("Show only active sessions")
    ),
    all: Options.boolean("all").pipe(
      Options.withDefault(false),
      Options.withDescription("Show all sessions including history")
    ),
  },
  ({ active, all }) =>
    Effect.gen(function* () {
      const sessionManager = yield* SessionManagerService;

      // Get sessions based on filter
      const sessions = all
        ? [
            ...(yield* sessionManager.getAllSessions()),
            ...(yield* sessionManager.getSessionHistory()),
          ]
        : active
          ? yield* sessionManager.getAllSessions()
          : yield* sessionManager.getSessionHistory();

      yield* Effect.logInfo(
        `Found ${sessions.length} ${all ? "total" : active ? "active" : "historical"} sessions`
      );

      if (sessions.length === 0) {
        yield* Console.log("\nNo sessions found.\n");
        return;
      }

      yield* Console.log("\n=== Research Sessions ===\n");
      for (const session of sessions) {
        yield* Console.log(`Session ID: ${session.sessionId}`);
        yield* Console.log(`Query: ${session.query}`);
        yield* Console.log(`Status: ${session.status}`);
        yield* Console.log(`Created: ${session.createdAt.toString()}`);
        yield* Console.log(`Updated: ${session.updatedAt.toString()}`);
        if (session.totalDuration) {
          yield* Console.log(
            `Duration: ${(session.totalDuration / 1000).toFixed(2)}s`
          );
        }
        if (session.agentFindings.length > 0) {
          yield* Console.log(
            `Findings: ${session.agentFindings.length} agent reports`
          );
        }
        yield* Console.log("---");
      }
    })
);

/**
 * Validate BAML command - Check BAML client connectivity
 *
 * Tests the BAML client by making a simple test call to verify
 * that the LLM integration is working correctly.
 *
 * @example
 * ```bash
 * bun run validate-baml
 * ```
 */
export const validateBamlCommand = Command.make("validate-baml", {}, () =>
  Effect.gen(function* () {
    yield* Effect.logInfo("Validating BAML client configuration...");

    const bamlClient = yield* BamlClientService;

    // Test simple call with timeout
    const currentDate = new Date().toISOString();
    const testResult = yield* bamlClient
      .determineResearchNeed("Test query for validation", "", currentDate)
      .pipe(Effect.timeout("10 seconds"));

    yield* Effect.logInfo("BAML client validated successfully", {
      needsResearch: testResult.needs_research,
      estimatedComplexity: testResult.estimated_complexity,
    });

    yield* Console.log("\n✅ BAML client is working correctly\n");
    yield* Console.log(`Test query evaluation:`);
    yield* Console.log(`  Needs research: ${testResult.needs_research}`);
    yield* Console.log(
      `  Estimated complexity: ${testResult.estimated_complexity}`
    );
    yield* Console.log(`  Reasoning: ${testResult.reasoning}\n`);
  }).pipe(
    Effect.catchAll((error) =>
      Effect.gen(function* () {
        yield* Effect.logError("BAML validation failed", { error });
        yield* Console.error("\n❌ BAML client validation failed\n");
        yield* Console.error(
          `Error: ${error instanceof Error ? error.message : String(error)}\n`
        );
        return yield* Effect.die(error);
      })
    )
  )
);

/**
 * Validate command - Validate tool call schemas against research logs
 *
 * Validates research logs using the existing validation system.
 * This wraps the complex validation logic from validate.ts in Effect.
 *
 * @example
 * ```bash
 * bun run validate data/research-logs --include-har --format json
 * ```
 */
export const validateCommand = Command.make(
  "validate",
  {
    logPath: Args.directory({ name: "log-path" }),
    includeHar: Options.boolean("include-har").pipe(
      Options.withDefault(false),
      Options.withDescription("Also parse HAR files for cross-validation")
    ),
    outputReport: Options.text("output-report").pipe(
      Options.withAlias("r"),
      Options.optional,
      Options.withDescription("Path for JSON report output")
    ),
    format: Options.choice("format", ["console", "json", "both"]).pipe(
      Options.withAlias("f"),
      Options.withDefault("console" as const),
      Options.withDescription("Output format")
    ),
    samples: Options.integer("samples").pipe(
      Options.withAlias("s"),
      Options.withDefault(3),
      Options.withDescription("Number of validation samples to show")
    ),
    verbose: Options.boolean("verbose").pipe(
      Options.withAlias("v"),
      Options.withDefault(false)
    ),
    quiet: Options.boolean("quiet").pipe(
      Options.withAlias("q"),
      Options.withDefault(false)
    ),
    outputDir: Options.text("output-dir").pipe(
      Options.optional,
      Options.withDescription("Output directory for reports")
    ),
  },
  ({
    logPath,
    includeHar,
    outputReport,
    format,
    samples,
    verbose,
    quiet,
    outputDir,
  }) =>
    Effect.gen(function* () {
      yield* Effect.logInfo("Running validation suite", {
        logPath,
        includeHar,
        format,
      });

      // Import validation logic dynamically to avoid circular dependencies
      const { runValidation } = yield* Effect.promise(
        () => import("../validation/cli-validation.js")
      );

      // Run validation and handle exit codes
      const success = yield* runValidation({
        logPath,
        includeHar,
        outputReport: Option.getOrUndefined(outputReport),
        format,
        samples,
        verbose,
        quiet,
        outputDir: Option.getOrUndefined(outputDir),
      });

      if (!success) {
        return yield* Effect.fail(new Error("Validation failed"));
      }
    })
);

/**
 * Analyze command - Analyze tool usage patterns
 *
 * Analyzes tool usage statistics from research logs.
 *
 * @example
 * ```bash
 * bun run analyze data/research-logs --output-report usage.json
 * ```
 */
export const analyzeCommand = Command.make(
  "analyze",
  {
    logPath: Args.directory({ name: "log-path" }),
    outputReport: Options.text("output-report").pipe(
      Options.withAlias("r"),
      Options.optional,
      Options.withDescription("Path for analysis report output")
    ),
    includeUsage: Options.boolean("include-usage").pipe(
      Options.withDefault(true),
      Options.withDescription("Include detailed usage analysis")
    ),
    verbose: Options.boolean("verbose").pipe(
      Options.withAlias("v"),
      Options.withDefault(false)
    ),
    quiet: Options.boolean("quiet").pipe(
      Options.withAlias("q"),
      Options.withDefault(false)
    ),
  },
  ({ logPath, outputReport, includeUsage, verbose, quiet }) =>
    Effect.gen(function* () {
      yield* Effect.logInfo("Running usage analysis", { logPath });

      const { runAnalysis } = yield* Effect.promise(
        () => import("../validation/cli-validation.js")
      );

      yield* runAnalysis({
        logPath,
        outputReport: Option.getOrUndefined(outputReport),
        includeUsage,
        verbose,
        quiet,
      });
    })
);

/**
 * Compare command - Compare two validation reports
 *
 * Compares baseline and current validation reports to detect regressions.
 *
 * @example
 * ```bash
 * bun run compare baseline.json current.json
 * ```
 */
export const compareCommand = Command.make(
  "compare",
  {
    baseline: Args.file({ name: "baseline", exists: "yes" }),
    current: Args.file({ name: "current", exists: "yes" }),
    verbose: Options.boolean("verbose").pipe(
      Options.withAlias("v"),
      Options.withDefault(false)
    ),
    quiet: Options.boolean("quiet").pipe(
      Options.withAlias("q"),
      Options.withDefault(false)
    ),
  },
  ({ baseline, current, verbose, quiet }) =>
    Effect.gen(function* () {
      yield* Effect.logInfo("Comparing validation reports", {
        baseline,
        current,
      });

      const { runComparison } = yield* Effect.promise(
        () => import("../validation/cli-validation.js")
      );

      const improved = yield* runComparison({
        baseline,
        current,
        verbose,
        quiet,
      });

      if (!improved) {
        return yield* Effect.fail(new Error("Regression detected"));
      }
    })
);

/**
 * Complete CLI with all subcommands
 *
 * This is a pure container command - it has no handler of its own.
 * When invoked, @effect/cli will route to the appropriate subcommand
 * or display help if no valid subcommand is provided.
 *
 * **Critical Pattern:**
 * Container commands should NOT have handlers. The presence of a handler
 * creates ambiguous semantics where @effect/cli might execute the parent
 * handler instead of routing to subcommands.
 *
 * @see Effect best practice: "Make impossible states unrepresentable"
 */
export const cli = Command.make("research-squad", {}).pipe(
  Command.withSubcommands([
    // Interactive shell
    Command.make("shell", {}, () => runRepl),
    queryCommand,
    listSessionsCommand,
    validateBamlCommand,
    validateCommand,
    analyzeCommand,
    compareCommand,
  ])
);
