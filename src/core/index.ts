// Main exports for the research squad core library
// Organized into namespaces for better maintainability and clarity

// ============================================================================
// NAMESPACE EXPORTS
// ============================================================================

import * as AgentTypesExports from "../domain/models/agent-types.js";
import * as BamlTypesExports from "../domain/models/baml-types.js";
import * as ToolInputsExports from "../domain/models/tool-inputs.js";
import * as ValidationResultsExports from "../domain/models/validation-results.js";
import * as ValidationUtilsExports from "./schemas/validation.js";

/**
 * Agent Types - Models and schemas for multi-agent research system
 *
 * @example
 * ```ts
 * import { AgentTypes } from "@/core";
 * const session: AgentTypes.ResearchSession = ...
 * ```
 */
export namespace AgentTypes {
  // Type exports
  export type Agent = AgentTypesExports.Agent;
  export type AgentStatus = AgentTypesExports.AgentStatus;
  export type AnnotatedSnippet = AgentTypesExports.AnnotatedSnippet;
  export type MultiAgentResearchSystem =
    AgentTypesExports.MultiAgentResearchSystem;
  export type ParsedDescriptionUnion = AgentTypesExports.ParsedDescriptionUnion;
  export type ParsedSubagentPrompt = AgentTypesExports.ParsedSubagentPrompt;
  export type QueryType = AgentTypesExports.QueryType;
  export type ResearchBudget = AgentTypesExports.ResearchBudget;
  export type ResearchPhase = AgentTypesExports.ResearchPhase;
  export type ResearchSession = AgentTypesExports.ResearchSession;
  export type ResearchStrategy = AgentTypesExports.ResearchStrategy;
  export type RunBlockingSubagentDescription =
    AgentTypesExports.RunBlockingSubagentDescription;
  export type SessionStatus = AgentTypesExports.SessionStatus;
  export type SourceQuality = AgentTypesExports.SourceQuality;
  export type SourceQualityValidationResult =
    AgentTypesExports.SourceQualityValidationResult;
  export type StructuredAnalysis = AgentTypesExports.StructuredAnalysis;
  export type SubagentPromptObject = AgentTypesExports.SubagentPromptObject;
  export type SubagentTask = AgentTypesExports.SubagentTask;
  export type SystemConfig = AgentTypesExports.SystemConfig;
  export type ThinkingBlock = AgentTypesExports.ThinkingBlock;
  export type ToolCall = AgentTypesExports.ToolCall;
  export type ToolCallDescription = AgentTypesExports.ToolCallDescription;
  export type ToolUsageValidationResult =
    AgentTypesExports.ToolUsageValidationResult;
  export type WebSearchDescription = AgentTypesExports.WebSearchDescription;

  // Schema exports
  export const AgentSchema = AgentTypesExports.Agent;
  export const AgentStatusSchema = AgentTypesExports.AgentStatus;
  export const AnnotatedSnippetSchema = AgentTypesExports.AnnotatedSnippet;
  export const ModelConfigSchema = AgentTypesExports.ModelConfig;
  export const MultiAgentResearchSystemSchema =
    AgentTypesExports.MultiAgentResearchSystem;
  export const ParsedSubagentPromptSchema =
    AgentTypesExports.ParsedSubagentPrompt;
  export const QueryTypeSchema = AgentTypesExports.QueryType;
  export const ResearchBudgetSchema = AgentTypesExports.ResearchBudget;
  export const ResearchPhaseSchema = AgentTypesExports.ResearchPhase;
  export const ResearchSessionSchema = AgentTypesExports.ResearchSession;
  export const ResearchStrategySchema = AgentTypesExports.ResearchStrategy;
  export const RichContentSchema = AgentTypesExports.RichContent;
  export const RichContentItemSchema = AgentTypesExports.RichContentItem;
  export const RunBlockingSubagentDescriptionSchema =
    AgentTypesExports.RunBlockingSubagentDescription;
  export const SourceQualitySchema = AgentTypesExports.SourceQuality;
  export const SourceQualityValidationResultSchema =
    AgentTypesExports.SourceQualityValidationResult;
  export const StructuredAnalysisSchema = AgentTypesExports.StructuredAnalysis;
  export const SubagentPromptObjectSchema =
    AgentTypesExports.SubagentPromptObject;
  export const SubagentTaskSchema = AgentTypesExports.SubagentTask;
  export const SystemConfigSchema = AgentTypesExports.SystemConfig;
  export const ThinkingBlockSchema = AgentTypesExports.ThinkingBlock;
  export const ToolCallSchema = AgentTypesExports.ToolCall;
  export const ToolCallDescriptionSchema =
    AgentTypesExports.ToolCallDescription;
  export const ToolNameSchema = AgentTypesExports.ToolName;
  export const ToolOutputSchema = AgentTypesExports.ToolOutput;
  export const ToolUsageValidationResultSchema =
    AgentTypesExports.ToolUsageValidationResult;
  export const WebSearchDescriptionSchema =
    AgentTypesExports.WebSearchDescription;
  export const ToolInputSchema = AgentTypesExports.ParsedDescriptionUnion;
}

/**
 * BAML Types - Plain object types for BAML client integration
 *
 * @example
 * ```ts
 * import { BamlTypes } from "@/core";
 * const strategy: BamlTypes.BamlResearchStrategy = ...
 * ```
 */
export namespace BamlTypes {
  export type BamlResearchStrategy = BamlTypesExports.BamlResearchStrategyType;
  export type BamlAgentFinding = BamlTypesExports.BamlAgentFindingType;
  export type BamlToolCall = BamlTypesExports.BamlToolCallType;
  export type BamlResearchDecision = BamlTypesExports.BamlResearchDecisionType;

  export const BamlResearchStrategySchema =
    BamlTypesExports.BamlResearchStrategy;
  export const BamlAgentFindingSchema = BamlTypesExports.BamlAgentFinding;
  export const BamlToolCallSchema = BamlTypesExports.BamlToolCall;
  export const BamlResearchDecisionSchema =
    BamlTypesExports.BamlResearchDecision;

  // Conversion helpers
  export const validateAgentFinding = BamlTypesExports.validateAgentFinding;
  export const validateAgentFindings = BamlTypesExports.validateAgentFindings;
  export const validateResearchStrategy =
    BamlTypesExports.validateResearchStrategy;
  export const validateResearchDecision =
    BamlTypesExports.validateResearchDecision;
}

/**
 * Tool Inputs - Schemas and types for tool call validation
 *
 * @example
 * ```ts
 * import { ToolInputs } from "@/core";
 * const input: ToolInputs.WebSearchInput = ...
 * ```
 */
export namespace ToolInputs {
  export type CompleteTaskInput = ToolInputsExports.CompleteTaskInput;
  export type GcalSearchInput = ToolInputsExports.GcalSearchInput;
  export type GmailSearchInput = ToolInputsExports.GmailSearchInput;
  export type GoogleDriveSearchInput = ToolInputsExports.GoogleDriveSearchInput;
  export type LaunchExtendedSearchTaskInput =
    ToolInputsExports.LaunchExtendedSearchTaskInput;
  export type RunBlockingSubagentInput =
    ToolInputsExports.RunBlockingSubagentInput;
  export type SlackSearchInput = ToolInputsExports.SlackSearchInput;
  export type ToolInputType = ToolInputsExports.ToolInputType;
  export type ToolName = ToolInputsExports.ToolName;
  export type WebFetchInput = ToolInputsExports.WebFetchInput;
  export type WebSearchInput = ToolInputsExports.WebSearchInput;

  export const CompleteTaskInputSchema = ToolInputsExports.CompleteTaskInput;
  export const GcalSearchInputSchema = ToolInputsExports.GcalSearchInput;
  export const GmailSearchInputSchema = ToolInputsExports.GmailSearchInput;
  export const GoogleDriveSearchInputSchema =
    ToolInputsExports.GoogleDriveSearchInput;
  export const LaunchExtendedSearchTaskInputSchema =
    ToolInputsExports.LaunchExtendedSearchTaskInput;
  export const RunBlockingSubagentInputSchema =
    ToolInputsExports.RunBlockingSubagentInput;
  export const SlackSearchInputSchema = ToolInputsExports.SlackSearchInput;
  export const ToolInputSchemas = ToolInputsExports.ToolInputSchemas;
  export const WebFetchInputSchema = ToolInputsExports.WebFetchInput;
  export const WebSearchInputSchema = ToolInputsExports.WebSearchInput;

  // Utility functions
  export const createSubagentPrompt = ToolInputsExports.createSubagentPrompt;
  export const validateToolInput = ToolInputsExports.validateToolInput;
}

/**
 * Validation Results - Types and utilities for validation reporting
 *
 * @example
 * ```ts
 * import { ValidationResults } from "@/core";
 * const result: ValidationResults.ValidationResult = ...
 * ```
 */
export namespace ValidationResults {
  export type CrossValidationResult =
    ValidationResultsExports.CrossValidationResult;
  export type HarAnalysis = ValidationResultsExports.HarAnalysis;
  export type StringStats = ValidationResultsExports.StringStats;
  export type ToolAnalysis = ValidationResultsExports.ToolAnalysis;
  export type ValidationError = ValidationResultsExports.ValidationError;
  export type ValidationResult = ValidationResultsExports.ValidationResult;
  export type ValidationSummary = ValidationResultsExports.ValidationSummary;

  export const CrossValidationResultSchema =
    ValidationResultsExports.CrossValidationResult;
  export const HarAnalysisSchema = ValidationResultsExports.HarAnalysis;
  export const StringStatsSchema = ValidationResultsExports.StringStats;
  export const ToolAnalysisSchema = ValidationResultsExports.ToolAnalysis;
  export const ValidationErrorSchema = ValidationResultsExports.ValidationError;
  export const ValidationResultSchema =
    ValidationResultsExports.ValidationResult;
  export const ValidationSummarySchema =
    ValidationResultsExports.ValidationSummary;

  // Utility functions
  export const createErrorResult = ValidationResultsExports.createErrorResult;
  export const createSuccessResult =
    ValidationResultsExports.createSuccessResult;
  export const createValidationResult =
    ValidationResultsExports.createValidationResult;
}

/**
 * Validation Utilities - Helper functions for session and content validation
 *
 * @example
 * ```ts
 * import { ValidationUtils } from "@/core";
 * const session = ValidationUtils.createSession(query, context);
 * ```
 */
export namespace ValidationUtils {
  export const addAgent = ValidationUtilsExports.addAgent;
  export const analyzeQuery = ValidationUtilsExports.analyzeQuery;
  export const classifyQuery = ValidationUtilsExports.classifyQuery;
  export const completeSession = ValidationUtilsExports.completeSession;
  export const createSession = ValidationUtilsExports.createSession;
  export const estimateBudget = ValidationUtilsExports.estimateBudget;
  export const generateStrategy = ValidationUtilsExports.generateStrategy;
  export const generateSubagentTasks =
    ValidationUtilsExports.generateSubagentTasks;
  export const updatePhase = ValidationUtilsExports.updatePhase;
  export const validateSession = ValidationUtilsExports.validateSession;
  export const validateSourceQuality =
    ValidationUtilsExports.validateSourceQuality;
  export const validateToolUsage = ValidationUtilsExports.validateToolUsage;
}
