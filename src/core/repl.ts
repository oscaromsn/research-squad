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
import type { ResearchAction } from "../../baml_client/types.js";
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
 * Decide how to handle the user's query based on the main agent's action.
 * - Respond directly when possible
 * - Show clarifications if needed
 * - Launch full research with live status streaming
 */
const handleResearchAction = (
  action: ResearchAction,
  query: string,
  conversationContext: string
) =>
  Effect.gen(function* () {
    const orchestrator = yield* MultiAgentOrchestratorService;
    const sessionManager = yield* SessionManagerService;

    // Clarification branch (show only the questions)
    if (
      action.action === "ask_clarifications" &&
      action.clarification_questions &&
      action.clarification_questions.length > 0
    ) {
      for (const q of action.clarification_questions) {
        yield* Console.log(q);
      }
      return action.clarification_questions.join("\n");
    }

    // Full research branch
    if (action.action === "launch_research") {

      // Launch async pipeline and stream status updates
      const session = yield* orchestrator.startStreamingQuery(query, conversationContext);
      const statusStream = sessionManager.getSessionStatusStream(
        session.sessionId
      );
      const progressStream = sessionManager.getAgentProgressStream(
        session.sessionId
      );

      // Start progress printing concurrently (ignore 'init' events)
      yield* progressStream.pipe(
        Stream.filter((e) => (e as any).type !== "init"),
        Stream.runForEach((e) =>
          Effect.sync(() => {
            switch ((e as any).type) {
              case "plan_update":
                console.log(`📋 ${((e as any).text)}`);
                break;
              case "task_declared":
                console.log(
                  `🧩 Agent ${(e as any).agentIndex}: ${(e as any).taskName}`
                );
                if ((e as any).expectedOutput) {
                  console.log(
                    `   ↳ expected: ${((e as any).expectedOutput)}`
                  );
                }
                break;
              case "agent_progress":
                console.log(
                  `☑️  Agent ${(e as any).agentIndex}: ${(e as any).sourcesFound} sources, ${(e as any).facts} facts`
                );
                break;
              case "tool_call":
                console.log(
                  `🔧 Agent ${(e as any).agentIndex}: ${(e as any).tool} ${(e as any).summary ?? ""}`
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
      ).pipe(Effect.forkDaemon);

      // Tap updates for friendly progress and stop when terminal status is seen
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
        // Orchestrator streamed the content already; avoid duplicate output
        return finalSession.synthesizedResult.answer;
      } else if (finalSession && finalSession.status === "failed") {
        const errorMsg = finalSession.errorMessage || "Unknown error";
        yield* Console.log(`Research failed: ${errorMsg}`);
        return `Research failed: ${errorMsg}`;
      } else {
        return "Research completed without a final report.";
      }
    }

    // Direct response branch
    if (action.action === "simple_response") {
      const baml = yield* BamlClientService;
      const final = yield* baml.streamSimpleResponseToStdout(
        query,
        conversationContext,
        new Date().toISOString()
      );
      return final;
    }

    // Fallback: print reasoning
    yield* Console.log(action.reasoning);
    return action.reasoning;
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

    // First decide if we need research; handle simple streaming or clarifications directly
    const decision = yield* baml.determineResearchNeed(
      userInput,
      conversationContext,
      new Date().toISOString()
    );

    // Convert decision to a ResearchAction-like shape for downstream handling
    const action = {
      action: decision.needs_research
        ? (decision.requires_clarification ? "ask_clarifications" : "launch_research")
        : "simple_response",
      clarification_questions: decision.suggested_clarifications,
      research_command: decision.research_command ?? null,
      simple_response: decision.reasoning,
      reasoning: decision.reasoning,
      user_intent: "",
    } as const;

    const response = yield* handleResearchAction(action as any, userInput, conversationContext);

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
