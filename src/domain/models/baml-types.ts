/**
 * Effect Schema definitions for BAML-generated types
 *
 * These schemas provide runtime validation and type generation for data
 * coming from BAML function calls. They mirror the BAML type definitions
 * in baml_client/types.ts to ensure compatibility.
 *
 * @module domain/models/baml-types
 */

import { Schema } from "effect";

// ============================================================================
// TOOL CALL SCHEMA
// ============================================================================

/**
 * Tool call executed by a research agent
 * Mirrors baml_client/types.ts:ToolCall
 */
export class BamlToolCall extends Schema.Class<BamlToolCall>("BamlToolCall")({
  tool_name: Schema.String.pipe(
    Schema.minLength(1),
    Schema.annotations({
      description: "Name of the tool that was called",
    })
  ),
  tool_input: Schema.String.pipe(
    Schema.annotations({
      description: "JSON-stringified input parameters for the tool",
    })
  ),
  description: Schema.String.pipe(
    Schema.annotations({
      description: "Human-readable description of what the tool call does",
    })
  ),
  output: Schema.optional(
    Schema.NullOr(Schema.String).pipe(
      Schema.annotations({
        description: "Tool execution output (null if not yet executed)",
      })
    )
  ),
  is_error: Schema.Boolean.pipe(
    Schema.annotations({
      description: "Whether the tool call resulted in an error",
    })
  ),
  execution_time_ms: Schema.optional(
    Schema.NullOr(
      Schema.Number.pipe(
        Schema.nonNegative(),
        Schema.annotations({
          description: "Tool execution time in milliseconds",
        })
      )
    )
  ),
  source_quality_score: Schema.optional(
    Schema.NullOr(
      Schema.Number.pipe(
        Schema.between(0, 10),
        Schema.annotations({
          description: "Quality score of sources returned by this tool (0-10)",
        })
      )
    )
  ),
}) {}

// ============================================================================
// AGENT FINDING SCHEMA
// ============================================================================

/**
 * Agent execution status
 * Mirrors the BAML status literal
 */
export const BamlAgentStatus = Schema.Literal(
  "completed",
  "failed",
  "blocked",
  "partial"
);

export type BamlAgentStatus = Schema.Schema.Type<typeof BamlAgentStatus>;

/**
 * Results from a single subagent's research execution
 * Mirrors baml_client/types.ts:AgentFinding
 */
export class BamlAgentFinding extends Schema.Class<BamlAgentFinding>(
  "BamlAgentFinding"
)({
  agent_name: Schema.String.pipe(
    Schema.minLength(1),
    Schema.annotations({
      description: "Unique identifier/name for this agent",
    })
  ),
  task_name: Schema.String.pipe(
    Schema.minLength(1),
    Schema.annotations({
      description: "Name of the task this agent was executing",
    })
  ),
  status: BamlAgentStatus,
  sources_found: Schema.Number.pipe(
    Schema.int(),
    Schema.nonNegative(),
    Schema.annotations({
      description: "Number of sources discovered during research",
    })
  ),
  summary: Schema.String.pipe(
    Schema.minLength(1),
    Schema.annotations({
      description: "Summary of findings from this agent",
    })
  ),
  tool_calls: Schema.Array(BamlToolCall).pipe(
    Schema.annotations({
      description: "All tool calls made by this agent",
    })
  ),
  key_facts: Schema.Array(Schema.String).pipe(
    Schema.annotations({
      description: "Key facts extracted by this agent",
    })
  ),
  source_quality_notes: Schema.optional(
    Schema.NullOr(Schema.String).pipe(
      Schema.annotations({
        description: "Notes about the quality of sources found",
      })
    )
  ),
  methodology_used: Schema.String.pipe(
    Schema.annotations({
      description: "Description of the research methodology employed",
    })
  ),
  time_taken_minutes: Schema.optional(
    Schema.NullOr(
      Schema.Number.pipe(
        Schema.nonNegative(),
        Schema.annotations({
          description: "Total time taken by this agent in minutes",
        })
      )
    )
  ),
}) {}

// ============================================================================
// RESEARCH DECISION SCHEMA
// ============================================================================

/**
 * Complexity estimation for research queries
 */
export const BamlComplexity = Schema.Literal(
  "straightforward",
  "breadth_first",
  "depth_first",
  "high_complexity"
);

export type BamlComplexity = Schema.Schema.Type<typeof BamlComplexity>;

/**
 * Tool priority recommendation
 */
export const BamlToolPriority = Schema.Literal(
  "launch_extended_search_task",
  "web_search",
  "none"
);

export type BamlToolPriority = Schema.Schema.Type<typeof BamlToolPriority>;

/**
 * Decision output from General Assistant about whether research is needed
 * Mirrors baml_client/types.ts:ResearchDecision
 */
export class BamlResearchDecision extends Schema.Class<BamlResearchDecision>(
  "BamlResearchDecision"
)({
  needs_research: Schema.Boolean.pipe(
    Schema.annotations({
      description: "Whether full multi-agent research is needed",
    })
  ),
  reasoning: Schema.String.pipe(
    Schema.minLength(1),
    Schema.annotations({
      description: "Explanation for the decision",
    })
  ),
  suggested_clarifications: Schema.Array(Schema.String).pipe(
    Schema.annotations({
      description: "Questions to ask user for clarification (if needed)",
    })
  ),
  estimated_complexity: BamlComplexity,
  recommended_approach: Schema.NullOr(Schema.String).pipe(
    Schema.annotations({
      description: "Suggested research approach",
    })
  ),
  tool_priority: BamlToolPriority,
  requires_clarification: Schema.Boolean.pipe(
    Schema.annotations({
      description: "Whether user clarification is required before proceeding",
    })
  ),
  research_command: Schema.NullOr(Schema.String).pipe(
    Schema.annotations({
      description: "Refined research command if needs_research is true",
    })
  ),
}) {}

// ============================================================================
// RESEARCH STRATEGY SCHEMA
// ============================================================================

/**
 * Research strategy generated by the Research Lead Agent
 * Mirrors baml_client/types.ts:ResearchStrategy
 */
export class BamlResearchStrategy extends Schema.Class<BamlResearchStrategy>(
  "BamlResearchStrategy"
)({
  query_type: BamlComplexity,
  approach: Schema.String.pipe(
    Schema.minLength(1),
    Schema.annotations({
      description:
        "Strategic approach description (e.g., 'single_focused_investigation')",
    })
  ),
  subagent_count: Schema.Number.pipe(
    Schema.int(),
    Schema.between(1, 20),
    Schema.annotations({
      description: "Number of subagents to deploy for this research",
    })
  ),
  methodology: Schema.String.pipe(
    Schema.minLength(1),
    Schema.annotations({
      description:
        "Research methodology description (e.g., 'divide_and_conquer')",
    })
  ),
  estimated_time_minutes: Schema.Number.pipe(
    Schema.int(),
    Schema.positive(),
    Schema.annotations({
      description: "Estimated total time for research completion",
    })
  ),
  total_tool_calls: Schema.Number.pipe(
    Schema.int(),
    Schema.positive(),
    Schema.annotations({
      description: "Expected total number of tool calls across all agents",
    })
  ),
  expected_sources: Schema.Number.pipe(
    Schema.int(),
    Schema.positive(),
    Schema.annotations({
      description: "Expected number of sources to be discovered",
    })
  ),
}) {}

// ============================================================================
// STRUCTURAL SCHEMAS (for ResearchSession storage)
// ============================================================================

/**
 * Structural schemas for storing BAML data in ResearchSession
 * These accept plain objects and perform validation, unlike the Class schemas
 * which create branded instances.
 */

export const BamlResearchDecisionStruct = Schema.Struct({
  needs_research: Schema.Boolean,
  reasoning: Schema.String.pipe(Schema.minLength(1)),
  suggested_clarifications: Schema.Array(Schema.String),
  estimated_complexity: BamlComplexity,
  recommended_approach: Schema.NullOr(Schema.String),
  tool_priority: BamlToolPriority,
  requires_clarification: Schema.Boolean,
  research_command: Schema.NullOr(Schema.String),
});

export const BamlResearchStrategyStruct = Schema.Struct({
  query_type: BamlComplexity,
  approach: Schema.String.pipe(Schema.minLength(1)),
  subagent_count: Schema.Number.pipe(Schema.int(), Schema.between(1, 20)),
  methodology: Schema.String.pipe(Schema.minLength(1)),
  estimated_time_minutes: Schema.Number.pipe(Schema.int(), Schema.positive()),
  total_tool_calls: Schema.Number.pipe(Schema.int(), Schema.positive()),
  expected_sources: Schema.Number.pipe(Schema.int(), Schema.positive()),
});

export const BamlToolCallStruct = Schema.Struct({
  tool_name: Schema.String.pipe(Schema.minLength(1)),
  tool_input: Schema.String,
  description: Schema.String,
  output: Schema.optional(Schema.NullOr(Schema.String)),
  is_error: Schema.Boolean,
  execution_time_ms: Schema.optional(
    Schema.NullOr(Schema.Number.pipe(Schema.nonNegative()))
  ),
  source_quality_score: Schema.optional(
    Schema.NullOr(Schema.Number.pipe(Schema.between(0, 10)))
  ),
});

export const BamlAgentFindingStruct = Schema.Struct({
  agent_name: Schema.String.pipe(Schema.minLength(1)),
  task_name: Schema.String.pipe(Schema.minLength(1)),
  status: BamlAgentStatus,
  sources_found: Schema.Number.pipe(Schema.int(), Schema.nonNegative()),
  summary: Schema.String.pipe(Schema.minLength(1)),
  tool_calls: Schema.Array(BamlToolCallStruct),
  key_facts: Schema.Array(Schema.String),
  source_quality_notes: Schema.optional(Schema.NullOr(Schema.String)),
  methodology_used: Schema.String,
  time_taken_minutes: Schema.optional(
    Schema.NullOr(Schema.Number.pipe(Schema.nonNegative()))
  ),
});

// ============================================================================
// TYPE EXPORTS
// ============================================================================

/**
 * Re-export types for convenience
 * These match the BAML-generated types but are Effect-validated
 */
export type BamlToolCallType = typeof BamlToolCall.Type;
export type BamlAgentFindingType = typeof BamlAgentFinding.Type;
export type BamlResearchDecisionType = typeof BamlResearchDecision.Type;
export type BamlResearchStrategyType = typeof BamlResearchStrategy.Type;

// ============================================================================
// CONVERSION HELPERS
// ============================================================================

/**
 * Convert raw BAML types to Effect schema types with validation
 *
 * These functions safely convert BAML-generated types to our validated
 * Effect schema types, throwing ParseError if validation fails.
 * Use at boundaries where BAML outputs enter the domain.
 */

import type {
  AgentFinding as RawAgentFinding,
  ResearchDecision as RawResearchDecision,
  ResearchStrategy as RawResearchStrategy,
} from "../../../baml_client/types.js";

/**
 * Convert raw BAML AgentFinding to validated Effect schema type
 * Performs runtime validation to ensure data integrity
 * @throws ParseError if validation fails
 */
export const validateAgentFinding = (
  raw: RawAgentFinding
): BamlAgentFinding => {
  // Use the schema's decode method with unknown cast for structural compatibility
  const decoded = Schema.decodeUnknownSync(BamlAgentFinding)(raw as unknown);
  return decoded;
};

/**
 * Convert array of raw BAML AgentFindings
 * @throws ParseError if any validation fails
 */
export const validateAgentFindings = (
  raw: ReadonlyArray<RawAgentFinding>
): ReadonlyArray<BamlAgentFinding> => {
  return raw.map(validateAgentFinding);
};

/**
 * Convert raw BAML ResearchStrategy to validated Effect schema type
 * @throws ParseError if validation fails
 */
export const validateResearchStrategy = (
  raw: RawResearchStrategy
): BamlResearchStrategy => {
  return Schema.decodeUnknownSync(BamlResearchStrategy)(raw as unknown);
};

/**
 * Convert raw BAML ResearchDecision to validated Effect schema type
 * @throws ParseError if validation fails
 */
export const validateResearchDecision = (
  raw: RawResearchDecision
): BamlResearchDecision => {
  return Schema.decodeUnknownSync(BamlResearchDecision)(raw as unknown);
};
