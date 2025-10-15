import { Schema } from "effect";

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
