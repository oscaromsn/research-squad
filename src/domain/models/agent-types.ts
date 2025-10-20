import { Schema } from "effect";

// ============================================================================
// CORE AGENT TYPE SCHEMAS (Effect Schema Migration from Zod)
// ============================================================================

/**
 * Query complexity classification determines subagent count and strategy:
 * - Straightforward: Single-focus queries (1 subagent)
 * - BreadthFirst: Independent subtasks (2-5 subagents)
 * - DepthFirst: Multiple perspectives on same topic (3-5 subagents)
 * - HighComplexity: Major investigations (5-20 subagents)
 */
export const QueryType = Schema.Literal(
  "straightforward",
  "breadth_first",
  "depth_first",
  "high_complexity"
);

export type QueryType = Schema.Schema.Type<typeof QueryType>;

/**
 * Research budget estimation based on query complexity
 * Used for resource planning and preventing infinite loops
 */
export class ResearchBudget extends Schema.Class<ResearchBudget>(
  "ResearchBudget"
)({
  total_tool_calls: Schema.Number.pipe(
    Schema.int(),
    Schema.positive(),
    Schema.annotations({
      description: "Total expected tool calls across all subagents",
    })
  ),
  expected_sources: Schema.Number.pipe(
    Schema.int(),
    Schema.positive(),
    Schema.annotations({
      description: "Expected number of sources to be found",
    })
  ),
  estimated_time_minutes: Schema.Number.pipe(
    Schema.int(),
    Schema.positive(),
    Schema.annotations({
      description: "Estimated time for completion in minutes",
    })
  ),
}) {}

/**
 * Research strategy generated based on query analysis
 * Defines the overall approach and resource allocation
 */
export class ResearchStrategy extends Schema.Class<ResearchStrategy>(
  "ResearchStrategy"
)({
  type: QueryType,
  approach: Schema.String.pipe(
    Schema.annotations({
      description:
        "Strategic approach (e.g., 'single_focused_investigation', 'parallel_independent_tasks')",
    })
  ),
  subagent_count: Schema.Number.pipe(
    Schema.int(),
    Schema.between(1, 20),
    Schema.annotations({
      description: "Number of subagents to deploy",
    })
  ),
  methodology: Schema.String.pipe(
    Schema.annotations({
      description:
        "Research methodology (e.g., 'direct_fact_finding', 'divide_and_conquer')",
    })
  ),
}) {}

/**
 * Research phases throughout the session lifecycle
 * Tracks progress through the multi-agent research process
 */
export const ResearchPhase = Schema.Literal(
  "assessment_and_breakdown",
  "subagent_task_generation",
  "execution",
  "synthesis_and_reporting",
  "citation_enhancement"
);

export type ResearchPhase = Schema.Schema.Type<typeof ResearchPhase>;

/**
 * Task priority levels
 */
export const TaskPriority = Schema.Literal("high", "medium", "low");

export type TaskPriority = Schema.Schema.Type<typeof TaskPriority>;

/**
 * Subagent task definition for delegation
 * Used by Research Lead Agent to spawn specialized Research Subagents
 */
export class SubagentTask extends Schema.Class<SubagentTask>("SubagentTask")({
  name: Schema.String.pipe(
    Schema.minLength(1),
    Schema.maxLength(100),
    Schema.annotations({
      description: "Descriptive name for the subagent task",
    })
  ),
  prompt: Schema.String.pipe(
    Schema.minLength(100),
    Schema.annotations({
      description: "Detailed task description and context for the subagent",
    })
  ),
  priority: TaskPriority.pipe(
    Schema.annotations({
      description: "Task priority level",
    })
  ),
  dependencies: Schema.Array(Schema.String).pipe(
    Schema.annotations({
      description: "List of other task names this task depends on",
    })
  ),
}) {}

/**
 * Agent status tracking throughout research lifecycle
 * These statuses are found in HAR files during execution
 */
export const AgentStatus = Schema.Literal(
  "planning",
  "searching",
  "creating_artifact",
  "initiating_agents",
  "completed",
  "failed",
  "blocked"
);

export type AgentStatus = Schema.Schema.Type<typeof AgentStatus>;

// ============================================================================
// TOOL CALL SCHEMAS
// ============================================================================

/**
 * Core tool types available in the multi-agent system
 */
export const ToolName = Schema.Literal(
  "run_blocking_subagent",
  "web_search",
  "web_fetch",
  "google_drive_search",
  "gmail_search",
  "gcal_search",
  "slack_search",
  "complete_task",
  "launch_extended_search_task"
);

export type ToolName = Schema.Schema.Type<typeof ToolName>;

/**
 * Rich content item for tool outputs
 */
export class RichContentItem extends Schema.Class<RichContentItem>(
  "RichContentItem"
)({
  title: Schema.String,
  subtitles: Schema.optional(Schema.Array(Schema.String)),
  url: Schema.optional(Schema.String.pipe(Schema.pattern(/^https?:\/\/.+/))),
  resource_type: Schema.NullOr(Schema.String),
  icon_url: Schema.optional(
    Schema.String.pipe(Schema.pattern(/^https?:\/\/.+/))
  ),
  source: Schema.NullOr(Schema.String),
}) {}

/**
 * Rich content structure for tool outputs
 */
export class RichContent extends Schema.Class<RichContent>("RichContent")({
  type: Schema.Literal("rich_content"),
  content: Schema.Array(RichContentItem),
}) {}

/**
 * Tool output union type - can be string, rich content, or null
 */
export const ToolOutput = Schema.Union(Schema.String, RichContent, Schema.Null);

export type ToolOutput = Schema.Schema.Type<typeof ToolOutput>;

/**
 * Complete tool call structure from research logs
 */
export class ToolCall extends Schema.Class<ToolCall>("ToolCall")({
  tool_name: ToolName,
  tool_input: Schema.String.pipe(
    Schema.annotations({
      description: "JSON-stringified tool input parameters",
    })
  ),
  metadata: Schema.Array(Schema.String).pipe(
    Schema.annotations({
      description: "Associated URLs, file paths, or other metadata",
    })
  ),
  description: Schema.String.pipe(
    Schema.annotations({
      description:
        "Human-readable explanation. For subagents, this is often structured markdown with 'Summary' and 'Structured Analysis' sections",
    })
  ),
  message: Schema.String.pipe(
    Schema.annotations({
      description: "Display message for the tool call",
    })
  ),
  integration_name: Schema.optional(
    Schema.String.pipe(
      Schema.annotations({
        description:
          'Name of the integration being used (e.g., "Google Drive"). Empty for core tools',
      })
    )
  ),
  integration_icon_url: Schema.optional(
    Schema.String.pipe(
      Schema.pattern(/^https?:\/\/.+/),
      Schema.annotations({
        description: "Icon URL for the integration. Empty for core tools",
      })
    )
  ),
  output: Schema.NullOr(ToolOutput),
  is_error: Schema.Boolean,
  debug_output: Schema.NullOr(Schema.String),
}) {}

// ============================================================================
// THINKING AND REASONING SCHEMAS
// ============================================================================

/**
 * Thinking block structure as found in research logs
 * Each block contains extended reasoning about the research process
 */
export class ThinkingBlock extends Schema.Class<ThinkingBlock>("ThinkingBlock")(
  {
    thinking: Schema.String.pipe(
      Schema.annotations({
        description:
          "Extended reasoning process, analysis, planning, or evaluation of results",
      })
    ),
  }
) {}

/**
 * Annotated snippet from research sessions
 */
export class AnnotatedSnippet extends Schema.Class<AnnotatedSnippet>(
  "AnnotatedSnippet"
)({
  title: Schema.String,
  description: Schema.String,
  tool_calls: Schema.Array(ToolCall),
  complete: Schema.Boolean,
  thinking_blocks: Schema.optional(Schema.Array(ThinkingBlock)),
}) {}

/**
 * Agent instance as found in research logs
 */
export class Agent extends Schema.Class<Agent>("Agent")({
  name: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(100)),
  description: Schema.String.pipe(
    Schema.minLength(10),
    Schema.annotations({
      description: "Summary of findings/results achieved by this agent",
    })
  ),
  annotated_snippets: Schema.Array(AnnotatedSnippet),
  messages: Schema.Array(Schema.String),
  started_at: Schema.DateTimeUtc,
  completed_at: Schema.optional(Schema.DateTimeUtc),
  total_sources: Schema.Number.pipe(Schema.int(), Schema.nonNegative()),
  total_actions: Schema.Number.pipe(Schema.int(), Schema.nonNegative()),
  status: Schema.optional(
    AgentStatus.pipe(
      Schema.annotations({
        description: "Current agent status - available in HAR runtime data",
      })
    )
  ),
}) {}

// ============================================================================
// SOURCE VALIDATION SCHEMAS
// ============================================================================

/**
 * Source quality indicators for validation
 */
export const SourceRecency = Schema.Literal(
  "current",
  "recent",
  "dated",
  "outdated"
);

export type SourceRecency = Schema.Schema.Type<typeof SourceRecency>;

export const AuthorityLevel = Schema.Literal("high", "medium", "low");

export type AuthorityLevel = Schema.Schema.Type<typeof AuthorityLevel>;

/**
 * Basic source quality indicators for validation
 */
export class SourceQuality extends Schema.Class<SourceQuality>("SourceQuality")(
  {
    is_primary_source: Schema.Boolean,
    authority_level: AuthorityLevel,
    recency: SourceRecency,
    reliability_indicators: Schema.Array(Schema.String),
    potential_issues: Schema.optional(Schema.Array(Schema.String)),
  }
) {}

/**
 * Source quality validation result from QualityValidator
 */
export class SourceQualityValidationResult extends Schema.Class<SourceQualityValidationResult>(
  "SourceQualityValidationResult"
)({
  quality_score: Schema.Number.pipe(
    Schema.between(1, 10),
    Schema.annotations({
      description: "Overall quality score for the source",
    })
  ),
  issues: Schema.Array(Schema.String).pipe(
    Schema.annotations({
      description: "Identified quality issues",
    })
  ),
  recommendations: Schema.Array(Schema.String).pipe(
    Schema.annotations({
      description: "Recommendations for improvement",
    })
  ),
}) {}

/**
 * Tool usage validation result from QualityValidator
 */
export class ToolUsageValidationResult extends Schema.Class<ToolUsageValidationResult>(
  "ToolUsageValidationResult"
)({
  efficiency_score: Schema.Number.pipe(
    Schema.between(1, 10),
    Schema.annotations({
      description: "Tool usage efficiency score",
    })
  ),
  issues: Schema.Array(Schema.String).pipe(
    Schema.annotations({
      description: "Identified efficiency issues",
    })
  ),
  suggestions: Schema.Array(Schema.String).pipe(
    Schema.annotations({
      description: "Suggestions for better tool usage",
    })
  ),
}) {}

// ============================================================================
// CONFIGURATION AND SETTINGS SCHEMAS
// ============================================================================

/**
 * Model configuration for different agent types
 * Defaults are handled in service construction
 */
export class ModelConfig extends Schema.Class<ModelConfig>("ModelConfig")({
  lead_agent_model: Schema.String,
  subagent_model: Schema.String,
  citations_agent_model: Schema.String,
  max_context_length: Schema.Number.pipe(Schema.int(), Schema.positive()),
  temperature: Schema.Number.pipe(Schema.between(0, 2)),
}) {}

/**
 * Quality requirements configuration
 */
export class QualityRequirements extends Schema.Class<QualityRequirements>(
  "QualityRequirements"
)({
  require_primary_sources: Schema.Boolean,
  min_source_quality: Schema.Literal("low", "medium", "high"),
  require_citations: Schema.Boolean,
}) {}

/**
 * System configuration for the multi-agent research system
 */
export class SystemConfig extends Schema.Class<SystemConfig>("SystemConfig")({
  model_config: ModelConfig,
  parallel_execution: Schema.Boolean,
  max_parallel_subagents: Schema.Number.pipe(
    Schema.int(),
    Schema.between(1, 20)
  ),
  enable_extended_thinking: Schema.Boolean,
  enable_interleaved_thinking: Schema.Boolean,
  quality_requirements: QualityRequirements,
}) {}

// ============================================================================
// STRUCTURED DESCRIPTION SCHEMAS
// ============================================================================

/**
 * Structured analysis section found in tool call descriptions
 * Captures the rich metadata embedded in description markdown
 */
export class StructuredAnalysis extends Schema.Class<StructuredAnalysis>(
  "StructuredAnalysis"
)({
  task_type: Schema.optional(Schema.String),
  time_period: Schema.optional(Schema.String),
  geographic_focus: Schema.optional(Schema.String),
  research_objectives: Schema.optional(Schema.Array(Schema.String)),
  key_methodology: Schema.optional(Schema.Array(Schema.String)),
  target_sources: Schema.optional(Schema.Array(Schema.String)),
  central_question: Schema.optional(Schema.String),
  agent_role: Schema.optional(Schema.String),
  scope_boundaries: Schema.optional(Schema.Array(Schema.String)),
}) {}

/**
 * Parsed structure of tool call descriptions that contain rich markdown
 * Used for run_blocking_subagent and other complex tool calls
 */
export class ToolCallDescription extends Schema.Class<ToolCallDescription>(
  "ToolCallDescription"
)({
  summary: Schema.String.pipe(
    Schema.annotations({
      description: "Summary section of the description",
    })
  ),
  structured_analysis: Schema.optional(StructuredAnalysis),
  raw_description: Schema.String.pipe(
    Schema.annotations({
      description: "Original raw description text",
    })
  ),
}) {}

/**
 * Agent profile information in subagent descriptions
 */
export class AgentProfile extends Schema.Class<AgentProfile>("AgentProfile")({
  role: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  agent: Schema.optional(Schema.String),
}) {}

/**
 * Structured analysis for subagent descriptions
 */
export class SubagentStructuredAnalysis extends Schema.Class<SubagentStructuredAnalysis>(
  "SubagentStructuredAnalysis"
)({
  agent_profile: Schema.optional(AgentProfile),
  task_type: Schema.optional(Schema.String),
  research_objectives: Schema.optional(Schema.Array(Schema.String)),
  primary_sources: Schema.optional(Schema.Array(Schema.String)),
  methodology: Schema.optional(Schema.String),
  research_targets: Schema.optional(Schema.Array(Schema.String)),
  research_framework: Schema.optional(Schema.String),
  expected_output: Schema.optional(Schema.String),
  agent_configuration: Schema.optional(Schema.Unknown),
}) {}

/**
 * Key elements in subagent descriptions
 */
export class SubagentKeyElements extends Schema.Class<SubagentKeyElements>(
  "SubagentKeyElements"
)({
  agent_name: Schema.optional(Schema.String),
  task_type: Schema.optional(Schema.String),
  research_objectives: Schema.optional(Schema.Array(Schema.String)),
  primary_sources: Schema.optional(Schema.Array(Schema.String)),
  context: Schema.optional(Schema.String),
}) {}

/**
 * Specific description schema for run_blocking_subagent tool calls
 * Captures the rich structured markdown consistently found in subagent descriptions
 */
export class RunBlockingSubagentDescription extends Schema.Class<RunBlockingSubagentDescription>(
  "RunBlockingSubagentDescription"
)({
  summary: Schema.String,
  structured_analysis: Schema.optional(SubagentStructuredAnalysis),
  key_elements: Schema.optional(SubagentKeyElements),
  content_analysis: Schema.optional(Schema.Unknown),
}) {}

/**
 * Content analysis for web search descriptions
 */
export class WebSearchContentAnalysis extends Schema.Class<WebSearchContentAnalysis>(
  "WebSearchContentAnalysis"
)({
  tool_used: Schema.optional(Schema.String),
  query_focus: Schema.optional(Schema.String),
  research_context: Schema.optional(Schema.String),
  search_intent: Schema.optional(Schema.String),
  time_period: Schema.optional(Schema.String),
  geographic_scope: Schema.optional(Schema.String),
  key_elements: Schema.optional(Schema.Array(Schema.String)),
}) {}

/**
 * Alternative analysis format for web search
 */
export class WebSearchAnalysis extends Schema.Class<WebSearchAnalysis>(
  "WebSearchAnalysis"
)({
  tool_used: Schema.optional(Schema.String),
  query_focus: Schema.optional(Schema.String),
  subject_area: Schema.optional(Schema.String),
  research_intent: Schema.optional(Schema.String),
}) {}

/**
 * Specific description schema for web_search tool calls
 * Captures the analysis and annotations found in search descriptions
 */
export class WebSearchDescription extends Schema.Class<WebSearchDescription>(
  "WebSearchDescription"
)({
  summary: Schema.String,
  content_analysis: Schema.optional(WebSearchContentAnalysis),
  analysis: Schema.optional(WebSearchAnalysis),
  structured_annotations: Schema.optional(Schema.Unknown),
}) {}

/**
 * Union type for parsed descriptions - allows tool-specific or generic parsing
 */
export const ParsedDescriptionUnion = Schema.Union(
  RunBlockingSubagentDescription,
  WebSearchDescription,
  ToolCallDescription
);

export type ParsedDescriptionUnion = Schema.Schema.Type<
  typeof ParsedDescriptionUnion
>;

/**
 * Internal structure of subagent prompts for documentation
 * This represents the template used to generate the actual prompt string
 */
export class SubagentPromptObject extends Schema.Class<SubagentPromptObject>(
  "SubagentPromptObject"
)({
  task: Schema.String,
  context: Schema.String,
  specific_objectives: Schema.optional(Schema.Array(Schema.String)),
  priority_sources: Schema.optional(Schema.Array(Schema.String)),
  central_question: Schema.optional(Schema.String),
  methodological_approach: Schema.optional(Schema.String),
  scope_boundaries: Schema.optional(Schema.Array(Schema.String)),
  expected_output: Schema.optional(Schema.String),
  tools_available: Schema.optional(Schema.Array(Schema.String)),
  budget_constraints: Schema.optional(Schema.String),
}) {}

/**
 * Schema for parsing subagent prompts from the actual string content
 * This schema is used to extract structured data from the prompt strings in logs
 */
export class ParsedSubagentPrompt extends Schema.Class<ParsedSubagentPrompt>(
  "ParsedSubagentPrompt"
)({
  task: Schema.optional(Schema.String),
  objectives: Schema.optional(Schema.Array(Schema.String)),
  research_objectives: Schema.optional(Schema.Array(Schema.String)),
  priority_sources: Schema.optional(Schema.Array(Schema.String)),
  methodology: Schema.optional(Schema.String),
  expected_output: Schema.optional(Schema.String),
  tools_available: Schema.optional(Schema.Array(Schema.String)),
  budget_constraints: Schema.optional(Schema.String),
  central_question: Schema.optional(Schema.String),
  context: Schema.optional(Schema.String),
}) {}

// ============================================================================
// RESEARCH SESSION AND SYSTEM SCHEMAS
// ============================================================================

/**
 * Session status enum
 */
export const SessionStatus = Schema.Literal("completed", "running", "failed");

export type SessionStatus = Schema.Schema.Type<typeof SessionStatus>;

/**
 * Research session structure as found in JSON logs and used in implementation
 * Based on actual log structure analysis - many planning fields are optional
 * as they exist in HAR runtime data but not in final JSON export
 */
export class ResearchSession extends Schema.Class<ResearchSession>(
  "ResearchSession"
)({
  // Core session identification (optional - not always persisted to JSON)
  session_id: Schema.optional(Schema.UUID),
  query: Schema.optional(Schema.String),

  // Research planning data (optional - exists in HAR but not JSON export)
  query_type: Schema.optional(QueryType),
  research_strategy: Schema.optional(ResearchStrategy),
  current_phase: Schema.optional(ResearchPhase),
  budget: Schema.optional(ResearchBudget),

  // Session state and results (always present in logs)
  agents: Schema.Array(Agent),
  status: SessionStatus,
  total_actions: Schema.Number.pipe(Schema.int(), Schema.nonNegative()),
  total_sources: Schema.Number.pipe(Schema.int(), Schema.nonNegative()),

  // Timing and completion
  started_at: Schema.DateTimeUtc,
  completed_at: Schema.optional(Schema.DateTimeUtc),
  finished_at: Schema.optional(Schema.DateTimeUtc),

  // Content and error handling
  memory: Schema.optional(Schema.String),
  final_report: Schema.optional(
    Schema.String.pipe(
      Schema.annotations({
        description:
          "Final synthesized research report - extracted from complete_task tool calls",
      })
    )
  ),
  error: Schema.optional(Schema.Null),
}) {}

/**
 * Complete system state
 */
export class MultiAgentResearchSystem extends Schema.Class<MultiAgentResearchSystem>(
  "MultiAgentResearchSystem"
)({
  config: SystemConfig,
  current_session: Schema.optional(ResearchSession),
  session_history: Schema.Array(ResearchSession),
}) {}
