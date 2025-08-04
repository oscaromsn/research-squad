import { z } from "zod";

// ============================================================================
// CORE AGENT TYPE SCHEMAS
// ============================================================================

// Note: Agent roles are not explicitly tracked in the current implementation
// Roles are inferred from behavior and position in the agent hierarchy

/**
 * Query complexity classification determines subagent count and strategy:
 * - Straightforward: Single-focus queries (1 subagent)
 * - Breadth-first: Independent subtasks (2-5 subagents)
 * - Depth-first: Multiple perspectives on same topic (3-5 subagents)
 * - High-complexity: Major investigations (5-20 subagents)
 */
export const QueryTypeSchema = z.enum([
  "straightforward",
  "breadth_first",
  "depth_first",
  "high_complexity",
]);

/**
 * Research strategy generated based on query analysis
 * Defines the overall approach and resource allocation
 */
export const ResearchStrategySchema = z.object({
  type: QueryTypeSchema,
  approach: z
    .string()
    .describe(
      "Strategic approach (e.g., 'single_focused_investigation', 'parallel_independent_tasks')"
    ),
  subagent_count: z
    .number()
    .min(1)
    .max(20)
    .describe("Number of subagents to deploy"),
  methodology: z
    .string()
    .describe(
      "Research methodology (e.g., 'direct_fact_finding', 'divide_and_conquer')"
    ),
});

/**
 * Research budget estimation based on query complexity
 * Used for resource planning and preventing infinite loops
 */
export const ResearchBudgetSchema = z.object({
  total_tool_calls: z
    .number()
    .min(1)
    .describe("Total expected tool calls across all subagents"),
  expected_sources: z
    .number()
    .min(1)
    .describe("Expected number of sources to be found"),
  estimated_time_minutes: z
    .number()
    .min(1)
    .describe("Estimated time for completion in minutes"),
});

/**
 * Research phases throughout the session lifecycle
 * Tracks progress through the multi-agent research process
 */
export const ResearchPhaseSchema = z.enum([
  "assessment_and_breakdown",
  "subagent_task_generation",
  "execution",
  "synthesis_and_reporting",
  "citation_enhancement",
]);

/**
 * Subagent task definition for delegation
 * Used by Research Lead Agent to spawn specialized Research Subagents
 */
export const SubagentTaskSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(100)
    .describe("Descriptive name for the subagent task"),
  prompt: z
    .string()
    .min(100)
    .describe("Detailed task description and context for the subagent"),
  priority: z.enum(["high", "medium", "low"]).describe("Task priority level"),
  dependencies: z
    .array(z.string())
    .describe("List of other task names this task depends on"),
});

/**
 * Agent status tracking throughout research lifecycle
 * These statuses are found in HAR files during execution
 */
export const AgentStatusSchema = z.enum([
  "planning",
  "searching",
  "creating_artifact",
  "initiating_agents",
  "completed",
  "failed",
  "blocked",
]);

// ============================================================================
// STRUCTURED DESCRIPTION SCHEMAS
// ============================================================================

/**
 * Structured analysis section found in tool call descriptions
 * Captures the rich metadata embedded in description markdown
 */
export const StructuredAnalysisSchema = z
  .object({
    task_type: z.string().optional().describe("Type of task being performed"),
    time_period: z.string().optional().describe("Time period being researched"),
    geographic_focus: z
      .string()
      .optional()
      .describe("Geographic area of focus"),
    research_objectives: z
      .array(z.string())
      .optional()
      .describe("List of research objectives"),
    key_methodology: z
      .array(z.string())
      .optional()
      .describe("Research methodologies being used"),
    target_sources: z
      .array(z.string())
      .optional()
      .describe("Target sources for research"),
    central_question: z
      .string()
      .optional()
      .describe("Central research question"),
    agent_role: z
      .string()
      .optional()
      .describe("Role of the agent in the research"),
    scope_boundaries: z
      .array(z.string())
      .optional()
      .describe("Scope and boundaries of the research"),
  })
  .catchall(z.any())
  .describe("Structured analysis metadata extracted from description markdown");

/**
 * Parsed structure of tool call descriptions that contain rich markdown
 * Used for run_blocking_subagent and other complex tool calls
 */
export const ToolCallDescriptionSchema = z
  .object({
    summary: z.string().describe("Summary section of the description"),
    structured_analysis: StructuredAnalysisSchema.optional().describe(
      "Structured analysis section if present"
    ),
    raw_description: z.string().describe("Original raw description text"),
  })
  .describe("Parsed structure of rich tool call descriptions");

/**
 * Specific description schema for run_blocking_subagent tool calls
 * Captures the rich structured markdown consistently found in subagent descriptions
 */
export const RunBlockingSubagentDescriptionSchema = z
  .object({
    summary: z.string().describe("Brief summary of the subagent's mission"),
    structured_analysis: z
      .object({
        agent_profile: z
          .object({
            role: z
              .string()
              .optional()
              .describe("The designated role for the agent"),
            name: z.string().optional().describe("The agent's name"),
            agent: z
              .string()
              .optional()
              .describe("Alternative agent identifier"),
          })
          .optional()
          .describe("Agent profile information"),
        task_type: z
          .string()
          .optional()
          .describe("Type of task being performed"),
        research_objectives: z
          .array(z.string())
          .optional()
          .describe("List of research objectives"),
        primary_sources: z
          .array(z.string())
          .optional()
          .describe("Primary sources to consult"),
        methodology: z.string().optional().describe("Research methodology"),
        research_targets: z
          .array(z.string())
          .optional()
          .describe("Specific research targets"),
        research_framework: z
          .string()
          .optional()
          .describe("Overall research framework"),
        expected_output: z
          .string()
          .optional()
          .describe("Expected output format"),
        agent_configuration: z
          .any()
          .optional()
          .describe("Additional agent configuration"),
      })
      .catchall(z.any())
      .optional()
      .describe("Structured analysis section"),
    key_elements: z
      .object({
        agent_name: z.string().optional().describe("Name of the agent"),
        task_type: z.string().optional().describe("Type of task"),
        research_objectives: z
          .array(z.string())
          .optional()
          .describe("Research objectives"),
        primary_sources: z
          .array(z.string())
          .optional()
          .describe("Primary sources"),
        context: z.string().optional().describe("Additional context"),
      })
      .catchall(z.any())
      .optional()
      .describe("Key elements section"),
    content_analysis: z
      .any()
      .optional()
      .describe("Additional content analysis"),
  })
  .describe(
    "Parsed description structure for run_blocking_subagent tool calls"
  );

/**
 * Specific description schema for web_search tool calls
 * Captures the analysis and annotations found in search descriptions
 */
export const WebSearchDescriptionSchema = z
  .object({
    summary: z.string().describe("Brief summary of the search"),
    content_analysis: z
      .object({
        tool_used: z
          .string()
          .optional()
          .describe("Tool being used (usually 'web_search' or 'Web search')"),
        query_focus: z
          .string()
          .optional()
          .describe("What the search query is targeting"),
        research_context: z
          .string()
          .optional()
          .describe("Broader research context"),
        search_intent: z
          .string()
          .optional()
          .describe("The intent behind the search"),
        time_period: z.string().optional().describe("Time period of interest"),
        geographic_scope: z.string().optional().describe("Geographic scope"),
        key_elements: z
          .array(z.string())
          .optional()
          .describe("Key elements or keywords"),
      })
      .catchall(z.any())
      .optional()
      .describe("Content analysis section"),
    analysis: z
      .object({
        tool_used: z.string().optional().describe("Tool being used"),
        query_focus: z.string().optional().describe("Query focus"),
        subject_area: z.string().optional().describe("Subject area"),
        research_intent: z.string().optional().describe("Research intent"),
      })
      .catchall(z.any())
      .optional()
      .describe("Alternative analysis format"),
    structured_annotations: z
      .any()
      .optional()
      .describe("Additional structured annotations"),
  })
  .describe("Parsed description structure for web_search tool calls");

/**
 * Internal structure of subagent prompts for documentation
 * This represents the template used to generate the actual prompt string
 * Note: The actual RunBlockingSubagentInputSchema.prompt remains a string
 */
export const SubagentPromptObjectSchema = z
  .object({
    task: z.string().describe("Main task description"),
    context: z.string().describe("Context and background"),
    specific_objectives: z
      .array(z.string())
      .optional()
      .describe("Specific objectives (OBJETIVOS ESPECÍFICOS)"),
    priority_sources: z
      .array(z.string())
      .optional()
      .describe("Priority sources (FONTES PRIORITÁRIAS)"),
    central_question: z
      .string()
      .optional()
      .describe("Central research question"),
    methodological_approach: z
      .string()
      .optional()
      .describe("Research methodology"),
    scope_boundaries: z
      .array(z.string())
      .optional()
      .describe("Task scope and boundaries"),
    expected_output: z.string().optional().describe("Expected output format"),
    tools_available: z.array(z.string()).optional().describe("Available tools"),
    budget_constraints: z
      .string()
      .optional()
      .describe("Tool call budget limits"),
  })
  .describe(
    "Internal structure used to generate subagent prompts - for documentation only"
  );

/**
 * Schema for parsing subagent prompts from the actual string content
 * This schema is used to extract structured data from the prompt strings in logs
 */
export const ParsedSubagentPromptSchema = z
  .object({
    task: z.string().optional().describe("Main task description"),
    objectives: z.array(z.string()).optional().describe("General objectives"),
    research_objectives: z
      .array(z.string())
      .optional()
      .describe("Specific research objectives"),
    priority_sources: z
      .array(z.string())
      .optional()
      .describe("Priority sources to consult"),
    methodology: z.string().optional().describe("Research methodology"),
    expected_output: z.string().optional().describe("Expected output format"),
    tools_available: z.array(z.string()).optional().describe("Available tools"),
    budget_constraints: z
      .string()
      .optional()
      .describe("Tool call budget limits"),
    central_question: z
      .string()
      .optional()
      .describe("Central research question"),
    context: z.string().optional().describe("Additional context"),
  })
  .catchall(z.any())
  .describe("Parsed structure of subagent prompt content");

// ============================================================================
// TOOL CALL SCHEMAS
// ============================================================================

/**
 * Core tool types available in the multi-agent system
 */
export const ToolNameSchema = z.enum([
  "run_blocking_subagent",
  "web_search",
  "web_fetch",
  "google_drive_search",
  "gmail_search",
  "gcal_search",
  "slack_search",
  "complete_task",
  "launch_extended_search_task",
]);

/**
 * Subagent creation tool - primary delegation mechanism
 * Used by Research Lead Agent to spawn specialized Research Subagents
 */
export const RunBlockingSubagentInputSchema = z.object({
  prompt: z
    .string()
    .min(100)
    .describe(
      "Detailed task description for the subagent with specific research objectives, expected output format, relevant background context, key questions to answer, suggested starting points and sources, specific tools to use, and scope boundaries"
    ),
  name: z
    .string()
    .min(1)
    .max(100)
    .describe(
      'Short descriptive name for the subagent (e.g., "Semiconductor_Crisis_Researcher")'
    ),
  priority: z
    .enum(["high", "medium", "low"])
    .optional()
    .describe("Task priority level for resource allocation"),
  dependencies: z
    .array(z.string())
    .optional()
    .describe("List of other task names this task depends on"),
});

/**
 * Web search tool for finding information snippets
 */
export const WebSearchInputSchema = z.object({
  query: z
    .string()
    .min(1)
    .max(200)
    .describe(
      "Search query - should be moderately broad, under 5 words for best results"
    ),
});

/**
 * Web fetch tool for retrieving complete webpage content
 * Critical for getting detailed information beyond search snippets
 */
export const WebFetchInputSchema = z.object({
  url: z.string().url().describe("URL to fetch complete content from"),
  context: z
    .string()
    .optional()
    .describe(
      "Optional context about what information to extract from this page"
    ),
});

/**
 * Google Drive search for internal documents
 */
export const GoogleDriveSearchInputSchema = z.object({
  semantic_query: z
    .string()
    .describe("Natural language description of what to find"),
  api_query: z
    .string()
    .describe("Structured search query using Google Drive search operators"),
  page_size: z
    .number()
    .optional()
    .describe("Number of results per page for pagination"),
});

/**
 * Task completion reporting
 */
export const CompleteTaskInputSchema = z.object({
  result: z
    .string()
    .min(100)
    .describe(
      "Comprehensive research report in Markdown format with all findings, facts, analysis and conclusions. Should be information-dense and well-structured."
    ),
});

/**
 * Gmail search tool input schema
 */
export const GmailSearchInputSchema = z.object({
  query: z.string().min(1).max(200).describe("Gmail search query"),
  context: z.string().optional().describe("Optional context for the search"),
});

/**
 * Google Calendar search tool input schema
 */
export const GcalSearchInputSchema = z.object({
  query: z.string().min(1).max(200).describe("Calendar search query"),
  context: z.string().optional().describe("Optional context for the search"),
});

/**
 * Slack search tool input schema
 */
export const SlackSearchInputSchema = z.object({
  query: z.string().min(1).max(200).describe("Slack search query"),
  context: z.string().optional().describe("Optional context for the search"),
});

/**
 * Launch extended search task tool input schema
 */
export const LaunchExtendedSearchTaskInputSchema = z.object({
  query: z.string().min(10).max(1000).describe("Extended search task query"),
  context: z.string().optional().describe("Optional context for the task"),
});

/**
 * Tool input union type
 */
export const ToolInputSchema = z.union([
  RunBlockingSubagentInputSchema,
  WebSearchInputSchema,
  WebFetchInputSchema,
  GoogleDriveSearchInputSchema,
  GmailSearchInputSchema,
  GcalSearchInputSchema,
  SlackSearchInputSchema,
  LaunchExtendedSearchTaskInputSchema,
  CompleteTaskInputSchema,
]);

/**
 * Rich content types for tool outputs
 */
export const RichContentItemSchema = z.object({
  title: z.string(),
  subtitles: z.array(z.string()).optional(),
  url: z.string().url().optional(),
  resource_type: z.string().nullable(),
  icon_url: z.string().url().optional(),
  source: z.string().nullable(),
});

export const RichContentSchema = z.object({
  type: z.literal("rich_content"),
  content: z.array(RichContentItemSchema),
});

/**
 * Tool output union type
 */
export const ToolOutputSchema = z.union([
  z.string(),
  RichContentSchema,
  z.null(),
]);

/**
 * Union type for parsed descriptions - allows tool-specific or generic parsing
 */
export const ParsedDescriptionUnionSchema = z.union([
  RunBlockingSubagentDescriptionSchema,
  WebSearchDescriptionSchema,
  ToolCallDescriptionSchema,
]);

/**
 * Complete tool call structure from research logs
 */
export const ToolCallSchema = z.object({
  tool_name: ToolNameSchema,
  tool_input: z.string().describe("JSON-stringified tool input parameters"),
  metadata: z
    .array(z.string())
    .describe("Associated URLs, file paths, or other metadata"),
  description: z
    .string()
    .describe(
      "Human-readable explanation. For subagents, this is often structured markdown with 'Summary' and 'Structured Analysis' sections"
    ),
  message: z.string().describe("Display message for the tool call"),
  integration_name: z
    .string()
    .optional()
    .describe(
      'Name of the integration being used (e.g., "Google Drive"). Empty for core tools'
    ),
  integration_icon_url: z
    .string()
    .url()
    .optional()
    .describe("Icon URL for the integration. Empty for core tools"),
  output: ToolOutputSchema.nullable(),
  is_error: z.boolean(),
  debug_output: z.string().nullable(),
  parsed_description: ParsedDescriptionUnionSchema.optional().describe(
    "Parsed structure of description when it contains rich markdown"
  ),
});

// ============================================================================
// RESEARCH PROCESS SCHEMAS
// ============================================================================

// Research process schemas are now defined above in the core agent type schemas section

// ============================================================================
// THINKING AND REASONING SCHEMAS
// ============================================================================

/**
 * Thinking block structure as found in research logs
 * Each block contains extended reasoning about the research process
 */
export const ThinkingBlockSchema = z.object({
  thinking: z
    .string()
    .describe(
      "Extended reasoning process, analysis, planning, or evaluation of results"
    ),
});

// Note: OODA loop is followed in agent behavior but not explicitly tracked as enum

// ============================================================================
// DATA STRUCTURE SCHEMAS
// ============================================================================

/**
 * Annotated snippet from research sessions
 */
export const AnnotatedSnippetSchema = z.object({
  title: z.string(),
  description: z.string(),
  tool_calls: z.array(ToolCallSchema),
  complete: z.boolean(),
  thinking_blocks: z.array(ThinkingBlockSchema).optional(),
});

/**
 * Agent instance as found in research logs
 */
export const AgentSchema = z.object({
  name: z.string().min(1).max(100),
  description: z
    .string()
    .min(10)
    .describe("Summary of findings/results achieved by this agent"),
  annotated_snippets: z.array(AnnotatedSnippetSchema),
  messages: z.array(z.string()).default([]),
  started_at: z.string().datetime(),
  completed_at: z.string().datetime().optional(),
  total_sources: z.number().min(0),
  total_actions: z.number().min(0),
  status: AgentStatusSchema.optional().describe(
    "Current agent status - available in HAR runtime data"
  ),
});

/**
 * Research session structure as found in JSON logs and used in implementation
 * Based on actual log structure analysis - many planning fields are optional
 * as they exist in HAR runtime data but not in final JSON export
 */
export const ResearchSessionSchema = z.object({
  // Core session identification (optional - not always persisted to JSON)
  session_id: z
    .string()
    .uuid()
    .optional()
    .describe("Unique identifier for the research session"),
  query: z
    .string()
    .optional()
    .describe("Original user query that initiated the research"),

  // Research planning data (optional - exists in HAR but not JSON export)
  query_type: QueryTypeSchema.optional().describe(
    "Classified query type determining research strategy"
  ),
  research_strategy: ResearchStrategySchema.optional().describe(
    "Generated research strategy and approach"
  ),
  current_phase: ResearchPhaseSchema.optional().describe(
    "Current phase of the research process"
  ),
  budget: ResearchBudgetSchema.optional().describe(
    "Research budget estimation"
  ),

  // Session state and results (always present in logs)
  agents: z.array(AgentSchema),
  status: z
    .enum(["completed", "running", "failed"])
    .describe("Overall session status"),
  total_actions: z.number().min(0),
  total_sources: z.number().min(0),

  // Timing and completion
  started_at: z.string().datetime(),
  completed_at: z.string().datetime().optional(),
  finished_at: z.string().datetime().optional(),

  // Content and error handling
  memory: z.string().optional(),
  final_report: z
    .string()
    .optional()
    .describe(
      "Final synthesized research report - extracted from complete_task tool calls"
    ),
  error: z.null().optional(),
});

// ============================================================================
// SIMPLIFIED SOURCE VALIDATION SCHEMAS
// ============================================================================

/**
 * Basic source quality indicators for validation
 * Note: Implementation currently produces raw Markdown reports without structured citations
 */
export const SourceQualitySchema = z.object({
  is_primary_source: z.boolean(),
  authority_level: z.enum(["high", "medium", "low"]),
  recency: z.enum(["current", "recent", "dated", "outdated"]),
  reliability_indicators: z.array(z.string()),
  potential_issues: z.array(z.string()).optional(),
});

/**
 * Source quality validation result from QualityValidator
 */
export const SourceQualityValidationResultSchema = z.object({
  quality_score: z
    .number()
    .min(1)
    .max(10)
    .describe("Overall quality score for the source"),
  issues: z.array(z.string()).describe("Identified quality issues"),
  recommendations: z
    .array(z.string())
    .describe("Recommendations for improvement"),
});

/**
 * Tool usage validation result from QualityValidator
 */
export const ToolUsageValidationResultSchema = z.object({
  efficiency_score: z
    .number()
    .min(1)
    .max(10)
    .describe("Tool usage efficiency score"),
  issues: z.array(z.string()).describe("Identified efficiency issues"),
  suggestions: z
    .array(z.string())
    .describe("Suggestions for better tool usage"),
});

// Note: CitationSchema and CitedTextSchema removed as implementation
// produces raw Markdown reports without structured citation data

// ============================================================================
// CONFIGURATION AND SETTINGS SCHEMAS
// ============================================================================

/**
 * Model configuration for different agent types
 */
export const ModelConfigSchema = z.object({
  lead_agent_model: z.string().default("claude-sonnet-4"),
  subagent_model: z.string().default("claude-sonnet-4"),
  citations_agent_model: z.string().default("claude-sonnet-4"),
  max_context_length: z.number().default(200000),
  temperature: z.number().min(0).max(2).default(0.3),
});

/**
 * System configuration for the multi-agent research system
 */
export const SystemConfigSchema = z.object({
  model_config: ModelConfigSchema,
  parallel_execution: z.boolean().default(true),
  max_parallel_subagents: z.number().min(1).max(20).default(10),
  enable_extended_thinking: z.boolean().default(true),
  enable_interleaved_thinking: z.boolean().default(true),
  quality_requirements: z.object({
    require_primary_sources: z.boolean().default(true),
    min_source_quality: z.enum(["low", "medium", "high"]).default("medium"),
    require_citations: z.boolean().default(true),
  }),
});

// ============================================================================
// MAIN EXPORT TYPES
// ============================================================================

/**
 * Complete system state
 */
export const MultiAgentResearchSystemSchema = z.object({
  config: SystemConfigSchema,
  current_session: ResearchSessionSchema.optional(),
  session_history: z.array(ResearchSessionSchema).default([]),
});

// Type exports for TypeScript usage
export type QueryType = z.infer<typeof QueryTypeSchema>;
export type ResearchStrategy = z.infer<typeof ResearchStrategySchema>;
export type ResearchBudget = z.infer<typeof ResearchBudgetSchema>;
export type ResearchPhase = z.infer<typeof ResearchPhaseSchema>;
export type SubagentTask = z.infer<typeof SubagentTaskSchema>;
export type AgentStatus = z.infer<typeof AgentStatusSchema>;
export type ToolName = z.infer<typeof ToolNameSchema>;
export type ToolCall = z.infer<typeof ToolCallSchema>;
export type ThinkingBlock = z.infer<typeof ThinkingBlockSchema>;
export type AnnotatedSnippet = z.infer<typeof AnnotatedSnippetSchema>;
export type Agent = z.infer<typeof AgentSchema>;
export type ResearchSession = z.infer<typeof ResearchSessionSchema>;
export type SourceQuality = z.infer<typeof SourceQualitySchema>;
export type SourceQualityValidationResult = z.infer<
  typeof SourceQualityValidationResultSchema
>;
export type ToolUsageValidationResult = z.infer<
  typeof ToolUsageValidationResultSchema
>;
export type SystemConfig = z.infer<typeof SystemConfigSchema>;
export type MultiAgentResearchSystem = z.infer<
  typeof MultiAgentResearchSystemSchema
>;

// Tool input types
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
export type LaunchExtendedSearchTaskInput = z.infer<
  typeof LaunchExtendedSearchTaskInputSchema
>;
export type CompleteTaskInput = z.infer<typeof CompleteTaskInputSchema>;

// Structured description types
export type StructuredAnalysis = z.infer<typeof StructuredAnalysisSchema>;
export type ToolCallDescription = z.infer<typeof ToolCallDescriptionSchema>;
export type SubagentPromptObject = z.infer<typeof SubagentPromptObjectSchema>;
export type ParsedSubagentPrompt = z.infer<typeof ParsedSubagentPromptSchema>;
export type RunBlockingSubagentDescription = z.infer<
  typeof RunBlockingSubagentDescriptionSchema
>;
export type WebSearchDescription = z.infer<typeof WebSearchDescriptionSchema>;
export type ParsedDescriptionUnion = z.infer<
  typeof ParsedDescriptionUnionSchema
>;

// Validation helper functions
export const validateToolInput = (toolName: ToolName, input: string) => {
  const parsed = JSON.parse(input);

  switch (toolName) {
    case "run_blocking_subagent":
      return RunBlockingSubagentInputSchema.parse(parsed);
    case "web_search":
      return WebSearchInputSchema.parse(parsed);
    case "web_fetch":
      return WebFetchInputSchema.parse(parsed);
    case "google_drive_search":
      return GoogleDriveSearchInputSchema.parse(parsed);
    case "gmail_search":
      return GmailSearchInputSchema.parse(parsed);
    case "gcal_search":
      return GcalSearchInputSchema.parse(parsed);
    case "slack_search":
      return SlackSearchInputSchema.parse(parsed);
    case "launch_extended_search_task":
      return LaunchExtendedSearchTaskInputSchema.parse(parsed);
    case "complete_task":
      return CompleteTaskInputSchema.parse(parsed);
    default:
      throw new Error(`Unknown tool name: ${toolName}`);
  }
};

export const createSubagentPrompt = (
  task: string,
  context: string,
  tools: ToolName[],
  budget: number,
  sources?: string[]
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
