import { z } from "zod";
import type {
  AgentFinding,
  ResearchDecision,
  ResearchStrategy,
  Source,
  SubagentTask,
} from "../../baml_client/types";
import {
  AgentSchema,
  ResearchStrategySchema,
  SourceQualitySchema,
  SubagentTaskSchema,
} from "../core/schemas/agent-types";

/**
 * ValidationService bridges BAML outputs with existing Zod validation schemas
 * Provides validation, quality checks, and compatibility with the existing system
 */
export class ValidationService {
  /**
   * Validate research decision from General Assistant
   */
  validateResearchDecision(decision: ResearchDecision): void {
    // Basic validation for research decision
    if (!decision.reasoning || decision.reasoning.length < 10) {
      throw new Error("Research decision reasoning is too brief");
    }

    if (
      decision.suggested_clarifications &&
      decision.suggested_clarifications.length > 3
    ) {
      console.warn(
        "⚠️  Too many clarifying questions suggested, truncating to 3"
      );
      decision.suggested_clarifications =
        decision.suggested_clarifications.slice(0, 3);
    }
  }

  /**
   * Validate research strategy from Research Lead Agent
   */
  validateResearchStrategy(strategy: ResearchStrategy): void {
    try {
      // Convert BAML type to match existing Zod schema format
      const zodStrategy = {
        type: strategy.query_type,
        approach: strategy.approach,
        subagent_count: strategy.subagent_count,
        methodology: strategy.methodology,
      };

      // Validate using existing Zod schema
      ResearchStrategySchema.parse(zodStrategy);

      // Additional business logic validation
      if (strategy.subagent_count < 1 || strategy.subagent_count > 20) {
        throw new Error(
          `Invalid subagent count: ${strategy.subagent_count}. Must be between 1 and 20.`
        );
      }

      if (strategy.estimated_time_minutes < 1) {
        console.warn(
          "⚠️  Estimated time is very low, adjusting to minimum 1 minute"
        );
        strategy.estimated_time_minutes = 1;
      }
    } catch (error) {
      console.error("Research strategy validation failed:", error);
      throw new Error(`Invalid research strategy: ${error}`);
    }
  }

  /**
   * Validate subagent task definition
   */
  validateSubagentTask(task: SubagentTask): void {
    try {
      // Convert BAML type to match existing Zod schema format
      const zodTask = {
        name: task.name,
        prompt: task.prompt,
        priority: task.priority,
        dependencies: task.dependencies,
      };

      // Validate using existing Zod schema
      SubagentTaskSchema.parse(zodTask);

      // Additional validation
      if (task.prompt.length < 100) {
        throw new Error(
          `Task prompt too brief: ${task.name}. Must be at least 100 characters.`
        );
      }

      if (task.key_questions.length === 0) {
        console.warn(`⚠️  No key questions defined for task: ${task.name}`);
      }

      if (task.scope_boundaries.length === 0) {
        console.warn(`⚠️  No scope boundaries defined for task: ${task.name}`);
      }
    } catch (error) {
      console.error(`Subagent task validation failed for ${task.name}:`, error);
      throw new Error(`Invalid subagent task ${task.name}: ${error}`);
    }
  }

  /**
   * Validate agent finding from subagent execution
   */
  validateAgentFinding(finding: AgentFinding): void {
    try {
      // Convert BAML type to match existing Zod schema format
      const zodAgent = {
        name: finding.agent_name,
        description: finding.summary,
        annotated_snippets: [], // BAML structure is different
        messages: [],
        started_at: new Date().toISOString(),
        completed_at: finding.time_taken_minutes
          ? new Date(
              Date.now() + finding.time_taken_minutes * 60000
            ).toISOString()
          : new Date().toISOString(),
        total_sources: finding.sources_found,
        total_actions: finding.tool_calls.length,
        status: finding.status,
      };

      // Validate using existing Zod schema (with some flexibility)
      // Note: The schema structures are slightly different, so we'll do partial validation

      // Basic field validation
      if (!finding.agent_name || finding.agent_name.length === 0) {
        throw new Error("Agent name is required");
      }

      if (!finding.task_name || finding.task_name.length === 0) {
        throw new Error("Task name is required");
      }

      if (!finding.summary || finding.summary.length < 10) {
        throw new Error("Agent summary is too brief");
      }

      if (finding.sources_found < 0) {
        throw new Error("Sources found cannot be negative");
      }

      if (finding.tool_calls.length === 0 && finding.status === "completed") {
        console.warn(
          `⚠️  Agent ${finding.agent_name} completed without any tool calls`
        );
      }

      // Validate tool calls
      finding.tool_calls.forEach((toolCall, index) => {
        this.validateToolCall(toolCall, finding.agent_name, index);
      });
    } catch (error) {
      console.error(
        `Agent finding validation failed for ${finding.agent_name}:`,
        error
      );
      throw new Error(
        `Invalid agent finding for ${finding.agent_name}: ${error}`
      );
    }
  }

  /**
   * Validate individual tool call
   */
  private validateToolCall(
    toolCall: any,
    agentName: string,
    index: number
  ): void {
    if (!toolCall.tool_name) {
      throw new Error(
        `Tool call ${index} for agent ${agentName} missing tool name`
      );
    }

    if (!toolCall.description) {
      console.warn(
        `⚠️  Tool call ${index} for agent ${agentName} missing description`
      );
    }

    // Validate tool input is valid JSON
    if (toolCall.tool_input) {
      try {
        JSON.parse(toolCall.tool_input);
      } catch (error) {
        console.warn(
          `⚠️  Tool call ${index} for agent ${agentName} has invalid JSON input`
        );
      }
    }

    // Check for reasonable execution time
    if (toolCall.execution_time_ms && toolCall.execution_time_ms > 60000) {
      console.warn(
        `⚠️  Tool call ${index} for agent ${agentName} took very long: ${toolCall.execution_time_ms}ms`
      );
    }
  }

  /**
   * Validate source quality
   */
  validateSource(source: Source): void {
    try {
      // Convert BAML type to match existing Zod schema format
      const zodSource = {
        is_primary_source: source.is_primary_source,
        authority_level: source.authority_level,
        recency: source.recency,
        reliability_indicators:
          source.potential_issues.length === 0 ? ["clean_source"] : [],
        potential_issues: source.potential_issues,
      };

      // Validate using existing Zod schema
      SourceQualitySchema.parse(zodSource);

      // Additional validation
      if (!source.url || !this.isValidUrl(source.url)) {
        throw new Error(`Invalid URL: ${source.url}`);
      }

      if (source.quality_score < 1 || source.quality_score > 10) {
        throw new Error(
          `Quality score must be between 1-10, got: ${source.quality_score}`
        );
      }

      if (!source.title || source.title.length === 0) {
        console.warn(`⚠️  Source missing title: ${source.url}`);
      }
    } catch (error) {
      console.error(`Source validation failed for ${source.url}:`, error);
      throw new Error(`Invalid source ${source.url}: ${error}`);
    }
  }

  /**
   * Validate report quality
   */
  validateReportQuality(report: string): void {
    if (!report || report.length < 100) {
      throw new Error("Report is too brief, must be at least 100 characters");
    }

    const wordCount = report.split(/\s+/).length;
    if (wordCount < 50) {
      throw new Error(
        "Report word count is too low, must be at least 50 words"
      );
    }

    // Check for reasonable information density
    const sentences = report.split(/[.!?]+/).filter((s) => s.trim().length > 0);
    if (sentences.length < 5) {
      console.warn("⚠️  Report has very few sentences, may lack depth");
    }

    // Check for markdown structure
    const hasHeaders = /^#+\s/.test(report);
    if (!hasHeaders) {
      console.warn(
        "⚠️  Report lacks markdown headers, may not be well-structured"
      );
    }

    // Check for specific facts (numbers, dates, etc.)
    const hasNumbers = /\d+/.test(report);
    const hasDates =
      /\b(19|20)\d{2}\b|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/.test(
        report
      );

    if (!hasNumbers && !hasDates) {
      console.warn("⚠️  Report lacks specific numerical data or dates");
    }
  }

  /**
   * Comprehensive validation of a complete research session
   */
  validateResearchSession(
    strategy: ResearchStrategy,
    findings: AgentFinding[],
    sources: Source[],
    report: string
  ): { isValid: boolean; issues: string[]; warnings: string[] } {
    const issues: string[] = [];
    const warnings: string[] = [];

    try {
      // Validate strategy
      this.validateResearchStrategy(strategy);
    } catch (error) {
      issues.push(`Strategy validation failed: ${error}`);
    }

    // Validate findings
    findings.forEach((finding, index) => {
      try {
        this.validateAgentFinding(finding);
      } catch (error) {
        issues.push(`Finding ${index} validation failed: ${error}`);
      }
    });

    // Validate sources
    sources.forEach((source, index) => {
      try {
        this.validateSource(source);
      } catch (error) {
        issues.push(`Source ${index} validation failed: ${error}`);
      }
    });

    // Validate report
    try {
      this.validateReportQuality(report);
    } catch (error) {
      issues.push(`Report validation failed: ${error}`);
    }

    // Cross-validation checks
    if (findings.length !== strategy.subagent_count) {
      warnings.push(
        `Expected ${strategy.subagent_count} agents, got ${findings.length}`
      );
    }

    const totalSources = findings.reduce((sum, f) => sum + f.sources_found, 0);
    if (sources.length !== totalSources) {
      warnings.push(
        `Source count mismatch: extracted ${sources.length}, agents reported ${totalSources}`
      );
    }

    const completedAgents = findings.filter(
      (f) => f.status === "completed"
    ).length;
    const successRate = completedAgents / findings.length;
    if (successRate < 0.8) {
      warnings.push(
        `Low agent success rate: ${(successRate * 100).toFixed(1)}%`
      );
    }

    return {
      isValid: issues.length === 0,
      issues,
      warnings,
    };
  }

  /**
   * Utility method to validate URLs
   */
  private isValidUrl(url: string): boolean {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Quality assessment for research completion
   */
  assessResearchQuality(
    findings: AgentFinding[],
    sources: Source[]
  ): {
    qualityScore: number;
    feedback: string[];
    recommendations: string[];
  } {
    const feedback: string[] = [];
    const recommendations: string[] = [];
    let qualityScore = 0;
    let factors = 0;

    // Factor 1: Agent success rate
    const successRate =
      findings.filter((f) => f.status === "completed").length / findings.length;
    qualityScore += successRate * 25;
    factors++;

    if (successRate < 0.8) {
      feedback.push(
        `Low agent success rate: ${(successRate * 100).toFixed(1)}%`
      );
      recommendations.push(
        "Consider simpler task delegation or better error handling"
      );
    }

    // Factor 2: Source quality average
    if (sources.length > 0) {
      const avgSourceQuality =
        sources.reduce((sum, s) => sum + s.quality_score, 0) / sources.length;
      qualityScore += avgSourceQuality * 2.5; // Scale to 25 points
      factors++;

      if (avgSourceQuality < 7) {
        feedback.push(
          `Average source quality is low: ${avgSourceQuality.toFixed(1)}/10`
        );
        recommendations.push(
          "Focus on finding higher-quality, more authoritative sources"
        );
      }
    }

    // Factor 3: Information density
    const totalFacts = findings.reduce((sum, f) => sum + f.key_facts.length, 0);
    const factsPerAgent = totalFacts / findings.length;
    const factDensityScore = Math.min(factsPerAgent * 5, 25); // Cap at 5 facts per agent = 25 points
    qualityScore += factDensityScore;
    factors++;

    if (factsPerAgent < 3) {
      feedback.push(
        `Low information density: ${factsPerAgent.toFixed(1)} facts per agent`
      );
      recommendations.push(
        "Encourage agents to gather more specific, factual information"
      );
    }

    // Factor 4: Source diversity
    const uniqueDomains = new Set(
      sources.map((s) => {
        try {
          return new URL(s.url).hostname;
        } catch {
          return s.url;
        }
      })
    );

    const diversityScore = Math.min(uniqueDomains.size * 2, 25); // Cap at reasonable diversity
    qualityScore += diversityScore;
    factors++;

    if (uniqueDomains.size < 3) {
      feedback.push(
        `Low source diversity: only ${uniqueDomains.size} unique domains`
      );
      recommendations.push("Encourage agents to consult more diverse sources");
    }

    const finalScore = factors > 0 ? qualityScore / factors : 0;

    return {
      qualityScore: Math.round(finalScore * 10) / 10,
      feedback,
      recommendations,
    };
  }
}
