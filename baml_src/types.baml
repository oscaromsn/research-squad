// Core BAML type definitions for the multi-agent research system
// These types define the data structures used throughout the research process

// ============================================================================
// RESEARCH QUERY AND STRATEGY TYPES
// ============================================================================

class ResearchQuery {
  text string @description("The original user query text")
  complexity "straightforward" | "breadth_first" | "depth_first" | "high_complexity" @description("Query complexity classification")
  context string? @description("Additional context provided by user")
  user_intent string @description("Inferred user intent and expectations")
  temporal_constraints string? @description("Time period or temporal requirements")
  geographic_focus string? @description("Geographic area of focus if relevant")
}

class ResearchStrategy {
  query_type "straightforward" | "breadth_first" | "depth_first" | "high_complexity" @description("Type of query determining research approach")
  approach string @description("Strategic approach like 'parallel_independent_tasks' or 'multiple_perspectives'")
  subagent_count int @description("Number of subagents to deploy (1-20)")
  methodology string @description("Research methodology like 'divide_and_conquer' or 'direct_fact_finding'")
  estimated_time_minutes int @description("Estimated completion time in minutes")
  total_tool_calls int @description("Expected total tool calls across all subagents")
  expected_sources int @description("Expected number of sources to be found")
}

class ResearchBudget {
  total_tool_calls int @description("Total expected tool calls across all subagents")
  expected_sources int @description("Expected number of sources to be found")
  estimated_time_minutes int @description("Estimated time for completion in minutes")
  per_subagent_budget int @description("Tool call budget per subagent")
}

// ============================================================================
// SUBAGENT TASK DEFINITIONS
// ============================================================================

class SubagentTask {
  name string @description("Descriptive name for the subagent task")
  prompt string @description("Detailed task description with objectives, context, and scope")
  priority "high" | "medium" | "low" @description("Task priority level for resource allocation")
  dependencies string[] @description("List of other task names this task depends on")
  budget_constraints string @description("Tool call budget limits and efficiency guidelines")
  expected_output string @description("Expected output format and content type")
  suggested_tools string[] @description("Recommended tools for this specific task")
  scope_boundaries string[] @description("Clear boundaries to prevent research drift")
  key_questions string[] @description("Specific questions this subagent should answer")
  methodology_approach string @description("Specific research approach for this task")
}

// ============================================================================
// TOOL CALL AND EXECUTION TRACKING
// ============================================================================

class ToolCall {
  tool_name string @description("Name of the tool being called")
  tool_input string @description("JSON-stringified tool input parameters")
  description string @description("Human-readable explanation of what this tool call accomplishes")
  output string? @description("Tool output result")
  is_error bool @description("Whether this tool call resulted in an error")
  execution_time_ms int? @description("Time taken to execute this tool call")
  source_quality_score int? @description("Quality score of sources found (1-10)")
}

class AgentFinding {
  agent_name string @description("Name of the subagent that produced these findings")
  task_name string @description("Name of the task this agent was assigned")
  status "completed" | "failed" | "blocked" | "partial" @description("Final status of the agent's execution")
  sources_found int @description("Number of sources consulted by this agent")
  summary string @description("Dense summary of key findings and discoveries")
  tool_calls ToolCall[] @description("All tool calls executed by this agent")
  key_facts string[] @description("Specific facts, numbers, dates, and data points discovered")
  source_quality_notes string? @description("Notes about source quality issues or concerns")
  methodology_used string @description("Research methodology actually followed by the agent")
  time_taken_minutes int? @description("Actual time taken to complete the task")
}

// ============================================================================
// RESEARCH SESSION STATE
// ============================================================================

class ResearchSession {
  session_id string @description("Unique identifier for this research session")
  query string @description("Original user query that initiated the research")
  strategy ResearchStrategy @description("Research strategy that was developed and executed")
  agents AgentFinding[] @description("Results from all subagents involved in the research")
  final_report string? @description("Final synthesized research report")
  status "completed" | "running" | "failed" | "planning" @description("Overall session status")
  started_at string @description("ISO timestamp when research session began")
  completed_at string? @description("ISO timestamp when research session completed")
  total_sources int @description("Total number of sources found across all agents")
  total_tool_calls int @description("Total number of tool calls executed")
  quality_score int? @description("Overall quality assessment of the research (1-10)")
}

// ============================================================================
// SOURCE QUALITY AND VALIDATION
// ============================================================================

class Source {
  title string @description("Title of the source")
  url string @description("URL of the source")
  quality_score int @description("Quality rating from 1-10")
  source_type string @description("Type of source (academic, news, official, blog, etc.)")
  recency "current" | "recent" | "dated" | "outdated" @description("How recent/current the source is")
  authority_level "high" | "medium" | "low" @description("Authority level of the source")
  is_primary_source bool @description("Whether this is a primary source")
  potential_issues string[] @description("Any identified quality issues or concerns")
  found_by_agent string @description("Which agent discovered this source")
}

class SourceQualityValidation {
  quality_score int @description("Overall quality score for the source (1-10)")
  issues string[] @description("Identified quality issues")
  recommendations string[] @description("Recommendations for improvement")
  reliability_indicators string[] @description("Positive indicators of source reliability")
}

// ============================================================================
// AGENT STATUS AND COORDINATION
// ============================================================================

class AgentStatus {
  agent_name string @description("Name of the agent")
  current_phase "planning" | "searching" | "analyzing" | "reporting" | "completed" | "failed" @description("Current phase of agent execution")
  progress_percentage int @description("Estimated progress percentage (0-100)")
  current_action string @description("Description of current action being performed")
  tools_used string[] @description("List of tools used so far")
  sources_found int @description("Number of sources found so far")
  estimated_completion_minutes int? @description("Estimated minutes until completion")
}

// ============================================================================
// RESEARCH DECISIONS AND PLANNING
// ============================================================================

class ResearchDecision {
  needs_research bool @description("Whether the query requires the full research system")
  reasoning string @description("Explanation of why research is or isn't needed")
  suggested_clarifications string[] @description("Optional clarifying questions to ask the user")
  estimated_complexity "straightforward" | "breadth_first" | "depth_first" | "high_complexity" @description("Initial complexity estimate")
  recommended_approach string? @description("Recommended research approach if research is needed")
  tool_priority "launch_extended_search_task" | "web_search" | "none" @description("Which tool should be used - default is launch_extended_search_task")
  requires_clarification bool @description("Whether to ask clarifying questions before proceeding")
  research_command string? @description("Full command to pass to launch_extended_search_task with all context")
}

class ClarificationRequest {
  questions string[] @description("Specific clarifying questions to ask the user")
  reasoning string @description("Why these clarifications are needed")
  max_questions int @description("Maximum number of questions (should be 3 or fewer)")
  follow_up_action "launch_research_immediately" | "await_further_input" @description("What to do after clarification")
  research_command_template string @description("Template for research command after clarification")
}

class ResearchAction {
  action "ask_clarifications" | "launch_research" | "simple_response" @description("Next action to take")
  clarification_questions string[]? @description("Questions if asking clarifications")
  research_command string? @description("Full command for research launch with complete user context")
  simple_response string? @description("Direct response for simple queries")
  reasoning string @description("Explanation of why this action was chosen")
  user_intent string @description("Understood user intent and expectations")
}

class QueryContext {
  user_location string? @description("User's geographic location for relevant queries")
  current_date string @description("Current date for temporal context")
  available_tools string[] @description("List of available tools for the research")
  tool_availability ToolAvailability? @description("Detailed tool availability assessment")
  session_state string? @description("Previous clarifications or context from the session")
  user_preferences string? @description("Any user preferences or specific requirements")
}

// ============================================================================
// MEMORY MANAGEMENT AND CONTEXT PERSISTENCE
// ============================================================================

class MemorySnapshot {
  query string @description("Original user query")
  strategy_summary string @description("Compressed strategy description") 
  key_findings string[] @description("Critical findings to preserve")
  remaining_tasks string[] @description("Tasks yet to complete")
  constraints string[] @description("Important boundaries and limits")
  timestamp string @description("When snapshot was taken")
  context_size_tokens int @description("Size of context when snapshot was taken")
  completion_percentage int @description("Estimated completion percentage (0-100)")
}

class ResearchCompletion {
  final_report string @description("Complete synthesized research report")
  total_sources_used int @description("Number of sources consulted across all agents")
  total_tool_calls int @description("Total tool calls executed")
  research_quality_score int @description("Overall quality assessment (1-10)")
  completion_status "success" | "partial" | "failed" | "interrupted" @description("Final completion status")
  limitations string[] @description("Any limitations or gaps in the research")
  citations_needed bool @description("Whether citations need to be added by Citations Agent")
}

// ============================================================================
// TOOL AVAILABILITY AND INTEGRATION
// ============================================================================

class ToolAvailability {
  core_tools string[] @description("Always available: web_search, web_fetch, complete_task")
  internal_tools string[] @description("Organization tools: google_drive_search, gmail_search, etc")
  integration_tools string[] @description("Third-party integrations: slack_search, etc")
  tool_priority map<string, int> @description("Priority order for tool usage (1-10)")
  required_usage map<string, string> @description("Tools that must be used for certain query types")
  has_internal_context bool @description("Whether internal organizational context is available")
}

class InternalToolContext {
  has_google_drive bool @description("Google Drive search available")
  has_gmail bool @description("Gmail search available") 
  has_gcal bool @description("Google Calendar search available")
  has_slack bool @description("Slack search available")
  priority_for_internal "google_drive" | "gmail" | "slack" | "mixed" @description("Primary internal tool to use")
  usage_instructions string @description("Specific instructions for using internal tools")
}

// ============================================================================
// PARALLEL EXECUTION AND COORDINATION
// ============================================================================

class ParallelTaskBatch {
  batch_id string @description("Unique identifier for this batch of parallel tasks")
  tasks SubagentTask[] @description("Tasks to be executed in parallel")
  execution_order "simultaneous" | "priority_based" | "dependency_aware" @description("How to execute these tasks")
  max_concurrent_agents int @description("Maximum number of agents to run simultaneously")
  estimated_completion_time_minutes int @description("Expected time for batch completion")
  coordination_strategy string @description("How agents should coordinate if needed")
}

class ResearchOutput {
  content string @description("Main research content")
  format "markdown" | "structured_report" | "executive_summary" @description("Output format")
  confidence_level "high" | "medium" | "low" @description("Confidence in findings")
  source_quality_distribution map<string, int> @description("Distribution of source quality scores")
  requires_citations bool @description("Whether citations need to be added")
  metadata ResearchOutputMetadata @description("Additional metadata about the research")
}

class ResearchOutputMetadata {
  research_depth "surface" | "moderate" | "comprehensive" | "exhaustive" @description("Depth of research conducted")
  coverage_completeness int @description("Percentage of query aspects covered (0-100)")
  novel_insights_found bool @description("Whether novel insights were discovered")
  conflicting_information_detected bool @description("Whether conflicting sources were found")
  additional_research_recommended bool @description("Whether more research would be beneficial")
}

// ============================================================================
// QUALITY METRICS AND VALIDATION
// ============================================================================

class ResearchQualityMetrics {
  source_diversity float @description("How varied are the sources (0.0-1.0)")
  primary_source_ratio float @description("Percentage of primary vs secondary sources (0.0-1.0)")
  recency_score float @description("How current/relevant is the information (0.0-1.0)")
  authority_score float @description("Average credibility and expertise of sources (0.0-1.0)")
  fact_density float @description("Information richness and specific data content (0.0-1.0)")
  citation_completeness float @description("How well sources support claims (0.0-1.0)")
  research_efficiency float @description("Tool usage efficiency (0.0-1.0)")
  overall_quality_score float @description("Combined quality assessment (0.0-10.0)")
}

// ============================================================================
// CITATION PROCESSING
// ============================================================================

class CitedReport {
  text_with_citations string @description("The report text with citations added in exact XML format from original implementation")
}