/**
 * CLI Command Router
 *
 * Manual command routing for reliability and explicitness.
 * Parses command-line arguments and dispatches to the appropriate command.
 *
 * This approach is more explicit than @effect/cli's automatic routing
 * and easier to debug, while maintaining full Effect integration.
 */

import { Effect } from "effect";
import { BamlClientService } from "../services/BamlClientService.js";
import { MultiAgentOrchestratorService } from "../services/MultiAgentOrchestratorService.js";
import { SessionManagerService } from "../services/SessionManagerService.js";

/**
 * Parse command-line arguments into structured options
 */
interface ParsedArgs {
  command: string;
  args: string[];
  options: Record<string, string | boolean>;
}

function parseArgs(argv: string[]): ParsedArgs {
  const [command, ...rest] = argv;

  const args: string[] = [];
  const options: Record<string, string | boolean> = {};

  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];

    // Type guard: ensure arg is defined
    if (!arg) continue;

    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const nextArg = rest[i + 1];

      if (nextArg && !nextArg.startsWith("--") && !nextArg.startsWith("-")) {
        options[key] = nextArg;
        i++; // Skip next arg since we consumed it
      } else {
        options[key] = true;
      }
    } else if (arg.startsWith("-")) {
      const key = arg.slice(1);
      options[key] = true;
    } else {
      args.push(arg);
    }
  }

  return { command: command || "help", args, options };
}

/**
 * Query command - Process a research query
 */
const queryCommand = (
  args: string[],
  options: Record<string, string | boolean>
) =>
  Effect.gen(function* () {
    const query = args[0];

    if (!query) {
      console.log("Error: Query text is required");
      console.log("\nUsage: research-squad query <query> [options]");
      console.log("\nOptions:");
      console.log("  --context <text>      Additional context for the query");
      console.log(
        "  --max-agents <number> Maximum number of parallel subagents (default: 10)"
      );
      console.log("  --verbose, -v         Show detailed output");
      return yield* Effect.fail(new Error("Missing query argument"));
    }

    const context = typeof options.context === "string" ? options.context : "";
    const verbose = !!(options.verbose || options.v);
    const maxAgents =
      typeof options["max-agents"] === "string"
        ? Number.parseInt(options["max-agents"], 10)
        : 10;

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
    } else if (!verbose && session.synthesizedResult) {
      // Brief output
      console.log(session.synthesizedResult.answer);
    } else {
      console.log("Research completed (no result)");
    }
  });

/**
 * List sessions command - Display active or historical sessions
 */
const listSessionsCommand = (
  _args: string[],
  options: Record<string, string | boolean>
) =>
  Effect.gen(function* () {
    const sessionManager = yield* SessionManagerService;

    const all = !!options.all;
    const active = !all && options.active !== false;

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
        console.log(`Duration: ${(session.totalDuration / 1000).toFixed(2)}s`);
      }
      if (session.agentFindings.length > 0) {
        console.log(`Findings: ${session.agentFindings.length} agent reports`);
      }
      console.log("---");
    }
  });

/**
 * Validate BAML command - Check BAML client connectivity
 */
const validateBamlCommand = (
  _args: string[],
  _options: Record<string, string | boolean>
) =>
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
    console.log("Test query evaluation:");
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
  );

/**
 * Help command - Display usage information
 */
const helpCommand = (
  _args: string[],
  _options: Record<string, string | boolean>
) =>
  Effect.succeed(undefined).pipe(
    Effect.tap(() =>
      Effect.sync(() => {
        console.log(
          "\n┌─────────────────────────────────────────────────────┐"
        );
        console.log("│         Research Squad CLI - Effect Edition        │");
        console.log("│    Multi-Agent Research System Powered by Effect   │");
        console.log(
          "└─────────────────────────────────────────────────────┘\n"
        );

        console.log("USAGE:");
        console.log("  research-squad <command> [arguments] [options]\n");

        console.log("COMMANDS:");
        console.log(
          "  query <query>         Process a research query through the multi-agent system"
        );
        console.log(
          "  list-sessions         List active or historical research sessions"
        );
        console.log(
          "  validate-baml         Validate BAML client connectivity and LLM integration"
        );
        console.log("  help                  Show this help message\n");

        console.log("QUERY OPTIONS:");
        console.log("  --context <text>      Additional context for the query");
        console.log(
          "  --max-agents <N>      Maximum parallel subagents (default: 10)"
        );
        console.log(
          "  --verbose, -v         Show detailed output with findings and sources\n"
        );

        console.log("LIST-SESSIONS OPTIONS:");
        console.log(
          "  --active              Show only active sessions (default)"
        );
        console.log(
          "  --all                 Show all sessions including history\n"
        );

        console.log("EXAMPLES:");
        console.log('  research-squad query "What is Effect-TS?" --verbose');
        console.log(
          '  research-squad query "Climate change impacts" --context "For research paper" --max-agents 5'
        );
        console.log("  research-squad list-sessions --all");
        console.log("  research-squad validate-baml\n");

        console.log("DOCUMENTATION:");
        console.log("  Architecture:  docs/ARCHITECTURE.md");
        console.log("  Development:   docs/DEVELOPMENT.md\n");
      })
    )
  );

/**
 * Execute command based on parsed arguments
 *
 * This is the main command dispatcher that routes to the appropriate command handler.
 */
export const executeCommand = (argv: string[]) =>
  Effect.gen(function* () {
    const parsed = parseArgs(argv);

    switch (parsed.command) {
      case "query":
        return yield* queryCommand(parsed.args, parsed.options);

      case "list-sessions":
        return yield* listSessionsCommand(parsed.args, parsed.options);

      case "validate-baml":
        return yield* validateBamlCommand(parsed.args, parsed.options);

      case "help":
      case "--help":
      case "-h":
        return yield* helpCommand(parsed.args, parsed.options);

      default:
        console.log(`\n❌ Unknown command: ${parsed.command}\n`);
        return yield* helpCommand([], {});
    }
  });
