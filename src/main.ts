#!/usr/bin/env node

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
 *
 * @module
 */

import { NodeContext, NodeRuntime } from "@effect/platform-node";
import { Effect, Layer } from "effect";
import { executeCommand } from "./cli/router.js";
import { MainLayer } from "./layers/AppLayer.js";

/**
 * Main application effect
 *
 * Parses command-line arguments and executes the appropriate command.
 * All commands run with the complete application layer provided.
 */
const main = executeCommand(process.argv.slice(2)).pipe(
  // Provide complete application layer (single provide call)
  Effect.provide(Layer.mergeAll(MainLayer, NodeContext.layer))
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
