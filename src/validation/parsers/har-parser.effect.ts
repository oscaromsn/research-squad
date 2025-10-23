/**
 * HAR Parser (Effect-based)
 *
 * Parses HAR files to extract HTTP request data and Claude API tool calls.
 * This is the Effect-native version that replaces the promise-based har-parser.ts.
 */

import { FileSystem } from "@effect/platform";
import { Effect, Either } from "effect";
import type { Entry, Har } from "har-format";

// ============================================================================
// TYPES
// ============================================================================

/**
 * Tool call data extracted from request body
 */
interface ToolCallData {
  tool_name?: string;
  name?: string;
  tool_input?: string | Record<string, unknown>;
  parameters?: Record<string, unknown>;
  function?: {
    name: string;
    arguments: string;
  };
  id?: string;
  conversation_id?: string;
}

/**
 * Claude API request information extracted from HAR
 */
export interface ClaudeApiRequest {
  url: string;
  method: string;
  timestamp: string;
  requestHeaders: Record<string, string>;
  requestBody?: string | undefined;
  responseStatus?: number;
  responseHeaders?: Record<string, string>;
  responseBody?: string | undefined;
  timings: {
    blocked: number;
    dns: number;
    connect: number;
    send: number;
    wait: number;
    receive: number;
    total: number;
  };
}

/**
 * Tool call extracted from Claude API request body
 */
export interface ExtractedToolCall {
  toolName: string;
  toolInput: Record<string, unknown>;
  timestamp: string;
  requestUrl: string;
  metadata: {
    requestIndex: number;
    messageId?: string;
    conversationId?: string;
  };
}

/**
 * Result of parsing a HAR file
 */
export interface HarParseResult {
  filename: string;
  success: boolean;
  totalRequests: number;
  claudeApiRequests: ClaudeApiRequest[];
  extractedToolCalls: ExtractedToolCall[];
  errors: string[];
  warnings: string[];
  statistics: {
    requestsByMethod: Record<string, number>;
    requestsByDomain: Record<string, number>;
    uniqueUrls: string[];
    timeRange: {
      start: string;
      end: string;
      duration: number; // milliseconds
    };
  };
}

// ============================================================================
// CONSTANTS
// ============================================================================

const CLAUDE_API_PATTERNS = [
  /claude\.ai\/api/,
  /anthropic\.com\/api/,
  /\/v1\/messages/,
  /\/chat\/completions/,
];

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Check if a URL is a Claude API request
 */
function isClaudeApiRequest(url: string): boolean {
  return CLAUDE_API_PATTERNS.some((pattern) => pattern.test(url));
}

/**
 * Extract Claude API request information from HAR entry
 */
function extractClaudeRequest(entry: Entry, _index: number): ClaudeApiRequest {
  const request = entry.request;
  const response = entry.response;

  // Extract headers
  const requestHeaders: Record<string, string> = {};
  if (request.headers) {
    for (const header of request.headers) {
      requestHeaders[header.name] = header.value;
    }
  }

  const responseHeaders: Record<string, string> = {};
  if (response.headers) {
    for (const header of response.headers) {
      responseHeaders[header.name] = header.value;
    }
  }

  // Extract request body
  let requestBody: string | undefined;
  if (request.postData?.text) {
    requestBody = request.postData.text;
  }

  // Extract response body
  let responseBody: string | undefined;
  if (response.content?.text) {
    responseBody = response.content.text;
  }

  // Extract timings
  const timings = entry.timings || {};

  return {
    url: request.url,
    method: request.method,
    timestamp: entry.startedDateTime,
    requestHeaders,
    requestBody,
    responseStatus: response.status,
    responseHeaders,
    responseBody,
    timings: {
      blocked: timings.blocked || 0,
      dns: timings.dns || 0,
      connect: timings.connect || 0,
      send: timings.send || 0,
      wait: timings.wait || 0,
      receive: timings.receive || 0,
      total:
        (timings.blocked || 0) +
        (timings.dns || 0) +
        (timings.connect || 0) +
        (timings.send || 0) +
        (timings.wait || 0) +
        (timings.receive || 0),
    },
  };
}

/**
 * Extract a single tool call from request data
 */
function extractSingleToolCall(
  toolCallData: ToolCallData,
  claudeRequest: ClaudeApiRequest,
  requestIndex: number
): ExtractedToolCall | null {
  try {
    let toolName: string;
    let toolInput: Record<string, unknown>;

    // Handle different formats
    if (toolCallData.tool_name && toolCallData.tool_input) {
      toolName = toolCallData.tool_name;
      toolInput =
        typeof toolCallData.tool_input === "string"
          ? JSON.parse(toolCallData.tool_input)
          : toolCallData.tool_input;
    } else if (toolCallData.name && toolCallData.parameters) {
      toolName = toolCallData.name;
      toolInput = toolCallData.parameters;
    } else if (toolCallData.function) {
      toolName = toolCallData.function.name;
      toolInput = JSON.parse(toolCallData.function.arguments);
    } else {
      return null;
    }

    // Build metadata with conditional properties
    const metadata: ExtractedToolCall["metadata"] = {
      requestIndex,
    };

    if (toolCallData.id) {
      metadata.messageId = toolCallData.id;
    }
    if (toolCallData.conversation_id) {
      metadata.conversationId = toolCallData.conversation_id;
    }

    return {
      toolName,
      toolInput,
      timestamp: claudeRequest.timestamp,
      requestUrl: claudeRequest.url,
      metadata,
    };
  } catch (_error) {
    return null;
  }
}

/**
 * Extract tool calls from Claude API request body
 */
function extractToolCallsFromRequest(
  claudeRequest: ClaudeApiRequest,
  requestIndex: number
): ExtractedToolCall[] {
  const toolCalls: ExtractedToolCall[] = [];

  if (!claudeRequest.requestBody) {
    return toolCalls;
  }

  try {
    const requestData = JSON.parse(claudeRequest.requestBody);

    // Look for tool calls in various possible locations
    const possibleLocations = [
      requestData.tools,
      requestData.tool_calls,
      requestData.messages?.[0]?.tool_calls,
      requestData.message?.tool_calls,
    ];

    for (const location of possibleLocations) {
      if (Array.isArray(location)) {
        for (const toolCall of location) {
          if (toolCall && typeof toolCall === "object") {
            const extracted = extractSingleToolCall(
              toolCall,
              claudeRequest,
              requestIndex
            );
            if (extracted) {
              toolCalls.push(extracted);
            }
          }
        }
      }
    }

    // Also check for individual tool usage patterns
    if (requestData.tool_name && requestData.tool_input) {
      const extracted = extractSingleToolCall(
        requestData,
        claudeRequest,
        requestIndex
      );
      if (extracted) {
        toolCalls.push(extracted);
      }
    }
  } catch (_parseError) {
    // Ignore parse errors for now, might not be JSON
  }

  return toolCalls;
}

// ============================================================================
// EFFECT-BASED PARSER
// ============================================================================

/**
 * Parse a single HAR file using FileSystem service
 *
 * Returns an Effect that never fails - all errors are captured in the HarParseResult.
 * This design allows partial success (some entries succeed even if others fail).
 */
export const parseHarFile = (
  filePath: string
): Effect.Effect<HarParseResult, never, FileSystem.FileSystem> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const filename = filePath.split("/").pop() || filePath;

    // Main parsing effect - happy path logic using error channel
    const parseEffect = Effect.gen(function* () {
      // Read and parse file
      const fileContent = yield* fs.readFileString(filePath);
      const harData = yield* Effect.try({
        try: () => JSON.parse(fileContent) as Har,
        catch: (error) =>
          `JSON parse error: ${error instanceof Error ? error.message : String(error)}`,
      });

      // Validate HAR structure
      if (!harData.log || !harData.log.entries) {
        return yield* Effect.fail(
          "Invalid HAR file structure: missing log.entries"
        );
      }

      // Initialize result with successful parse state
      const result: HarParseResult = {
        filename,
        success: true,
        totalRequests: harData.log.entries.length,
        claudeApiRequests: [],
        extractedToolCalls: [],
        errors: [],
        warnings: [],
        statistics: {
          requestsByMethod: {},
          requestsByDomain: {},
          uniqueUrls: [],
          timeRange: {
            start: "",
            end: "",
            duration: 0,
          },
        },
      };

      // Process each request entry
      const timestamps: string[] = [];

      for (const [entryIndex, entry] of harData.log.entries.entries()) {
        // Process entry with error handling at entry level
        const entryResult = yield* Effect.either(
          Effect.try({
            try: () => {
              // Track statistics
              const method = entry.request.method;
              const url = entry.request.url;
              const domain = new URL(url).hostname;

              result.statistics.requestsByMethod[method] =
                (result.statistics.requestsByMethod[method] || 0) + 1;
              result.statistics.requestsByDomain[domain] =
                (result.statistics.requestsByDomain[domain] || 0) + 1;

              if (!result.statistics.uniqueUrls.includes(url)) {
                result.statistics.uniqueUrls.push(url);
              }

              timestamps.push(entry.startedDateTime);

              // Check if this is a Claude API request
              if (isClaudeApiRequest(url)) {
                const claudeRequest = extractClaudeRequest(entry, entryIndex);
                result.claudeApiRequests.push(claudeRequest);

                // Try to extract tool calls from request body
                const toolCalls = extractToolCallsFromRequest(
                  claudeRequest,
                  entryIndex
                );
                result.extractedToolCalls.push(...toolCalls);
              }
            },
            catch: (error) =>
              `Error processing entry ${entryIndex}: ${error instanceof Error ? error.message : String(error)}`,
          })
        );

        if (Either.isLeft(entryResult)) {
          result.warnings.push(entryResult.left);
        }
      }

      // Calculate time range
      if (timestamps.length > 0) {
        const sortedTimestamps = timestamps.sort();
        const firstTimestamp = sortedTimestamps[0];
        const lastTimestamp = sortedTimestamps[sortedTimestamps.length - 1];

        // Type guard: Array length check guarantees these exist
        if (firstTimestamp && lastTimestamp) {
          result.statistics.timeRange.start = firstTimestamp;
          result.statistics.timeRange.end = lastTimestamp;
          result.statistics.timeRange.duration =
            new Date(lastTimestamp).getTime() -
            new Date(firstTimestamp).getTime();
        }
      }

      return result;
    });

    // Catch all failures and convert to failed HarParseResult
    return yield* parseEffect.pipe(
      Effect.catchAll((error) =>
        Effect.succeed({
          filename,
          success: false,
          totalRequests: 0,
          claudeApiRequests: [],
          extractedToolCalls: [],
          errors: [
            typeof error === "string"
              ? error
              : error instanceof Error
                ? `File read error: ${error.message}`
                : `File read error: ${String(error)}`,
          ],
          warnings: [],
          statistics: {
            requestsByMethod: {},
            requestsByDomain: {},
            uniqueUrls: [],
            timeRange: {
              start: "",
              end: "",
              duration: 0,
            },
          },
        })
      )
    );
  }).pipe(Effect.withSpan("parseHarFile", { attributes: { filePath } }));

/**
 * Parse multiple HAR files in parallel
 */
export const parseHarFiles = (
  filePaths: string[]
): Effect.Effect<HarParseResult[], never, FileSystem.FileSystem> =>
  Effect.all(filePaths.map(parseHarFile), { concurrency: "unbounded" });

/**
 * Get summary statistics from HAR parse results
 */
export function getSummaryStats(parseResults: HarParseResult[]): {
  totalFiles: number;
  successfulFiles: number;
  failedFiles: number;
  totalRequests: number;
  totalClaudeRequests: number;
  totalExtractedToolCalls: number;
  totalErrors: number;
  totalWarnings: number;
  toolCallsByType: Record<string, number>;
  requestsByMethod: Record<string, number>;
  requestsByDomain: Record<string, number>;
} {
  const totalFiles = parseResults.length;
  const successfulFiles = parseResults.filter((r) => r.success).length;
  const failedFiles = totalFiles - successfulFiles;
  const totalRequests = parseResults.reduce(
    (sum, r) => sum + r.totalRequests,
    0
  );
  const totalClaudeRequests = parseResults.reduce(
    (sum, r) => sum + r.claudeApiRequests.length,
    0
  );
  const totalExtractedToolCalls = parseResults.reduce(
    (sum, r) => sum + r.extractedToolCalls.length,
    0
  );
  const totalErrors = parseResults.reduce((sum, r) => sum + r.errors.length, 0);
  const totalWarnings = parseResults.reduce(
    (sum, r) => sum + r.warnings.length,
    0
  );

  // Aggregate statistics
  const toolCallsByType: Record<string, number> = {};
  const requestsByMethod: Record<string, number> = {};
  const requestsByDomain: Record<string, number> = {};

  for (const result of parseResults) {
    // Tool calls by type
    for (const toolCall of result.extractedToolCalls) {
      toolCallsByType[toolCall.toolName] =
        (toolCallsByType[toolCall.toolName] || 0) + 1;
    }

    // Requests by method
    for (const [method, count] of Object.entries(
      result.statistics.requestsByMethod
    )) {
      requestsByMethod[method] = (requestsByMethod[method] || 0) + count;
    }

    // Requests by domain
    for (const [domain, count] of Object.entries(
      result.statistics.requestsByDomain
    )) {
      requestsByDomain[domain] = (requestsByDomain[domain] || 0) + count;
    }
  }

  return {
    totalFiles,
    successfulFiles,
    failedFiles,
    totalRequests,
    totalClaudeRequests,
    totalExtractedToolCalls,
    totalErrors,
    totalWarnings,
    toolCallsByType,
    requestsByMethod,
    requestsByDomain,
  };
}
