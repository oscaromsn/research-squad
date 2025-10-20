import { Effect, Schema } from "effect";
import { ToolValidationError } from "../errors.js";

// ============================================================================
// URL VALIDATION
// ============================================================================

/**
 * URL validation schema with proper format checking
 * Must be a valid HTTP/HTTPS URL
 */
export const UrlSchema = Schema.String.pipe(
  Schema.pattern(/^https?:\/\/.+/),
  Schema.annotations({
    identifier: "Url",
    title: "URL",
    description: "Valid HTTP or HTTPS URL",
    jsonSchema: {
      format: "uri",
    },
  })
);

// ============================================================================
// TOOL INPUT SCHEMAS
// ============================================================================

/**
 * run_blocking_subagent tool input schema
 * Based on Python validation: prompt min 100 chars, name 1-100 chars
 */
export class RunBlockingSubagentInput extends Schema.Class<RunBlockingSubagentInput>(
  "RunBlockingSubagentInput"
)({
  prompt: Schema.String.pipe(
    Schema.minLength(100, {
      message: () => "Prompt must be at least 100 characters long",
    }),
    Schema.maxLength(10000, {
      message: () => "Prompt must not exceed 10,000 characters",
    }),
    Schema.annotations({
      description: "Detailed task description and context for the subagent",
    })
  ),
  name: Schema.String.pipe(
    Schema.minLength(1, {
      message: () => "Name cannot be empty",
    }),
    Schema.maxLength(100, {
      message: () => "Name must not exceed 100 characters",
    }),
    Schema.pattern(/^[\p{L}\p{N}\s\p{P}_-]+$/u, {
      message: () => "Name contains invalid characters",
    }),
    Schema.annotations({
      description: "Descriptive name for the subagent task",
    })
  ),
}) {}

/**
 * web_search tool input schema
 * Based on Python validation: query 1-200 chars
 */
export class WebSearchInput extends Schema.Class<WebSearchInput>(
  "WebSearchInput"
)({
  query: Schema.Trim.pipe(
    Schema.minLength(1, {
      message: () => "Query cannot be empty",
    }),
    Schema.maxLength(200, {
      message: () => "Query must not exceed 200 characters",
    }),
    Schema.annotations({
      description: "Search query string",
    })
  ),
}) {}

/**
 * web_fetch tool input schema
 * Based on Python validation: URL format validation, optional context
 */
export class WebFetchInput extends Schema.Class<WebFetchInput>("WebFetchInput")(
  {
    url: UrlSchema.pipe(
      Schema.annotations({
        description: "URL to fetch content from",
      })
    ),
    context: Schema.optional(
      Schema.String.pipe(
        Schema.annotations({
          description: "Additional context for content extraction",
        })
      )
    ),
  }
) {}

/**
 * google_drive_search tool input schema
 * Based on Python validation: both semantic_query and api_query required
 */
export class GoogleDriveSearchInput extends Schema.Class<GoogleDriveSearchInput>(
  "GoogleDriveSearchInput"
)({
  semantic_query: Schema.String.pipe(
    Schema.minLength(1, {
      message: () => "Semantic query cannot be empty",
    }),
    Schema.maxLength(500, {
      message: () => "Semantic query must not exceed 500 characters",
    }),
    Schema.annotations({
      description: "Natural language search query",
    })
  ),
  api_query: Schema.String.pipe(
    Schema.minLength(1, {
      message: () => "API query cannot be empty",
    }),
    Schema.maxLength(500, {
      message: () => "API query must not exceed 500 characters",
    }),
    Schema.annotations({
      description: "Google Drive API query string",
    })
  ),
  context: Schema.optional(
    Schema.String.pipe(
      Schema.annotations({
        description: "Additional search context",
      })
    )
  ),
}) {}

/**
 * gmail_search tool input schema
 */
export class GmailSearchInput extends Schema.Class<GmailSearchInput>(
  "GmailSearchInput"
)({
  query: Schema.String.pipe(
    Schema.minLength(1, {
      message: () => "Query cannot be empty",
    }),
    Schema.maxLength(200, {
      message: () => "Query must not exceed 200 characters",
    }),
    Schema.annotations({
      description: "Gmail search query",
    })
  ),
  context: Schema.optional(
    Schema.String.pipe(
      Schema.annotations({
        description: "Additional search context",
      })
    )
  ),
}) {}

/**
 * gcal_search tool input schema
 */
export class GcalSearchInput extends Schema.Class<GcalSearchInput>(
  "GcalSearchInput"
)({
  query: Schema.String.pipe(
    Schema.minLength(1, {
      message: () => "Query cannot be empty",
    }),
    Schema.maxLength(200, {
      message: () => "Query must not exceed 200 characters",
    }),
    Schema.annotations({
      description: "Google Calendar search query",
    })
  ),
  context: Schema.optional(
    Schema.String.pipe(
      Schema.annotations({
        description: "Additional search context",
      })
    )
  ),
}) {}

/**
 * slack_search tool input schema
 */
export class SlackSearchInput extends Schema.Class<SlackSearchInput>(
  "SlackSearchInput"
)({
  query: Schema.String.pipe(
    Schema.minLength(1, {
      message: () => "Query cannot be empty",
    }),
    Schema.maxLength(200, {
      message: () => "Query must not exceed 200 characters",
    }),
    Schema.annotations({
      description: "Slack search query",
    })
  ),
  context: Schema.optional(
    Schema.String.pipe(
      Schema.annotations({
        description: "Additional search context",
      })
    )
  ),
}) {}

/**
 * complete_task tool input schema
 * Based on Python validation: result min 100 chars
 */
export class CompleteTaskInput extends Schema.Class<CompleteTaskInput>(
  "CompleteTaskInput"
)({
  result: Schema.String.pipe(
    Schema.minLength(100, {
      message: () => "Result must be at least 100 characters long",
    }),
    Schema.maxLength(50000, {
      message: () => "Result must not exceed 50,000 characters",
    }),
    Schema.annotations({
      description: "Final research result and findings",
    })
  ),
}) {}

/**
 * launch_extended_search_task tool input schema
 */
export class LaunchExtendedSearchTaskInput extends Schema.Class<LaunchExtendedSearchTaskInput>(
  "LaunchExtendedSearchTaskInput"
)({
  query: Schema.String.pipe(
    Schema.minLength(10, {
      message: () => "Query must be at least 10 characters long",
    }),
    Schema.maxLength(1000, {
      message: () => "Query must not exceed 1,000 characters",
    }),
    Schema.annotations({
      description: "Extended search task query",
    })
  ),
  context: Schema.optional(
    Schema.String.pipe(
      Schema.annotations({
        description: "Additional task context",
      })
    )
  ),
}) {}

// ============================================================================
// TOOL INPUT REGISTRY
// ============================================================================

/**
 * Registry mapping tool names to their input schemas
 * Provides compile-time type safety for tool validation
 */
export const ToolInputSchemas = {
  run_blocking_subagent: RunBlockingSubagentInput,
  web_search: WebSearchInput,
  web_fetch: WebFetchInput,
  google_drive_search: GoogleDriveSearchInput,
  gmail_search: GmailSearchInput,
  gcal_search: GcalSearchInput,
  slack_search: SlackSearchInput,
  complete_task: CompleteTaskInput,
  launch_extended_search_task: LaunchExtendedSearchTaskInput,
} as const;

// ============================================================================
// TYPE EXPORTS
// ============================================================================

/**
 * Tool name literal type derived from registry keys
 */
export type ToolName = keyof typeof ToolInputSchemas;

/**
 * Union type of all possible tool inputs
 */
export type ToolInputType =
  | RunBlockingSubagentInput
  | WebSearchInput
  | WebFetchInput
  | GoogleDriveSearchInput
  | GmailSearchInput
  | GcalSearchInput
  | SlackSearchInput
  | CompleteTaskInput
  | LaunchExtendedSearchTaskInput;

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Validate tool input based on tool name
 *
 * Parses JSON string input and validates against the appropriate schema for the tool.
 * Returns an Effect that either succeeds with the validated input or fails with a ToolValidationError.
 *
 * @param toolName - The name of the tool
 * @param input - The JSON-stringified tool input
 * @returns Effect that resolves to decoded and validated tool input
 */
export const validateToolInput = (
  toolName: ToolName,
  input: string
): Effect.Effect<ToolInputType, ToolValidationError> =>
  Effect.gen(function* () {
    // Parse JSON with proper error handling
    const parsed = yield* Effect.try({
      try: () => JSON.parse(input),
      catch: (error) =>
        new ToolValidationError({
          toolName,
          input,
          issues: [
            `Invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
          ],
        }),
    });

    // Helper to map parse errors to validation errors
    const mapToValidationError = (parseError: unknown) =>
      new ToolValidationError({
        toolName,
        input: parsed,
        issues:
          parseError &&
          typeof parseError === "object" &&
          "message" in parseError &&
          typeof parseError.message === "string"
            ? [parseError.message]
            : ["Schema validation failed"],
      });

    // Decode using the appropriate schema with proper type narrowing
    // We handle each case explicitly to maintain type safety
    switch (toolName) {
      case "run_blocking_subagent":
        return yield* Schema.decodeUnknown(RunBlockingSubagentInput)(
          parsed
        ).pipe(Effect.mapError(mapToValidationError));
      case "web_search":
        return yield* Schema.decodeUnknown(WebSearchInput)(parsed).pipe(
          Effect.mapError(mapToValidationError)
        );
      case "web_fetch":
        return yield* Schema.decodeUnknown(WebFetchInput)(parsed).pipe(
          Effect.mapError(mapToValidationError)
        );
      case "google_drive_search":
        return yield* Schema.decodeUnknown(GoogleDriveSearchInput)(parsed).pipe(
          Effect.mapError(mapToValidationError)
        );
      case "gmail_search":
        return yield* Schema.decodeUnknown(GmailSearchInput)(parsed).pipe(
          Effect.mapError(mapToValidationError)
        );
      case "gcal_search":
        return yield* Schema.decodeUnknown(GcalSearchInput)(parsed).pipe(
          Effect.mapError(mapToValidationError)
        );
      case "slack_search":
        return yield* Schema.decodeUnknown(SlackSearchInput)(parsed).pipe(
          Effect.mapError(mapToValidationError)
        );
      case "launch_extended_search_task":
        return yield* Schema.decodeUnknown(LaunchExtendedSearchTaskInput)(
          parsed
        ).pipe(Effect.mapError(mapToValidationError));
      case "complete_task":
        return yield* Schema.decodeUnknown(CompleteTaskInput)(parsed).pipe(
          Effect.mapError(mapToValidationError)
        );
      default:
        // Exhaustiveness check - this should never be reached
        return yield* Effect.die(
          new Error(`Unknown tool name: ${toolName satisfies never}`)
        );
    }
  });

/**
 * Create a standardized subagent prompt
 *
 * Generates a formatted prompt string for subagent tasks following the OODA loop methodology.
 * Includes task description, context, available tools, budget constraints, and suggested sources.
 *
 * @param task - Main task description
 * @param context - Context and background information
 * @param tools - Array of available tool names
 * @param budget - Maximum number of tool calls allowed
 * @param sources - Optional array of suggested source URLs
 * @returns Formatted subagent prompt string
 */
export const createSubagentPrompt = (
  task: string,
  context: string,
  tools: readonly ToolName[],
  budget: number,
  sources?: readonly string[]
): string => {
  return `You are a research subagent working as part of a team. Your specific task is:

${task}

Context: ${context}

Available tools: ${tools.join(", ")}
Research budget: Maximum ${budget} tool calls
${sources ? `Suggested sources: ${sources.join(", ")}` : ""}

Follow the OODA loop methodology:
1. Observe: What information is available and what's needed?
2. Orient: What's the best approach given available tools and context?
3. Decide: What specific tool should be used next?
4. Act: Execute the tool call and analyze results

Use parallel tool calls when possible for efficiency. Focus on high-quality, primary sources. Complete your task thoroughly but efficiently within the budget constraints.`;
};
