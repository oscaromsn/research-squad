#!/usr/bin/env node

// Early env setup (must be imported before any other module).
import "./bootstrap/env.js";

/**
 * Research Squad Main Entry Point
 *
 * This is the ONLY place where we provide layers and run effects.
 * Following Effect best practices, we compose all layers into MainLayer
 * and provide it ONCE at the application's edge.
 *
 * **Critical Pattern:**
 * - Single `Effect.provide(MainLayer)` call
 * - All services are memoized and scoped correctly
 * - CLI commands receive fully configured environment
 * - Unified @effect/cli interface for all commands
 *
 * @module
 */

import { Command } from "@effect/cli";
import { NodeContext, NodeRuntime } from "@effect/platform-node";
import { Effect, Layer, Logger, LogLevel } from "effect";
import { cli } from "./cli/commands.js";
import { MainLayer } from "./layers/AppLayer.js";

/**
 * Main application effect
 *
 * Executes the unified @effect/cli interface with all application services.
 * All commands run with the complete application layer provided.
 */
const run = Command.run(cli, {
  name: "research-squad",
  version: "1.0.0",
});

// Pass the full argv to @effect/cli (it handles slicing internally).
// Using slice(2) can break subcommand parsing in some runtimes (e.g., Bun).
const main = run(process.argv).pipe(
  // Provide complete application layer (single provide call)
  Effect.provide(
    Layer.mergeAll(
      MainLayer,
      NodeContext.layer,
      Logger.minimumLogLevel(LogLevel.Error)
    )
  )
);

/**
 * Run the main effect
 *
 * NodeRuntime.runMain handles:
 * - Process exit codes (0 for success, 1 for failure)
 * - Unhandled errors (logged and escalated)
 * - Resource cleanup on termination
 */
NodeRuntime.runMain(main);
