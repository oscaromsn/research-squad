/**
 * Tool Metadata - Central registry for tool definitions
 *
 * This module provides the single source of truth for all available tools
 * in the research system. Tool metadata is used for:
 * - Agent introspection and capability discovery
 * - BAML function definitions
 * - Runtime tool routing and validation
 * - Documentation generation
 *
 * @module domain/models/tools
 */

// ============================================================================
// TYPES
// ============================================================================

/**
 * Tool category classification
 *
 * - `web`: Internet-facing tools (search, fetch)
 * - `internal`: Organization-specific tools requiring authentication
 * - `coordination`: Meta-tools for agent coordination and task management
 */
export type ToolCategory = "web" | "internal" | "coordination";

/**
 * Tool name literal type
 *
 * Exhaustive union of all available tool names in the system.
 * This type ensures compile-time checking of tool references.
 */
export type ToolName =
  | "web_search"
  | "web_fetch"
  | "run_blocking_subagent"
  | "complete_task"
  | "launch_extended_search_task"
  | "google_drive_search"
  | "gmail_search"
  | "gcal_search"
  | "slack_search";

/**
 * Tool metadata for agent introspection
 *
 * Describes a tool's capabilities, requirements, and classification
 * for use by the agent system.
 */
export interface ToolMetadata {
  /** Unique tool identifier (must match ToolName) */
  readonly name: ToolName;
  /** Human-readable description of tool functionality */
  readonly description: string;
  /** Whether this tool requires user authentication */
  readonly requiresAuth: boolean;
  /** Tool classification category */
  readonly category: ToolCategory;
}

// ============================================================================
// TOOL REGISTRY
// ============================================================================

/**
 * Centralized tool metadata registry
 *
 * This is the single source of truth for all tools in the system.
 * All tool-related code should reference this registry rather than
 * duplicating metadata.
 *
 * @example
 * ```ts
 * // Access all tool metadata
 * TOOL_REGISTRY.forEach(tool => {
 *   console.log(`${tool.name}: ${tool.description}`);
 * });
 *
 * // Find specific tool
 * const webSearchTool = TOOL_REGISTRY.find(t => t.name === "web_search");
 * ```
 */
export const TOOL_REGISTRY: ReadonlyArray<ToolMetadata> = [
  // Web Tools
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

  // Coordination Tools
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

  // Internal Tools (require authentication)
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
] as const;

// ============================================================================
// HELPER UTILITIES
// ============================================================================

/**
 * Get metadata for a specific tool by name
 *
 * @param toolName - Name of the tool to lookup
 * @returns Tool metadata if found, undefined otherwise
 *
 * @example
 * ```ts
 * const metadata = getToolMetadata("web_search");
 * if (metadata) {
 *   console.log(metadata.description);
 * }
 * ```
 */
export function getToolMetadata(toolName: string): ToolMetadata | undefined {
  return TOOL_REGISTRY.find((tool) => tool.name === toolName);
}

/**
 * Get all available tool names
 *
 * @returns Array of tool name strings
 *
 * @example
 * ```ts
 * const toolNames = getAllToolNames();
 * // ["web_search", "web_fetch", ...]
 * ```
 */
export function getAllToolNames(): ReadonlyArray<string> {
  return TOOL_REGISTRY.map((tool) => tool.name);
}

/**
 * Get tools filtered by category
 *
 * @param category - Category to filter by
 * @returns Array of tools in the specified category
 *
 * @example
 * ```ts
 * const webTools = getToolsByCategory("web");
 * // [{name: "web_search", ...}, {name: "web_fetch", ...}]
 * ```
 */
export function getToolsByCategory(
  category: ToolCategory
): ReadonlyArray<ToolMetadata> {
  return TOOL_REGISTRY.filter((tool) => tool.category === category);
}
