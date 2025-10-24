import { Effect, ParseResult, type Schema } from "effect";
import { ToolRoutingError, ToolValidationError } from "../domain/errors.js";
import {
  CompleteTaskInput,
  GcalSearchInput,
  GmailSearchInput,
  GoogleDriveSearchInput,
  LaunchExtendedSearchTaskInput,
  RunBlockingSubagentInput,
  SlackSearchInput,
  WebFetchInput,
  WebSearchInput,
} from "../domain/models/tool-inputs.js";
import { TOOL_REGISTRY, type ToolMetadata } from "../domain/models/tools.js";
import { parseSchema } from "../domain/schema-utils.js";
import { WebFetchService } from "./WebFetchService.js";
import {
  type WebSearch,
  WebSearchService,
  WebSearchServiceLive,
} from "./WebSearchService.js";

/**
 * ToolRouterService - Routes tool calls to appropriate service implementations
 *
 * Provides centralized tool dispatch with:
 * - Input validation using domain schemas
 * - Typed error handling
 * - Service dependency management
 * - Tool metadata for agent introspection
 *
 * @example
 * ```ts
 * Effect.gen(function* () {
 *   const toolRouter = yield* ToolRouterService;
 *
 *   // Get available tools
 *   const tools = yield* toolRouter.getAvailableTools();
 *   yield* Effect.logInfo("Available tools", { tools });
 *
 *   // Route a tool call
 *   const results = yield* toolRouter.routeToolCall(
 *     "web_search",
 *     { query: "Effect-TS tutorial" }
 *   );
 * });
 * ```
 */
export class ToolRouterService extends Effect.Service<ToolRouterService>()(
  "app/ToolRouterService",
  {
    /**
     * Declare ALL service dependencies
     *
     * CRITICAL: Effect best practice mandates that ALL services yielded in the
     * effect block MUST be explicitly declared in the dependencies array.
     *
     * The dependencies array is the single source of truth for what this service
     * requires, enabling proper layer composition and type-safe dependency injection.
     */
    dependencies: [WebFetchService.Default, WebSearchServiceLive],
    effect: Effect.gen(function* () {
      // Acquire dependencies during layer construction
      const webSearch = yield* WebSearchService; // ✅ Now declared in dependencies
      const webFetch = yield* WebFetchService; // ✅ Declared in dependencies

      return {
        /**
         * Get list of available tool names
         *
         * @returns Array of tool names that can be called
         */
        getAvailableTools: Effect.succeed(
          TOOL_REGISTRY.map((tool) => tool.name)
        ),

        /**
         * Get detailed metadata for all tools
         *
         * @returns Array of tool metadata objects
         */
        getToolMetadata: Effect.succeed(TOOL_REGISTRY),

        /**
         * Get metadata for a specific tool
         *
         * @param toolName - Name of the tool
         * @returns Tool metadata or error if not found
         */
        getToolInfo: (
          toolName: string
        ): Effect.Effect<ToolMetadata, ToolRoutingError> => {
          const tool = TOOL_REGISTRY.find((t) => t.name === toolName);
          if (!tool) {
            return Effect.fail(
              new ToolRoutingError({
                toolName,
                reason: "not_found",
                details: `Tool '${toolName}' is not registered`,
              })
            );
          }
          return Effect.succeed(tool);
        },

        /**
         * Route a tool call to its implementation
         *
         * Validates input against the tool's schema and dispatches to
         * the appropriate service. Handles all error cases with typed errors.
         *
         * @param toolName - Name of the tool to call
         * @param input - Tool input (will be validated)
         * @returns Tool execution result
         *
         * @example
         * ```ts
         * const result = yield* toolRouter.routeToolCall(
         *   "web_search",
         *   { query: "Effect patterns" }
         * );
         * ```
         */
        routeToolCall: (
          toolName: string,
          input: unknown
        ): Effect.Effect<unknown, ToolRoutingError | ToolValidationError> =>
          Effect.gen(function* () {
            yield* Effect.logDebug(`Routing tool call: ${toolName}`);

            // Route to appropriate handler
            switch (toolName) {
              case "web_search":
                return yield* handleWebSearch(webSearch, input);

              case "web_fetch":
                return yield* handleWebFetch(webFetch, input);

              case "run_blocking_subagent":
                return yield* handleSubagent(input);

              case "complete_task":
                return yield* handleCompleteTask(input);

              case "launch_extended_search_task":
                return yield* handleExtendedSearch(input);

              case "google_drive_search":
                return yield* handleGoogleDrive(input);

              case "gmail_search":
                return yield* handleGmail(input);

              case "gcal_search":
                return yield* handleGcal(input);

              case "slack_search":
                return yield* handleSlack(input);

              default:
                return yield* Effect.fail(
                  new ToolRoutingError({
                    toolName,
                    reason: "not_found",
                    details: `Unknown tool: '${toolName}'`,
                  })
                );
            }
          }).pipe(
            Effect.withSpan("ToolRouterService.routeToolCall", {
              attributes: { toolName },
            })
          ),
      };
    }),
  }
) {}

// ============================================================================
// VALIDATION HELPER
// ============================================================================

/**
 * Reusable combinator for input validation with consistent error mapping
 *
 * This helper encapsulates the pattern of parsing a schema and mapping
 * parse errors to ToolValidationError, eliminating code duplication across
 * all tool handlers.
 *
 * @param schema - The schema to validate against
 * @param toolName - Name of the tool for error reporting
 * @returns A function that validates input and returns the validated result
 *
 * @example
 * ```ts
 * const validatedInput = yield* withInputValidation(
 *   WebSearchInput,
 *   "web_search"
 * )(input);
 * ```
 */
function withInputValidation<A, I = any, R = never>(
  schema: Schema.Schema<A, I, R>,
  toolName: string
) {
  return (input: unknown): Effect.Effect<A, ToolValidationError, R> => {
    return parseSchema(schema)(input).pipe(
      Effect.mapError(
        (parseError) =>
          new ToolValidationError({
            toolName,
            input,
            issues: [ParseResult.TreeFormatter.formatErrorSync(parseError)],
          })
      )
    );
  };
}

// ============================================================================
// TOOL HANDLERS
// ============================================================================

/**
 * Handle web_search tool calls
 */
function handleWebSearch(
  webSearch: WebSearch,
  input: unknown
): Effect.Effect<unknown, ToolRoutingError | ToolValidationError> {
  return Effect.gen(function* () {
    // Validate input using helper
    const validatedInput = yield* withInputValidation(
      WebSearchInput,
      "web_search"
    )(input);

    // Execute search
    const results = yield* webSearch.search(validatedInput);

    return {
      results: results.map((r) => ({
        title: r.title,
        url: r.url,
        snippet: r.snippet,
        publishedDate: r.publishedDate?.toISOString(),
      })),
      query: validatedInput.query,
      totalResults: results.length,
    };
  });
}

/**
 * Handle web_fetch tool calls
 */
function handleWebFetch(
  webFetch: WebFetchService,
  input: unknown
): Effect.Effect<unknown, ToolRoutingError | ToolValidationError> {
  return Effect.gen(function* () {
    // Validate input using helper
    const validatedInput = yield* withInputValidation(
      WebFetchInput,
      "web_fetch"
    )(input);

    // Execute fetch
    const result = yield* webFetch.fetch(validatedInput);

    return {
      content: result.content,
      title: result.title,
      url: result.url,
      wordCount: result.wordCount,
      contentType: result.contentType,
      extractionQuality: result.extractionQuality,
    };
  });
}

/**
 * Handle run_blocking_subagent tool calls
 * This is a coordination tool that will be implemented in the orchestrator
 */
function handleSubagent(
  input: unknown
): Effect.Effect<unknown, ToolValidationError> {
  return Effect.gen(function* () {
    // Validate input only using helper - actual execution happens in orchestrator
    yield* withInputValidation(
      RunBlockingSubagentInput,
      "run_blocking_subagent"
    )(input);

    // Return placeholder - orchestrator will handle actual execution
    return {
      message: "Subagent task queued for execution",
    };
  });
}

/**
 * Handle complete_task tool calls
 */
function handleCompleteTask(
  input: unknown
): Effect.Effect<unknown, ToolValidationError> {
  return Effect.gen(function* () {
    const validatedInput = yield* withInputValidation(
      CompleteTaskInput,
      "complete_task"
    )(input);

    return {
      status: "completed",
      result: validatedInput.result,
    };
  });
}

/**
 * Handle launch_extended_search_task tool calls
 */
function handleExtendedSearch(
  input: unknown
): Effect.Effect<unknown, ToolValidationError> {
  return Effect.gen(function* () {
    yield* withInputValidation(
      LaunchExtendedSearchTaskInput,
      "launch_extended_search_task"
    )(input);

    return {
      message: "Extended search task launched",
    };
  });
}

/**
 * Handle google_drive_search tool calls (mock for now)
 */
function handleGoogleDrive(
  input: unknown
): Effect.Effect<unknown, ToolRoutingError | ToolValidationError> {
  return Effect.gen(function* () {
    yield* withInputValidation(
      GoogleDriveSearchInput,
      "google_drive_search"
    )(input);

    // Mock implementation - real integration would go here
    return yield* Effect.fail(
      new ToolRoutingError({
        toolName: "google_drive_search",
        reason: "execution_failed",
        details: "Google Drive integration not configured",
      })
    );
  });
}

/**
 * Handle gmail_search tool calls (mock for now)
 */
function handleGmail(
  input: unknown
): Effect.Effect<unknown, ToolRoutingError | ToolValidationError> {
  return Effect.gen(function* () {
    yield* withInputValidation(GmailSearchInput, "gmail_search")(input);

    return yield* Effect.fail(
      new ToolRoutingError({
        toolName: "gmail_search",
        reason: "execution_failed",
        details: "Gmail integration not configured",
      })
    );
  });
}

/**
 * Handle gcal_search tool calls (mock for now)
 */
function handleGcal(
  input: unknown
): Effect.Effect<unknown, ToolRoutingError | ToolValidationError> {
  return Effect.gen(function* () {
    yield* withInputValidation(GcalSearchInput, "gcal_search")(input);

    return yield* Effect.fail(
      new ToolRoutingError({
        toolName: "gcal_search",
        reason: "execution_failed",
        details: "Google Calendar integration not configured",
      })
    );
  });
}

/**
 * Handle slack_search tool calls (mock for now)
 */
function handleSlack(
  input: unknown
): Effect.Effect<unknown, ToolRoutingError | ToolValidationError> {
  return Effect.gen(function* () {
    yield* withInputValidation(SlackSearchInput, "slack_search")(input);

    return yield* Effect.fail(
      new ToolRoutingError({
        toolName: "slack_search",
        reason: "execution_failed",
        details: "Slack integration not configured",
      })
    );
  });
}
