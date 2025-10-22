/**
 * Effect-based Research System Example
 *
 * Demonstrates proper Effect architecture with:
 * - Single Effect.runPromise at the application edge
 * - MainLayer provided once
 * - Effect.gen for business logic
 * - Typed error handling
 * - Structured concurrency
 *
 * This is the CORRECT way to structure Effect applications.
 * Effect.runPromise should ONLY appear at the entry point.
 */

import { Cause, Console, Effect, Exit } from "effect";
import { MainLayer } from "../layers/AppLayer.js";
// (no extra layers required here)
import { MultiAgentOrchestratorService } from "../services/MultiAgentOrchestratorService.js";

// ============================================================================
// BUSINESS LOGIC (Pure Effect)
// ============================================================================

/**
 * Research a query and log results
 *
 * This is pure Effect code - no Effect.runPromise here!
 * All effects are composed declaratively and returned.
 */
const researchQuery = (query: string, context = "") =>
  Effect.gen(function* () {
    yield* Effect.logInfo(`Starting research for: "${query}"`);

    // Acquire the orchestrator service
    const orchestrator = yield* MultiAgentOrchestratorService;

    // Execute research with error handling
    const session = yield* orchestrator.processQuery(query, context, {
      maxParallelSubagents: 5,
    });

    // Log results
    yield* Effect.logInfo(
      `Research completed! Session: ${session.sessionId as string}`
    );
    yield* Effect.logInfo(`Status: ${session.status}`);

    if (session.synthesizedResult) {
      yield* Effect.logInfo(
        `Answer: ${session.synthesizedResult.answer.slice(0, 200)}...`
      );
      yield* Effect.logInfo(
        `Key findings: ${session.synthesizedResult.key_findings.length}`
      );
      yield* Effect.logInfo(
        `Sources: ${session.synthesizedResult.sources_used.length}`
      );
      yield* Effect.logInfo(
        `Confidence: ${session.synthesizedResult.confidence_level.toFixed(2)}`
      );
    }

    return session;
  });

/**
 * Example 1: Simple research query
 */
const example1_SimpleQuery = Effect.gen(function* () {
  yield* Console.log("\n=== Example 1: Simple Research Query ===");

  const session = yield* researchQuery(
    "What are the main features of Effect-TS?",
    "Developer learning functional programming in TypeScript"
  );

  yield* Console.log(`\nResult: ${session.status}`);
  return session;
});

/**
 * Example 2: Complex breadth-first query
 * Uncomment in mainProgram below to run
 *
 * Exported for potential reuse in other scripts
 */
export function example2_ComplexQuery() {
  return Effect.gen(function* () {
    yield* Console.log("\n=== Example 2: Complex Breadth-First Research ===");

    const session = yield* researchQuery(
      "Compare the pros and cons of microservices vs monolithic architecture in 2025",
      "Software architecture decision for enterprise application"
    );

    yield* Console.log(`\nResult: ${session.status}`);
    if (session.synthesizedResult) {
      yield* Console.log(
        `\nFull Answer:\n${session.synthesizedResult.answer}\n`
      );
    }

    return session;
  });
}

/**
 * Example 3: Multiple parallel queries
 * Uncomment in mainProgram below to run
 *
 * Exported for potential reuse in other scripts
 */
export function example3_ParallelQueries() {
  return Effect.gen(function* () {
    yield* Console.log("\n=== Example 3: Parallel Research Queries ===");

    const queries = [
      "What is quantum computing?",
      "What is machine learning?",
      "What is blockchain technology?",
    ];

    // Execute all queries in parallel with structured concurrency
    const sessions = yield* Effect.forEach(
      queries,
      (query) => researchQuery(query, "Educational overview"),
      { concurrency: 3 } // Max 3 concurrent research sessions
    );

    yield* Console.log(
      `\nCompleted ${sessions.length} parallel research sessions`
    );

    return sessions;
  });
}

/**
 * Example 4: Error handling demonstration
 */
const example4_ErrorHandling = Effect.gen(function* () {
  yield* Console.log("\n=== Example 4: Error Handling ===");

  // This should fail with OrchestrationError
  const exit = yield* Effect.exit(researchQuery("", "Empty query test"));

  if (Exit.isFailure(exit)) {
    yield* Console.log("Error occurred (as expected for empty query):");

    const failure = Cause.failureOption(exit.cause);
    if (failure._tag === "Some") {
      yield* Console.log(`Error type: ${failure.value._tag}`);
      yield* Console.log(`Error details: ${JSON.stringify(failure.value)}`);
    }
  } else {
    yield* Console.log("Unexpected success!");
  }
});

// ============================================================================
// MAIN PROGRAM COMPOSITION
// ============================================================================

/**
 * Main program - compose all examples
 *
 * This is still pure Effect code. We haven't run anything yet!
 */
const mainProgram = Effect.gen(function* () {
  yield* Console.log(
    "╔══════════════════════════════════════════════════════════════╗"
  );
  yield* Console.log(
    "║  Effect-Based Multi-Agent Research System Examples          ║"
  );
  yield* Console.log(
    "╚══════════════════════════════════════════════════════════════╝"
  );

  // Run example 1 (simple query)
  yield* example1_SimpleQuery;

  // Run example 2 (complex query) - uncomment to run (slower)
  // yield* example2_ComplexQuery();

  // Run example 3 (parallel queries) - uncomment to run (slower)
  // yield* example3_ParallelQueries();

  // Run example 4 (error handling)
  yield* example4_ErrorHandling;

  yield* Console.log("\n✓ All examples completed successfully!");
}).pipe(
  // Add global error handler
  Effect.catchAll((error) =>
    Console.log(`\n✗ Program failed with error: ${JSON.stringify(error)}`)
  )
);

// ============================================================================
// APPLICATION ENTRY POINT
// ============================================================================

/**
 * Entry point - THIS IS THE ONLY PLACE WE USE Effect.runPromise
 *
 * Pattern:
 * 1. Define all logic as pure Effects (above)
 * 2. Provide MainLayer ONCE here
 * 3. Run with Effect.runPromise at the very edge
 */
const runnable = mainProgram.pipe(
  // Provide ALL dependencies in one place
  Effect.provide(MainLayer),
  // Add global timeout
  Effect.timeout("5 minutes"),
  // Handle timeout
  Effect.catchTag("TimeoutException", () =>
    Console.log(
      "✗ Program timed out after 5 minutes. Try reducing query complexity."
    )
  )
);

// THE ONLY Effect.runPromise IN THE ENTIRE APPLICATION
Effect.runPromise(runnable).then(
  () => {
    console.log("\n✓ Program completed successfully");
    process.exit(0);
  },
  (error) => {
    console.error("\n✗ Program failed:", error);
    process.exit(1);
  }
);
