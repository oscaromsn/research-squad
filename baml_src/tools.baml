// Tool input and output type definitions for the multi-agent research system
// These types define the interfaces for all tools available to research agents

// ============================================================================
// WEB SEARCH AND FETCH TOOLS
// ============================================================================

class WebSearchInput {
  query string @description("Search query - should be moderately broad, under 5 words for best results")
}

class WebSearchOutput {
  results WebSearchResult[] @description("Array of search results")
  query_used string @description("The actual query that was executed")
  total_results int @description("Total number of results found")
}

class WebSearchResult {
  title string @description("Title of the search result")
  url string @description("URL of the result")
  snippet string @description("Brief snippet/description of the content")
  domain string @description("Domain of the source")
  published_date string? @description("Publication date if available")
}

class WebFetchInput {
  url string @description("URL to fetch complete content from")
  context string? @description("Optional context about what information to extract from this page")
}

class WebFetchOutput {
  content string @description("Full extracted content from the webpage")
  title string @description("Page title")
  url string @description("URL that was fetched")
  word_count int @description("Approximate word count of extracted content")
  content_type string @description("Type of content (article, blog, academic, etc.)")
  extraction_quality "high" | "medium" | "low" @description("Quality of content extraction")
}

// ============================================================================
// INTERNAL TOOL INTERFACES
// ============================================================================

class GoogleDriveSearchInput {
  semantic_query string @description("Natural language description of what to find")
  api_query string @description("Structured search query using Google Drive search operators")
  page_size int? @description("Number of results per page for pagination")
}

class GoogleDriveSearchOutput {
  documents DriveDocument[] @description("Found documents")
  total_count int @description("Total number of matching documents")
  search_query string @description("Query that was executed")
}

class DriveDocument {
  title string @description("Document title")
  url string @description("Document URL")
  type string @description("Document type (doc, sheet, slide, pdf, etc.)") 
  modified_date string @description("Last modified date")
  owner string @description("Document owner")
  snippet string? @description("Content snippet if available")
}

class GmailSearchInput {
  query string @description("Gmail search query using Gmail search operators")
  context string? @description("Optional context for what to search for")
  max_results int? @description("Maximum number of results to return")
}

class GmailSearchOutput {
  emails EmailResult[] @description("Found email messages")
  total_count int @description("Total number of matching emails")
  search_query string @description("Query that was executed")
}

class EmailResult {
  subject string @description("Email subject line")
  sender string @description("Email sender")
  date string @description("Email date")
  snippet string @description("Email content snippet")
  thread_id string @description("Email thread identifier")
  has_attachments bool @description("Whether email has attachments")
}

class SlackSearchInput {
  query string @description("Slack search query")
  context string? @description("Optional context for the search")
  channel string? @description("Specific channel to search in")
  date_range string? @description("Date range for the search")
}

class SlackSearchOutput {
  messages SlackMessage[] @description("Found Slack messages")
  total_count int @description("Total number of matching messages")
  search_query string @description("Query that was executed")
}

class SlackMessage {
  text string @description("Message text content")
  user string @description("User who sent the message")
  channel string @description("Channel where message was sent")
  timestamp string @description("Message timestamp")
  thread_ts string? @description("Thread timestamp if part of thread")
  reactions SlackReaction[]? @description("Reactions to the message")
}

class SlackReaction {
  emoji string @description("Emoji used for reaction")
  count int @description("Number of users who reacted")
}

class GcalSearchInput {
  query string @description("Calendar search query")
  context string? @description("Optional context for the search") 
  start_date string? @description("Start date for search range")
  end_date string? @description("End date for search range")
}

class GcalSearchOutput {
  events CalendarEvent[] @description("Found calendar events")
  total_count int @description("Total number of matching events")
  search_query string @description("Query that was executed")
}

class CalendarEvent {
  title string @description("Event title")
  start_time string @description("Event start time")
  end_time string @description("Event end time")
  description string? @description("Event description")
  attendees string[] @description("List of attendees")
  location string? @description("Event location")
  meeting_link string? @description("Meeting link if available")
}

// ============================================================================
// AGENT ORCHESTRATION TOOLS
// ============================================================================

class RunBlockingSubagentInput {
  prompt string @description("Detailed task description for the subagent with specific research objectives, expected output format, relevant background context, key questions to answer, suggested starting points and sources, specific tools to use, and scope boundaries")
  name string @description("Short descriptive name for the subagent (e.g., 'Semiconductor_Crisis_Researcher')")
  priority "high" | "medium" | "low"? @description("Task priority level for resource allocation")
  dependencies string[]? @description("List of other task names this task depends on")
}

class RunBlockingSubagentOutput {
  agent_name string @description("Name of the subagent that was created")
  task_completed bool @description("Whether the subagent completed its task successfully")
  findings string @description("Summary of the subagent's findings")
  sources_used int @description("Number of sources the subagent consulted")
  tool_calls_made int @description("Number of tool calls the subagent executed")
  execution_time_minutes int @description("Time taken to complete the task")
  status "completed" | "failed" | "partial" @description("Final status of the subagent")
}

class LaunchExtendedSearchTaskInput {
  query string @description("Extended search task query")
  context string? @description("Optional context for the task")
}

class LaunchExtendedSearchTaskOutput {
  task_id string @description("Unique identifier for the launched task")
  estimated_completion_time int @description("Estimated completion time in minutes")
  agents_deployed int @description("Number of agents deployed for this task")
  status "launched" | "failed_to_launch" @description("Status of task launch")
}

// ============================================================================
// TASK COMPLETION AND REPORTING
// ============================================================================

class CompleteTaskInput {
  result string @description("Comprehensive research report in Markdown format with all findings, facts, analysis and conclusions. Should be information-dense and well-structured.")
}

class CompleteTaskOutput {
  report_submitted bool @description("Whether the report was successfully submitted")
  word_count int @description("Word count of the submitted report")
  sections_identified string[] @description("Main sections identified in the report")
  quality_score int @description("Automated quality assessment score (1-10)")
}

// ============================================================================
// RICH CONTENT AND MEDIA TYPES
// ============================================================================

class RichContentItem {
  title string @description("Title of the content item")
  subtitles string[]? @description("Subtitles or additional descriptive text")
  url string? @description("URL of the content item")
  resource_type string? @description("Type of resource (article, video, document, etc.)")
  icon_url string? @description("URL of an icon representing this content")
  source string? @description("Source or provider of this content")
  snippet string? @description("Brief content snippet or description")
}

class RichContent {
  type "rich_content" @description("Content type identifier")
  content RichContentItem[] @description("Array of rich content items")
}

// ============================================================================
// ERROR HANDLING AND VALIDATION
// ============================================================================

class ToolError {
  error_type string @description("Type of error that occurred")
  error_message string @description("Human-readable error message")
  tool_name string @description("Name of the tool that generated the error")
  retry_possible bool @description("Whether this operation can be retried")
  suggested_alternatives string[] @description("Alternative approaches if retry not possible")
}

class ValidationResult {
  is_valid bool @description("Whether the input/output passed validation")
  errors string[] @description("Validation errors if any")
  warnings string[] @description("Validation warnings if any")
  suggestions string[] @description("Suggestions for improvement")
}

// ============================================================================
// TOOL USAGE ANALYTICS AND MONITORING
// ============================================================================

class ToolUsageStats {
  tool_name string @description("Name of the tool")
  usage_count int @description("Number of times this tool was used")
  success_rate float @description("Success rate as a percentage (0.0-1.0)")
  average_response_time_ms int @description("Average response time in milliseconds")
  error_types string[] @description("Types of errors encountered")
  quality_score float @description("Average quality score of results (1.0-10.0)")
}

class ResearchQualityMetrics {
  source_diversity_score float @description("How diverse the sources are (0.0-1.0)")
  primary_source_ratio float @description("Ratio of primary to secondary sources (0.0-1.0)")
  recency_score float @description("How recent/current the sources are (0.0-1.0)")
  authority_score float @description("Average authority level of sources (0.0-1.0)")
  fact_density_score float @description("Density of factual information (0.0-1.0)")
  citation_completeness float @description("Completeness of citations (0.0-1.0)")
}