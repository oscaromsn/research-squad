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
import { Effect } from "effect";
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
    query: Args.text({ name: "query" }),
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
  ({ query, context, verbose, maxAgents }) =>
    Effect.gen(function* () {
      if (verbose) {
        yield* Effect.logInfo("Starting query processing", {
          query,
          contextLength: context.length,
          maxAgents,
        });
      }

      // Acquire orchestrator service
      const orchestrator = yield* MultiAgentOrchestratorService;

      // Process the query
      const session = yield* orchestrator.processQuery(query, context, {
        maxParallelSubagents: maxAgents,
      });

      // Output results
      yield* Effect.logInfo("Query completed successfully", {
        sessionId: session.sessionId,
        status: session.status,
        duration: session.totalDuration,
      });

      // Pretty print results if verbose
      if (verbose && session.synthesizedResult) {
        console.log("\n=== Research Results ===\n");
        console.log(session.synthesizedResult.answer);

        console.log("\n=== Key Findings ===\n");
        session.synthesizedResult.key_findings.forEach(
          (finding: string, i: number) => {
            console.log(`${i + 1}. ${finding}`);
          }
        );

        console.log("\n=== Sources ===\n");
        session.synthesizedResult.sources_used.forEach(
          (source: string, i: number) => {
            console.log(`${i + 1}. ${source}`);
          }
        );

        console.log(
          `\n=== Confidence: ${(session.synthesizedResult.confidence_level * 100).toFixed(1)}% ===\n`
        );
      } else if (!verbose) {
        // Brief output
        console.log(
          session.synthesizedResult?.answer || "Research completed (no result)"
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
        console.log("\nNo sessions found.\n");
        return;
      }

      console.log("\n=== Research Sessions ===\n");
      for (const session of sessions) {
        console.log(`Session ID: ${session.sessionId}`);
        console.log(`Query: ${session.query}`);
        console.log(`Status: ${session.status}`);
        console.log(`Created: ${session.createdAt.toString()}`);
        console.log(`Updated: ${session.updatedAt.toString()}`);
        if (session.totalDuration) {
          console.log(
            `Duration: ${(session.totalDuration / 1000).toFixed(2)}s`
          );
        }
        if (session.agentFindings.length > 0) {
          console.log(
            `Findings: ${session.agentFindings.length} agent reports`
          );
        }
        console.log("---");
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

    console.log("\n✅ BAML client is working correctly\n");
    console.log(`Test query evaluation:`);
    console.log(`  Needs research: ${testResult.needs_research}`);
    console.log(`  Estimated complexity: ${testResult.estimated_complexity}`);
    console.log(`  Reasoning: ${testResult.reasoning}\n`);
  }).pipe(
    Effect.catchAll((error) =>
      Effect.gen(function* () {
        yield* Effect.logError("BAML validation failed", { error });
        console.error("\n❌ BAML client validation failed\n");
        console.error(
          `Error: ${error instanceof Error ? error.message : String(error)}\n`
        );
        return yield* Effect.die(error);
      })
    )
  )
);

/**
 * Base command (required for subcommands to work)
 */
const baseCommand = Command.make("research-squad", {}, () => Effect.void);

/**
 * Complete CLI with all subcommands
 *
 * This is the main export that combines all commands into a single CLI application.
 */
export const cli = baseCommand.pipe(
  Command.withSubcommands([
    queryCommand,
    listSessionsCommand,
    validateBamlCommand,
  ])
);
