import { readFile } from "node:fs/promises";
import { z } from "zod";

// ============================================================================
// JSON RESEARCH SESSION PARSER
// ============================================================================

/**
 * Schema for tool call structure found in research session JSON files
 */
const ToolCallSchema = z.object({
  tool_name: z.string(),
  tool_input: z.string(), // JSON string that needs to be parsed
  metadata: z.array(z.unknown()).optional(),
  description: z.string().optional(),
  message: z.string().optional(),
  integration_name: z.string().optional(),
  integration_icon_url: z.string().optional(),
  output: z.unknown().optional(),
  is_error: z.boolean().optional(),
  debug_output: z.unknown().optional(),
});

/**
 * Schema for annotated snippet structure
 */
const AnnotatedSnippetSchema = z.object({
  title: z.string(),
  description: z.string(),
  tool_calls: z.array(ToolCallSchema),
});

/**
 * Schema for agent structure in research session
 */
const AgentSchema = z.object({
  name: z.string(),
  description: z.string(),
  annotated_snippets: z.array(AnnotatedSnippetSchema),
});

/**
 * Schema for research session JSON file
 */
const ResearchSessionSchema = z.object({
  agents: z.array(AgentSchema),
});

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
// JSON PARSER CLASS
// ============================================================================

export class JsonParser {
  /**
   * Parse a single JSON research session file
   */
  public async parseFile(filePath: string): Promise<JsonParseResult> {
    const filename = filePath.split("/").pop() || filePath;
    const result: JsonParseResult = {
      filename,
      success: false,
      toolCalls: [],
      errors: [],
      agentCount: 0,
      snippetCount: 0,
    };

    try {
      // Read and parse JSON file
      const fileContent = await readFile(filePath, "utf-8");
      const rawData = JSON.parse(fileContent);

      // Validate against schema
      const validatedData = ResearchSessionSchema.parse(rawData);

      // Extract tool calls
      result.agentCount = validatedData.agents.length;

      for (const agent of validatedData.agents) {
        result.snippetCount += agent.annotated_snippets.length;

        for (const snippet of agent.annotated_snippets) {
          for (const [
            toolCallIndex,
            toolCall,
          ] of snippet.tool_calls.entries()) {
            try {
              // Parse the JSON string in tool_input
              const parsedToolInput = JSON.parse(toolCall.tool_input);

              const parsedCall: ParsedToolCall = {
                toolName: toolCall.tool_name,
                toolInput: parsedToolInput,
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
            } catch (parseError) {
              result.errors.push(
                `Failed to parse tool_input for ${toolCall.tool_name} in agent "${agent.name}", snippet "${snippet.title}": ${parseError instanceof Error ? parseError.message : String(parseError)}`
              );
            }
          }
        }
      }

      result.success = result.errors.length === 0;
      return result;
    } catch (error) {
      if (error instanceof z.ZodError) {
        result.errors.push(
          `Schema validation failed: ${error.issues.map((issue) => issue.message).join(", ")}`
        );
      } else if (error instanceof SyntaxError) {
        result.errors.push(`JSON parse error: ${error.message}`);
      } else if (error instanceof Error) {
        result.errors.push(`File read error: ${error.message}`);
      } else {
        result.errors.push(`Unknown error: ${String(error)}`);
      }

      return result;
    }
  }

  /**
   * Parse multiple JSON files
   */
  public async parseFiles(filePaths: string[]): Promise<JsonParseResult[]> {
    const results = await Promise.all(
      filePaths.map((filePath) => this.parseFile(filePath))
    );
    return results;
  }

  /**
   * Extract all tool calls from parsed results
   */
  public extractAllToolCalls(
    parseResults: JsonParseResult[]
  ): ParsedToolCall[] {
    return parseResults.flatMap((result) => result.toolCalls);
  }

  /**
   * Get summary statistics from parse results
   */
  public getSummaryStats(parseResults: JsonParseResult[]): {
    totalFiles: number;
    successfulFiles: number;
    failedFiles: number;
    totalAgents: number;
    totalSnippets: number;
    totalToolCalls: number;
    totalErrors: number;
    toolCallsByType: Record<string, number>;
  } {
    const totalFiles = parseResults.length;
    const successfulFiles = parseResults.filter((r) => r.success).length;
    const failedFiles = totalFiles - successfulFiles;
    const totalAgents = parseResults.reduce((sum, r) => sum + r.agentCount, 0);
    const totalSnippets = parseResults.reduce(
      (sum, r) => sum + r.snippetCount,
      0
    );
    const totalToolCalls = parseResults.reduce(
      (sum, r) => sum + r.toolCalls.length,
      0
    );
    const totalErrors = parseResults.reduce(
      (sum, r) => sum + r.errors.length,
      0
    );

    // Count tool calls by type
    const toolCallsByType: Record<string, number> = {};
    for (const result of parseResults) {
      for (const toolCall of result.toolCalls) {
        toolCallsByType[toolCall.toolName] =
          (toolCallsByType[toolCall.toolName] || 0) + 1;
      }
    }

    return {
      totalFiles,
      successfulFiles,
      failedFiles,
      totalAgents,
      totalSnippets,
      totalToolCalls,
      totalErrors,
      toolCallsByType,
    };
  }

  /**
   * Filter tool calls by tool name
   */
  public filterToolCallsByName(
    toolCalls: ParsedToolCall[],
    toolName: string
  ): ParsedToolCall[] {
    return toolCalls.filter((tc) => tc.toolName === toolName);
  }

  /**
   * Group tool calls by tool name
   */
  public groupToolCallsByName(
    toolCalls: ParsedToolCall[]
  ): Record<string, ParsedToolCall[]> {
    const grouped: Record<string, ParsedToolCall[]> = {};

    for (const toolCall of toolCalls) {
      if (!grouped[toolCall.toolName]) {
        grouped[toolCall.toolName] = [];
      }
      grouped[toolCall.toolName]?.push(toolCall);
    }

    return grouped;
  }

  /**
   * Find tool calls with errors
   */
  public findErrorToolCalls(toolCalls: ParsedToolCall[]): ParsedToolCall[] {
    return toolCalls.filter((tc) => tc.rawData.is_error === true);
  }
}

// ============================================================================
// SINGLETON INSTANCE AND CONVENIENCE FUNCTIONS
// ============================================================================

/**
 * Default JSON parser instance
 */
export const jsonParser = new JsonParser();

/**
 * Parse a single JSON file (convenience function)
 */
export async function parseJsonFile(
  filePath: string
): Promise<JsonParseResult> {
  return jsonParser.parseFile(filePath);
}

/**
 * Parse multiple JSON files (convenience function)
 */
export async function parseJsonFiles(
  filePaths: string[]
): Promise<JsonParseResult[]> {
  return jsonParser.parseFiles(filePaths);
}
