// Central export for all schemas - now re-exporting from domain/models for Effect Schema

// ============================================================================
// AGENT TYPE SCHEMAS - from domain/models/agent-types
// ============================================================================
export type {
  Agent,
  AgentStatus,
  AnnotatedSnippet,
  MultiAgentResearchSystem,
  ParsedDescriptionUnion,
  ParsedSubagentPrompt,
  QueryType,
  ResearchBudget,
  ResearchPhase,
  ResearchSession,
  ResearchStrategy,
  RunBlockingSubagentDescription,
  SessionStatus,
  SourceQuality,
  SourceQualityValidationResult,
  StructuredAnalysis,
  SubagentPromptObject,
  SubagentTask,
  SystemConfig,
  ThinkingBlock,
  ToolCall,
  ToolCallDescription,
  ToolUsageValidationResult,
  WebSearchDescription,
} from "../../domain/models/agent-types.js";
export {
  Agent as AgentSchema,
  AgentStatus as AgentStatusSchema,
  AnnotatedSnippet as AnnotatedSnippetSchema,
  ModelConfig as ModelConfigSchema,
  MultiAgentResearchSystem as MultiAgentResearchSystemSchema,
  ParsedDescriptionUnion as ToolInputSchema,
  ParsedSubagentPrompt as ParsedSubagentPromptSchema,
  QueryType as QueryTypeSchema,
  ResearchBudget as ResearchBudgetSchema,
  ResearchPhase as ResearchPhaseSchema,
  ResearchSession as ResearchSessionSchema,
  ResearchStrategy as ResearchStrategySchema,
  RichContent as RichContentSchema,
  RichContentItem as RichContentItemSchema,
  RunBlockingSubagentDescription as RunBlockingSubagentDescriptionSchema,
  SourceQuality as SourceQualitySchema,
  SourceQualityValidationResult as SourceQualityValidationResultSchema,
  StructuredAnalysis as StructuredAnalysisSchema,
  SubagentPromptObject as SubagentPromptObjectSchema,
  SubagentTask as SubagentTaskSchema,
  SystemConfig as SystemConfigSchema,
  ThinkingBlock as ThinkingBlockSchema,
  ToolCall as ToolCallSchema,
  ToolCallDescription as ToolCallDescriptionSchema,
  ToolName as ToolNameSchema,
  ToolOutput as ToolOutputSchema,
  ToolUsageValidationResult as ToolUsageValidationResultSchema,
  WebSearchDescription as WebSearchDescriptionSchema,
} from "../../domain/models/agent-types.js";
// ============================================================================
// TOOL INPUT SCHEMAS - from domain/models/tool-inputs
// ============================================================================
export type {
  CompleteTaskInput,
  GcalSearchInput,
  GmailSearchInput,
  GoogleDriveSearchInput,
  LaunchExtendedSearchTaskInput,
  RunBlockingSubagentInput,
  SlackSearchInput,
  ToolInputType,
  ToolName,
  WebFetchInput,
  WebSearchInput,
} from "../../domain/models/tool-inputs.js";
export {
  CompleteTaskInput as CompleteTaskInputSchema,
  createSubagentPrompt,
  GcalSearchInput as GcalSearchInputSchema,
  GmailSearchInput as GmailSearchInputSchema,
  GoogleDriveSearchInput as GoogleDriveSearchInputSchema,
  LaunchExtendedSearchTaskInput as LaunchExtendedSearchTaskInputSchema,
  RunBlockingSubagentInput as RunBlockingSubagentInputSchema,
  SlackSearchInput as SlackSearchInputSchema,
  ToolInputSchemas,
  validateToolInput,
  WebFetchInput as WebFetchInputSchema,
  WebSearchInput as WebSearchInputSchema,
} from "../../domain/models/tool-inputs.js";
// ============================================================================
// VALIDATION RESULT SCHEMAS - from domain/models/validation-results (@effect/schema)
// ============================================================================
export {
  type CrossValidationResult,
  CrossValidationResult as CrossValidationResultSchema,
  createErrorResult,
  createSuccessResult,
  createValidationResult,
  type HarAnalysis,
  HarAnalysis as HarAnalysisSchema,
  type StringStats,
  StringStats as StringStatsSchema,
  type ToolAnalysis,
  ToolAnalysis as ToolAnalysisSchema,
  type ValidationError,
  ValidationError as ValidationErrorSchema,
  type ValidationResult,
  ValidationResult as ValidationResultSchema,
  type ValidationSummary,
  ValidationSummary as ValidationSummarySchema,
} from "../../domain/models/validation-results.js";

// ============================================================================
// VALIDATION UTILITIES - from ./validation
// ============================================================================
export {
  addAgent,
  analyzeQuery,
  classifyQuery,
  completeSession,
  createSession,
  estimateBudget,
  generateStrategy,
  generateSubagentTasks,
  updatePhase,
  validateSession,
  validateSourceQuality,
  validateToolUsage,
} from "./validation";
