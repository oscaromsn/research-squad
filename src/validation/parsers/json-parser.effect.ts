/**
 * JSON Parser (Effect-based)
 *
 * Parses research session JSON files using Effect and FileSystem service.
 * This is the Effect-native version that replaces the promise-based json-parser.ts.
 */

import { FileSystem } from "@effect/platform";
import { Effect, Either, Schema } from "effect";

// ============================================================================
// TYPES
// ============================================================================

/**
 * Parsed tool call with metadata
 */
export interface ParsedToolCall {
  toolName: string;
  toolInput: Record<string, unknown>;
  timestamp?: string; // Added for compatibility with stats analyzer
  metadata: {
    sourceFile: string;
    agentName: string;
    snippetTitle: string;
    toolCallIndex: number;
    originalToolInput: string;
  };
  rawData: {
    description?: string | undefined;
    message?: string | undefined;
    integration_name?: string | undefined;
    integration_icon_url?: string | undefined;
    output?: unknown | undefined;
    is_error?: boolean | undefined;
    debug_output?: unknown | undefined;
  };
}

/**
 * Result of parsing a JSON research session file
 */
export interface JsonParseResult {
  filename: string;
  success: boolean;
  toolCalls: ParsedToolCall[];
  errors: string[];
  agentCount: number;
  snippetCount: number;
}

// ============================================================================
// SCHEMAS
// ============================================================================

const ToolCallSchema = Schema.Struct({
  tool_name: Schema.String,
  tool_input: Schema.String,
  metadata: Schema.optional(Schema.Array(Schema.Unknown)),
  description: Schema.optional(Schema.String),
  message: Schema.optional(Schema.String),
  integration_name: Schema.optional(Schema.String),
  integration_icon_url: Schema.optional(Schema.String),
  output: Schema.optional(Schema.Unknown),
  is_error: Schema.optional(Schema.Boolean),
  debug_output: Schema.optional(Schema.Unknown),
});

const AnnotatedSnippetSchema = Schema.Struct({
  title: Schema.String,
  description: Schema.String,
  tool_calls: Schema.Array(ToolCallSchema),
});

const AgentSchema = Schema.Struct({
  name: Schema.String,
  description: Schema.String,
  annotated_snippets: Schema.Array(AnnotatedSnippetSchema),
});

const ResearchSessionSchema = Schema.Struct({
  agents: Schema.Array(AgentSchema),
});

// ============================================================================
// EFFECT-BASED PARSER
// ============================================================================

/**
 * Parse a single JSON research session file using FileSystem service
 *
 * Returns an Effect that never fails - all errors are captured in the JsonParseResult.
 * This design allows partial success (some tool calls succeed even if others fail).
 */
export const parseJsonFile = (
  filePath: string
): Effect.Effect<JsonParseResult, never, FileSystem.FileSystem> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const filename = filePath.split("/").pop() || filePath;

    // Main parsing effect - happy path logic using error channel
    const parseEffect = Effect.gen(function* () {
      // Read and parse file
      const fileContent = yield* fs.readFileString(filePath);
      const rawData = yield* Effect.try({
        try: () => JSON.parse(fileContent),
        catch: (error) =>
          `JSON parse error: ${error instanceof Error ? error.message : String(error)}`,
      });

      // Validate against schema
      const validatedData = yield* Schema.decodeUnknown(ResearchSessionSchema)(
        rawData
      ).pipe(
        Effect.mapError(
          (error) =>
            `Schema validation failed: ${error.message || "Validation error"}`
        )
      );

      // Initialize result with successful parse state
      const result: JsonParseResult = {
        filename,
        success: true,
        toolCalls: [],
        errors: [],
        agentCount: validatedData.agents.length,
        snippetCount: 0,
      };

      // Extract tool calls
      for (const agent of validatedData.agents) {
        result.snippetCount += agent.annotated_snippets.length;

        for (const snippet of agent.annotated_snippets) {
          for (const [
            toolCallIndex,
            toolCall,
          ] of snippet.tool_calls.entries()) {
            // Parse tool input JSON with error handling at tool call level
            const toolInputResult = yield* Effect.either(
              Effect.try({
                try: () => JSON.parse(toolCall.tool_input),
                catch: (error) =>
                  `Failed to parse tool_input: ${error instanceof Error ? error.message : String(error)}`,
              })
            );

            if (Either.isLeft(toolInputResult)) {
              result.errors.push(
                `Failed to parse tool_input for ${toolCall.tool_name} in agent "${agent.name}", snippet "${snippet.title}": ${toolInputResult.left}`
              );
              continue;
            }

            const parsedCall: ParsedToolCall = {
              toolName: toolCall.tool_name,
              toolInput: toolInputResult.right,
              metadata: {
                sourceFile: filename,
                agentName: agent.name,
                snippetTitle: snippet.title,
                toolCallIndex,
                originalToolInput: toolCall.tool_input,
              },
              rawData: {
                description: toolCall.description,
                message: toolCall.message,
                integration_name: toolCall.integration_name,
                integration_icon_url: toolCall.integration_icon_url,
                output: toolCall.output,
                is_error: toolCall.is_error,
                debug_output: toolCall.debug_output,
              },
            };

            result.toolCalls.push(parsedCall);
          }
        }
      }

      // Set success based on whether critical errors occurred
      result.success = result.errors.length === 0;
      return result;
    });

    // Catch all failures and convert to failed JsonParseResult
    return yield* parseEffect.pipe(
      Effect.catchAll((error) =>
        Effect.succeed({
          filename,
          success: false,
          toolCalls: [],
          errors: [
            typeof error === "string"
              ? error
              : error instanceof Error
                ? `File read error: ${error.message}`
                : `File read error: ${String(error)}`,
          ],
          agentCount: 0,
          snippetCount: 0,
        })
      )
    );
  }).pipe(Effect.withSpan("parseJsonFile", { attributes: { filePath } }));

/**
 * Parse multiple JSON files in parallel
 */
export const parseJsonFiles = (
  filePaths: string[]
): Effect.Effect<JsonParseResult[], never, FileSystem.FileSystem> =>
  Effect.all(filePaths.map(parseJsonFile), { concurrency: "unbounded" });
