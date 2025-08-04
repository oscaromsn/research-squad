import { z } from "zod";

// ============================================================================
// ENHANCED TOOL INPUT SCHEMAS
// ============================================================================

/**
 * URL validation schema with proper format checking
 */
const UrlSchema = z
  .string()
  .url("Must be a valid URL")
  .refine((url) => url.startsWith("http://") || url.startsWith("https://"), {
    message: "URL must start with http:// or https://",
  });

/**
 * run_blocking_subagent tool input schema
 * Based on Python validation: prompt min 100 chars, name 1-100 chars
 */
export const RunBlockingSubagentInputSchema = z.object({
  prompt: z
    .string()
    .min(100, "Prompt must be at least 100 characters long")
    .max(10000, "Prompt must not exceed 10,000 characters"),
  name: z
    .string()
    .min(1, "Name cannot be empty")
    .max(100, "Name must not exceed 100 characters")
    .regex(/^[\p{L}\p{N}\s\p{P}_-]+$/u, "Name contains invalid characters"),
});

/**
 * web_search tool input schema
 * Based on Python validation: query 1-200 chars
 */
export const WebSearchInputSchema = z.object({
  query: z
    .string()
    .min(1, "Query cannot be empty")
    .max(200, "Query must not exceed 200 characters")
    .trim(),
});

/**
 * web_fetch tool input schema
 * Based on Python validation: URL format validation, optional context
 */
export const WebFetchInputSchema = z.object({
  url: UrlSchema,
  context: z.string().optional(),
});

/**
 * google_drive_search tool input schema
 * Based on Python validation: both semantic_query and api_query required
 */
export const GoogleDriveSearchInputSchema = z.object({
  semantic_query: z
    .string()
    .min(1, "Semantic query cannot be empty")
    .max(500, "Semantic query must not exceed 500 characters"),
  api_query: z
    .string()
    .min(1, "API query cannot be empty")
    .max(500, "API query must not exceed 500 characters"),
  context: z.string().optional(),
});

/**
 * complete_task tool input schema
 * Based on Python validation: result min 100 chars
 */
export const CompleteTaskInputSchema = z.object({
  result: z
    .string()
    .min(100, "Result must be at least 100 characters long")
    .max(50000, "Result must not exceed 50,000 characters"),
});

/**
 * gmail_search tool input schema (additional tool found in codebase)
 */
export const GmailSearchInputSchema = z.object({
  query: z
    .string()
    .min(1, "Query cannot be empty")
    .max(200, "Query must not exceed 200 characters"),
  context: z.string().optional(),
});

/**
 * gcal_search tool input schema (additional tool found in codebase)
 */
export const GcalSearchInputSchema = z.object({
  query: z
    .string()
    .min(1, "Query cannot be empty")
    .max(200, "Query must not exceed 200 characters"),
  context: z.string().optional(),
});

/**
 * slack_search tool input schema (additional tool found in codebase)
 */
export const SlackSearchInputSchema = z.object({
  query: z
    .string()
    .min(1, "Query cannot be empty")
    .max(200, "Query must not exceed 200 characters"),
  context: z.string().optional(),
});

/**
 * launch_extended_search_task tool input schema (additional tool found in codebase)
 */
export const LaunchExtendedSearchTaskInputSchema = z.object({
  query: z
    .string()
    .min(10, "Query must be at least 10 characters long")
    .max(1000, "Query must not exceed 1,000 characters"),
  context: z.string().optional(),
});

// ============================================================================
// TOOL INPUT UNION TYPE
// ============================================================================

/**
 * Union of all possible tool input schemas
 */
export const ToolInputSchemas = {
  run_blocking_subagent: RunBlockingSubagentInputSchema,
  web_search: WebSearchInputSchema,
  web_fetch: WebFetchInputSchema,
  google_drive_search: GoogleDriveSearchInputSchema,
  gmail_search: GmailSearchInputSchema,
  gcal_search: GcalSearchInputSchema,
  slack_search: SlackSearchInputSchema,
  complete_task: CompleteTaskInputSchema,
  launch_extended_search_task: LaunchExtendedSearchTaskInputSchema,
} as const;

// ============================================================================
// TYPE EXPORTS
// ============================================================================

export type RunBlockingSubagentInput = z.infer<
  typeof RunBlockingSubagentInputSchema
>;
export type WebSearchInput = z.infer<typeof WebSearchInputSchema>;
export type WebFetchInput = z.infer<typeof WebFetchInputSchema>;
export type GoogleDriveSearchInput = z.infer<
  typeof GoogleDriveSearchInputSchema
>;
export type GmailSearchInput = z.infer<typeof GmailSearchInputSchema>;
export type GcalSearchInput = z.infer<typeof GcalSearchInputSchema>;
export type SlackSearchInput = z.infer<typeof SlackSearchInputSchema>;
export type CompleteTaskInput = z.infer<typeof CompleteTaskInputSchema>;
export type LaunchExtendedSearchTaskInput = z.infer<
  typeof LaunchExtendedSearchTaskInputSchema
>;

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

export type ToolName = keyof typeof ToolInputSchemas;
