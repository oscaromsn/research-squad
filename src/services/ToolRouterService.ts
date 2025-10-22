import { Effect, ParseResult } from "effect";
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
import { parseSchema } from "../domain/schema-utils.js";
import { WebFetchService } from "./WebFetchService.js";
import {
  type IWebSearchService,
  WebSearchService,
  WebSearchServiceLive,
} from "./WebSearchService.js";

/**
 * Tool metadata for agent introspection
 */
export interface ToolMetadata {
  readonly name: string;
  readonly description: string;
  readonly requiresAuth: boolean;
  readonly category: "web" | "internal" | "coordination";
}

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

      // Define tool metadata registry
      const toolMetadata: ReadonlyArray<ToolMetadata> = [
        {
          name: "web_search",
          description:
            "Search the web using configured search provider (Brave, Exa, Tavily, or Perplexity)",
          requiresAuth: false,
          category: "web",
        },
        {
          name: "web_fetch",
          description: "Fetch complete webpage content from a URL",
          requiresAuth: false,
          category: "web",
        },
        {
          name: "run_blocking_subagent",
          description: "Spawn a subagent to handle a research subtask",
          requiresAuth: false,
          category: "coordination",
        },
        {
          name: "complete_task",
          description: "Mark current research task as complete with results",
          requiresAuth: false,
          category: "coordination",
        },
        {
          name: "launch_extended_search_task",
          description: "Launch a long-running research task",
          requiresAuth: false,
          category: "coordination",
        },
        {
          name: "google_drive_search",
          description: "Search internal Google Drive documents",
          requiresAuth: true,
          category: "internal",
        },
        {
          name: "gmail_search",
          description: "Search Gmail for relevant emails",
          requiresAuth: true,
          category: "internal",
        },
        {
          name: "gcal_search",
          description: "Search Google Calendar for events",
          requiresAuth: true,
          category: "internal",
        },
        {
          name: "slack_search",
          description: "Search Slack conversations and channels",
          requiresAuth: true,
          category: "internal",
        },
      ];

      return {
        /**
         * Get list of available tool names
         *
         * @returns Array of tool names that can be called
         */
        getAvailableTools: Effect.succeed(
          toolMetadata.map((tool) => tool.name)
        ),

        /**
         * Get detailed metadata for all tools
         *
         * @returns Array of tool metadata objects
         */
        getToolMetadata: Effect.succeed(toolMetadata),

        /**
         * Get metadata for a specific tool
         *
         * @param toolName - Name of the tool
         * @returns Tool metadata or error if not found
         */
        getToolInfo: (
          toolName: string
        ): Effect.Effect<ToolMetadata, ToolRoutingError> => {
          const tool = toolMetadata.find((t) => t.name === toolName);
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
// TOOL HANDLERS
// ============================================================================

/**
 * Handle web_search tool calls
 */
function handleWebSearch(
  webSearch: IWebSearchService,
  input: unknown
): Effect.Effect<unknown, ToolRoutingError | ToolValidationError> {
  return Effect.gen(function* () {
    // Validate input
    const validatedInput = yield* parseSchema(WebSearchInput)(input).pipe(
      Effect.mapError(
        (parseError) =>
          new ToolValidationError({
            toolName: "web_search",
            input,
            issues: [ParseResult.TreeFormatter.formatErrorSync(parseError)],
          })
      )
    );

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
    // Validate input
    const validatedInput = yield* parseSchema(WebFetchInput)(input).pipe(
      Effect.mapError(
        (parseError) =>
          new ToolValidationError({
            toolName: "web_fetch",
            input,
            issues: [ParseResult.TreeFormatter.formatErrorSync(parseError)],
          })
      )
    );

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
    // Validate input only - actual execution happens in orchestrator
    yield* parseSchema(RunBlockingSubagentInput)(input).pipe(
      Effect.mapError(
        (parseError) =>
          new ToolValidationError({
            toolName: "run_blocking_subagent",
            input,
            issues: [ParseResult.TreeFormatter.formatErrorSync(parseError)],
          })
      )
    );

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
    const validatedInput = yield* parseSchema(CompleteTaskInput)(input).pipe(
      Effect.mapError(
        (parseError) =>
          new ToolValidationError({
            toolName: "complete_task",
            input,
            issues: [ParseResult.TreeFormatter.formatErrorSync(parseError)],
          })
      )
    );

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
    yield* parseSchema(LaunchExtendedSearchTaskInput)(input).pipe(
      Effect.mapError(
        (parseError) =>
          new ToolValidationError({
            toolName: "launch_extended_search_task",
            input,
            issues: [ParseResult.TreeFormatter.formatErrorSync(parseError)],
          })
      )
    );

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
    yield* parseSchema(GoogleDriveSearchInput)(input).pipe(
      Effect.mapError(
        (parseError) =>
          new ToolValidationError({
            toolName: "google_drive_search",
            input,
            issues: [ParseResult.TreeFormatter.formatErrorSync(parseError)],
          })
      )
    );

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
    yield* parseSchema(GmailSearchInput)(input).pipe(
      Effect.mapError(
        (parseError) =>
          new ToolValidationError({
            toolName: "gmail_search",
            input,
            issues: [ParseResult.TreeFormatter.formatErrorSync(parseError)],
          })
      )
    );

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
    yield* parseSchema(GcalSearchInput)(input).pipe(
      Effect.mapError(
        (parseError) =>
          new ToolValidationError({
            toolName: "gcal_search",
            input,
            issues: [ParseResult.TreeFormatter.formatErrorSync(parseError)],
          })
      )
    );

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
    yield* parseSchema(SlackSearchInput)(input).pipe(
      Effect.mapError(
        (parseError) =>
          new ToolValidationError({
            toolName: "slack_search",
            input,
            issues: [ParseResult.TreeFormatter.formatErrorSync(parseError)],
          })
      )
    );

    return yield* Effect.fail(
      new ToolRoutingError({
        toolName: "slack_search",
        reason: "execution_failed",
        details: "Slack integration not configured",
      })
    );
  });
}
