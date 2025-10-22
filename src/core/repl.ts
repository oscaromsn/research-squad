/**
 * Interactive REPL Implementation
 *
 * Provides a conversational Read-Eval-Print loop that routes queries either
 * to a direct response or launches the full research pipeline with live status
 * updates. Uses Effect-TS patterns for typed errors, streaming, and loop control.
 */

import { Prompt } from "@effect/cli";
import chalk from "chalk";
import { Console, Data, Effect, Match, Stream } from "effect";
import type { ResearchDecision } from "../../baml_client/types.js";
import type { SessionStatus } from "../domain/models/session.js";
import { withSessionContext } from "../infrastructure/logger.js";
import { BamlClientService } from "../services/BamlClientService.js";
import { MultiAgentOrchestratorService } from "../services/MultiAgentOrchestratorService.js";
import { SessionManagerService } from "../services/SessionManagerService.js";

/**
 * Typed error used for graceful exit from the REPL loop
 */
class UserExit extends Data.TaggedError("UserExit")<{}> {}

/**
 * Prompt the user for input. Returns non-empty string or fails with UserExit
 * when the user types "exit" (case-insensitive).
 */
function getUserInput() {
  return Effect.gen(function* () {
    // Loop until non-empty input or exit
    // Using imperative loop inside generator to avoid recursive types
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const userInput = yield* Prompt.text({ message: chalk.cyan("> ") });
      const trimmed = userInput.trim();
      if (trimmed.toLowerCase() === "exit") {
        return yield* Effect.fail(new UserExit());
      }
      if (trimmed.length === 0) {
        continue;
      }
      return trimmed;
    }
  });
}

/**
 * Map internal session status to user-friendly console updates.
 * Uses Match.value for compile-time exhaustiveness.
 */
export function handleStatusUpdate(status: SessionStatus): Effect.Effect<void> {
  return Match.value(status).pipe(
    Match.when("initializing", () =>
      Console.log(chalk.gray("⏳ Initializing research session..."))
    ),
    Match.when("planning", () =>
      Console.log(
        chalk.blue("🤔 Planning research strategy and identifying sub-tasks...")
      )
    ),
    Match.when("executing", () =>
      Console.log(
        chalk.yellow(
          "🚀 Executing sub-agents in parallel across multiple sources..."
        )
      )
    ),
    Match.when("synthesizing", () =>
      Console.log(
        chalk.magenta("📝 Synthesizing findings into a comprehensive report...")
      )
    ),
    Match.when("completed", () =>
      Console.log(chalk.green("✅ Research complete."))
    ),
    Match.when("failed", () =>
      Console.log(chalk.red("❌ Research pipeline failed."))
    ),
    Match.orElse(() =>
      Effect.logWarning(`Unknown status encountered: ${status}`)
    )
  );
}

/**
 * Decide how to handle the user's query based on the BAML agent decision.
 * - Show clarifications if needed
 * - Launch full research with live status streaming
 * - Provide a direct response if no research is required
 */
const handleResearchDecision = (
  decision: ResearchDecision,
  query: string,
  conversationContext: string
) =>
  Effect.gen(function* () {
    const orchestrator = yield* MultiAgentOrchestratorService;
    const sessionManager = yield* SessionManagerService;

    // Clarification branch
    if (
      decision.requires_clarification &&
      decision.suggested_clarifications.length > 0
    ) {
      yield* Console.log(
        chalk.yellow(`\n⚠️  Clarification Needed: ${decision.reasoning}\n`)
      );
      for (const q of decision.suggested_clarifications) {
        yield* Console.log(chalk.gray(`   • ${q}`));
      }
      yield* Console.log(
        chalk.gray("\nPlease provide more details or rephrase your query.\n")
      );
      return decision.reasoning;
    }

    // Full research branch
    if (decision.needs_research) {
      yield* Console.log(chalk.bold.blue(`\n🧠 ${decision.reasoning}`));
      yield* Console.log(
        chalk.gray(
          "Launching comprehensive research. This may take several minutes...\n"
        )
      );

      // Launch async pipeline and stream status updates
      const session = yield* orchestrator.startStreamingQuery(
        query,
        conversationContext
      );
      const statusStream = sessionManager.getSessionStatusStream(
        session.sessionId
      );

      // Tap all updates for UX and stop when terminal status is seen
      yield* statusStream.pipe(
        Stream.tap((s) => handleStatusUpdate(s)),
        Stream.filter((s) => s === "completed" || s === "failed"),
        Stream.take(1),
        Stream.runDrain
      );

      // Fetch final session from history (completed/failed)
      const history = yield* sessionManager.getSessionHistory();
      const finalSession = history.find(
        (s) => s.sessionId === session.sessionId
      );

      if (
        finalSession &&
        finalSession.status === "completed" &&
        finalSession.synthesizedResult
      ) {
        yield* Console.log(chalk.bold.green("\n" + "=".repeat(70)));
        yield* Console.log(chalk.bold.green("RESEARCH REPORT"));
        yield* Console.log(chalk.bold.green("=".repeat(70) + "\n"));
        yield* Console.log(finalSession.synthesizedResult.answer);
        yield* Console.log(
          chalk.gray(
            `\n${"─".repeat(70)}\n` +
              `Sources: ${finalSession.synthesizedResult.sources_used.length} | ` +
              `Confidence: ${(finalSession.synthesizedResult.confidence_level * 10).toFixed(1)}/10\n`
          )
        );
        return finalSession.synthesizedResult.answer;
      } else if (finalSession && finalSession.status === "failed") {
        const errorMsg = finalSession.errorMessage || "Unknown error";
        yield* Console.log(
          chalk.red(`\n❌ Research Failed\n`) +
            chalk.gray(`Reason: ${errorMsg}\n`)
        );
        return `Research failed: ${errorMsg}`;
      } else {
        yield* Console.log(
          chalk.yellow("\n⚠️ Research completed but no report was generated.\n")
        );
        return "Research completed without a final report.";
      }
    }

    // Direct response branch
    yield* Console.log(chalk.cyan(`\n🤖 ${decision.reasoning}\n`));
    return decision.reasoning;
  });

/**
 * Main REPL program
 */
export const runRepl = Effect.gen(function* () {
  const baml = yield* BamlClientService;

  // Banner
  yield* Console.log(chalk.bold.blue("\n" + "=".repeat(70)));
  yield* Console.log(
    chalk.bold.blue("  🔬 RESEARCH SQUAD - Interactive Research Shell")
  );
  yield* Console.log(chalk.bold.blue("=".repeat(70)));
  yield* Console.log(
    chalk.gray(
      "\nAsk complex research questions and get comprehensive, AI-powered answers."
    )
  );
  yield* Console.log(chalk.gray('Type "exit" to quit.\n'));

  // Simple conversation context as string (can be evolved to structured)
  let conversationContext = "";

  // Use a synthetic context id for log annotation (no session mutation)
  const replContextId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}`;

  const singleTurn = Effect.gen(function* () {
    const userInput = yield* getUserInput();
    conversationContext += `\n\n[User Query]\n${userInput}`;

    const decision = yield* baml.determineResearchNeed(
      userInput,
      conversationContext,
      new Date().toISOString()
    );

    const response = yield* handleResearchDecision(
      decision,
      userInput,
      conversationContext
    );

    conversationContext += `\n\n[Agent Response]\n${response}`;
    yield* Effect.logDebug("Conversation context updated", {
      length: conversationContext.length,
    });
  }).pipe(withSessionContext(replContextId));

  // Effect.forever for loop control; exit gracefully on UserExit
  yield* Effect.forever(singleTurn).pipe(
    Effect.catchAll((err) =>
      Effect.gen(function* () {
        if (
          typeof err === "object" &&
          err &&
          (err as any)._tag === "UserExit"
        ) {
          yield* Console.log(chalk.blue("\n" + "=".repeat(70)));
          yield* Console.log(
            chalk.blue("  👋 Thank you for using Research Squad!")
          );
          yield* Console.log(chalk.blue("=".repeat(70) + "\n"));
          return;
        }
        return yield* Effect.fail(err as any);
      })
    )
  );
});
