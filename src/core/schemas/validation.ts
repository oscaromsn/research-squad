import {
  type Agent,
  createSubagentPrompt,
  type QueryType,
  type ResearchSession,
  ResearchSessionSchema,
  type ResearchStrategy,
  type SystemConfig,
  type ToolCall,
} from "./agent-types.js";

// ============================================================================
// QUERY ANALYSIS AND CLASSIFICATION
// ============================================================================

/**
 * Analyzes a user query to determine appropriate research strategy
 * Based on the 4-step research process from the implementation
 */
export class QueryAnalyzer {
  /**
   * Step 1: Assessment and breakdown of user query
   */
  static analyzeQuery(query: string): {
    mainConcepts: string[];
    keyEntities: string[];
    relationships: string[];
    temporalConstraints: string[];
    contextualFactors: string[];
  } {
    // Simple keyword extraction (in production, use more sophisticated NLP)
    const words = query.toLowerCase().split(/\s+/);

    // Entity patterns (could be enhanced with NER)
    const _entityPatterns = [
      /\b\d{4}\b/, // years
      /\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/, // proper nouns
      /\b(?:company|companies|organization|institution)s?\b/i,
    ];

    return {
      mainConcepts: words.filter((w) => w.length > 4),
      keyEntities: words.filter((w) => /^[A-Z]/.test(w)),
      relationships: words.filter((w) =>
        ["between", "versus", "compared", "relationship"].includes(w)
      ),
      temporalConstraints: words.filter((w) =>
        /\d{4}|recent|current|2024|2025/.test(w)
      ),
      contextualFactors: words.filter((w) =>
        ["impact", "effect", "influence", "factor"].includes(w)
      ),
    };
  }

  /**
   * Step 2: Query type determination
   */
  static classifyQuery(query: string): QueryType {
    const analysis = QueryAnalyzer.analyzeQuery(query);
    const queryLower = query.toLowerCase();

    // Straightforward indicators
    if (
      queryLower.includes("what is") ||
      queryLower.includes("when is") ||
      queryLower.includes("who is") ||
      query.split(" ").length < 8
    ) {
      return "straightforward";
    }

    // Breadth-first indicators (multiple independent topics)
    if (
      queryLower.includes("compare") ||
      queryLower.includes("all") ||
      queryLower.includes("each") ||
      queryLower.includes("fortune 500") ||
      analysis.keyEntities.length > 3
    ) {
      return "breadth_first";
    }

    // High complexity indicators
    if (
      query.length > 200 ||
      analysis.mainConcepts.length > 10 ||
      queryLower.includes("comprehensive") ||
      queryLower.includes("exhaustive")
    ) {
      return "high_complexity";
    }

    // Default to depth-first for analytical queries
    return "depth_first";
  }

  /**
   * Step 3: Generate research strategy
   */
  static generateStrategy(
    queryType: QueryType,
    complexityFactors: {
      conceptCount: number;
      entityCount: number;
      expectedSources: number;
    }
  ): ResearchStrategy {
    const { conceptCount, entityCount, expectedSources } = complexityFactors;

    switch (queryType) {
      case "straightforward":
        return {
          type: "straightforward",
          approach: "single_focused_investigation",
          subagent_count: 1,
          methodology: "direct_fact_finding",
        };

      case "breadth_first": {
        const breadthSubagents = Math.min(
          5,
          Math.max(2, Math.ceil(entityCount / 2))
        );
        return {
          type: "breadth_first",
          approach: "parallel_independent_tasks",
          subagent_count: breadthSubagents,
          methodology: "divide_and_conquer",
        };
      }

      case "depth_first": {
        const depthSubagents = Math.min(
          5,
          Math.max(3, Math.ceil(conceptCount / 3))
        );
        return {
          type: "depth_first",
          approach: "multiple_perspectives",
          subagent_count: depthSubagents,
          methodology: "multi_angle_analysis",
        };
      }

      case "high_complexity": {
        const complexSubagents = Math.min(
          20,
          Math.max(5, Math.ceil(expectedSources / 10))
        );
        return {
          type: "high_complexity",
          approach: "massive_parallel_investigation",
          subagent_count: complexSubagents,
          methodology: "systematic_decomposition",
        };
      }
    }
  }
}

// ============================================================================
// RESEARCH PLANNING AND EXECUTION
// ============================================================================

/**
 * Research plan generator following the blog post methodology
 */
export class ResearchPlanner {
  /**
   * Generate subagent tasks based on research strategy
   */
  static generateSubagentTasks(
    query: string,
    strategy: ResearchStrategy,
    analysis: ReturnType<typeof QueryAnalyzer.analyzeQuery>
  ): Array<{
    name: string;
    prompt: string;
    priority: "high" | "medium" | "low";
    dependencies: string[];
  }> {
    const tasks: Array<{
      name: string;
      prompt: string;
      priority: "high" | "medium" | "low";
      dependencies: string[];
    }> = [];

    switch (strategy.type) {
      case "straightforward":
        tasks.push({
          name: "Primary_Researcher",
          prompt: createSubagentPrompt(
            `Research and provide a comprehensive answer to: "${query}"`,
            "This is a straightforward query requiring focused investigation.",
            ["web_search", "web_fetch"],
            5
          ),
          priority: "high",
          dependencies: [],
        });
        break;

      case "breadth_first":
        // Create subagents for each major entity/topic
        analysis.keyEntities
          .slice(0, strategy.subagent_count)
          .forEach((entity, index) => {
            tasks.push({
              name: `Research_${entity.replace(/\s+/g, "_")}_${index + 1}`,
              prompt: createSubagentPrompt(
                `Research all aspects of "${entity}" in relation to the query: "${query}"`,
                `Part of a breadth-first investigation. Focus specifically on ${entity} while avoiding overlap with other subagents.`,
                ["web_search", "web_fetch", "google_drive_search"],
                10
              ),
              priority: index === 0 ? "high" : "medium",
              dependencies: [],
            });
          });
        break;

      case "depth_first": {
        const perspectives = [
          "Historical_Context",
          "Current_State_Analysis",
          "Expert_Perspectives",
          "Quantitative_Analysis",
          "Future_Implications",
        ];

        perspectives
          .slice(0, strategy.subagent_count)
          .forEach((perspective, index) => {
            tasks.push({
              name: `${perspective}_Researcher`,
              prompt: createSubagentPrompt(
                `Analyze "${query}" from the ${perspective.toLowerCase().replace("_", " ")} perspective`,
                `Part of a depth-first multi-perspective investigation. Provide unique insights from this specific analytical angle.`,
                ["web_search", "web_fetch", "google_drive_search"],
                12
              ),
              priority: index < 2 ? "high" : "medium",
              dependencies: [],
            });
          });
        break;
      }

      case "high_complexity": {
        // Create hierarchical task breakdown
        const mainAreas = analysis.mainConcepts.slice(
          0,
          Math.ceil(strategy.subagent_count / 2)
        );
        const supportingAreas = analysis.keyEntities.slice(
          0,
          Math.floor(strategy.subagent_count / 2)
        );

        mainAreas.forEach((area, _index) => {
          tasks.push({
            name: `Primary_${area.replace(/\s+/g, "_")}_Researcher`,
            prompt: createSubagentPrompt(
              `Conduct comprehensive research on "${area}" aspects of: "${query}"`,
              `Primary research area in a high-complexity investigation. Provide thorough, detailed analysis.`,
              ["web_search", "web_fetch", "google_drive_search"],
              15
            ),
            priority: "high",
            dependencies: [],
          });
        });

        supportingAreas.forEach((area, _index) => {
          tasks.push({
            name: `Supporting_${area.replace(/\s+/g, "_")}_Researcher`,
            prompt: createSubagentPrompt(
              `Research supporting information about "${area}" for: "${query}"`,
              `Supporting research in a high-complexity investigation. Focus on specific details and verification.`,
              ["web_search", "web_fetch"],
              10
            ),
            priority: "medium",
            dependencies: [
              `Primary_${mainAreas[0]?.replace(/\s+/g, "_")}_Researcher`,
            ],
          });
        });
        break;
      }
    }

    return tasks;
  }

  /**
   * Estimate research budget based on query complexity
   */
  static estimateBudget(strategy: ResearchStrategy): {
    total_tool_calls: number;
    expected_sources: number;
    estimated_time_minutes: number;
  } {
    const baseCallsPerAgent = {
      straightforward: 5,
      breadth_first: 10,
      depth_first: 12,
      high_complexity: 15,
    };

    const baseCalls = baseCallsPerAgent[strategy.type];
    const totalCalls = baseCalls * strategy.subagent_count;
    const expectedSources = Math.ceil(totalCalls * 0.6); // ~60% of calls generate sources
    const estimatedTime =
      strategy.subagent_count > 1
        ? Math.ceil(totalCalls / 3) // Parallel execution efficiency
        : totalCalls * 2; // Sequential execution

    return {
      total_tool_calls: totalCalls,
      expected_sources: expectedSources,
      estimated_time_minutes: estimatedTime,
    };
  }
}

// ============================================================================
// VALIDATION AND QUALITY CONTROL
// ============================================================================

/**
 * Quality validator for research outputs
 */
export class QualityValidator {
  /**
   * Validate source quality based on implementation guidelines
   */
  static validateSourceQuality(
    url: string,
    content: string
  ): {
    quality_score: number;
    issues: string[];
    recommendations: string[];
  } {
    const issues: string[] = [];
    const recommendations: string[] = [];
    let qualityScore = 5; // Start with medium quality

    // Check for high-quality indicators
    if (url.includes(".edu") || url.includes(".gov") || url.includes(".org")) {
      qualityScore += 2;
    }

    // Check for low-quality indicators
    if (url.includes("wikipedia") && content.includes("citation needed")) {
      qualityScore -= 2;
      issues.push("Wikipedia page with citation issues");
    }

    if (content.includes("SEO") || content.includes("click here")) {
      qualityScore -= 1;
      issues.push("Potential SEO-optimized content farm");
    }

    // Check for primary source indicators
    if (content.includes("study found") || content.includes("research shows")) {
      if (
        !content.includes("according to") &&
        !content.includes("reported by")
      ) {
        qualityScore += 1;
      } else {
        recommendations.push("Verify if this is a primary or secondary source");
      }
    }

    // Date recency check
    const currentYear = new Date().getFullYear();
    const yearMatches = content.match(/\b(20\d{2})\b/g);
    if (yearMatches) {
      const latestYear = Math.max(...yearMatches.map((y) => parseInt(y)));
      if (currentYear - latestYear > 5) {
        qualityScore -= 1;
        issues.push("Information may be outdated");
      }
    }

    return {
      quality_score: Math.max(1, Math.min(10, qualityScore)),
      issues,
      recommendations,
    };
  }

  /**
   * Validate tool call efficiency
   */
  static validateToolUsage(toolCalls: ToolCall[]): {
    efficiency_score: number;
    issues: string[];
    suggestions: string[];
  } {
    const issues: string[] = [];
    const suggestions: string[] = [];
    let efficiencyScore = 5;

    // Check for repeated identical queries
    const queries = toolCalls
      .filter((call) => call.tool_name === "web_search")
      .map((call) => call.tool_input);

    const uniqueQueries = new Set(queries);
    if (queries.length > uniqueQueries.size) {
      efficiencyScore -= 2;
      issues.push("Repeated identical search queries detected");
    }

    // Check for parallel tool usage
    const _timestamps = toolCalls.map((call) => call.tool_input);
    // In production, would check actual timestamps for parallelization

    // Check for appropriate tool selection
    const webSearchCount = toolCalls.filter(
      (call) => call.tool_name === "web_search"
    ).length;
    const webFetchCount = toolCalls.filter(
      (call) => call.tool_name === "web_fetch"
    ).length;

    if (webSearchCount > 0 && webFetchCount === 0) {
      efficiencyScore -= 1;
      suggestions.push(
        "Consider using web_fetch to get complete information from promising sources"
      );
    }

    return {
      efficiency_score: Math.max(1, Math.min(10, efficiencyScore)),
      issues,
      suggestions,
    };
  }
}

// ============================================================================
// SESSION MANAGEMENT
// ============================================================================

/**
 * Research session manager
 */
export class SessionManager {
  /**
   * Create new research session
   */
  static createSession(query: string, _config: SystemConfig): ResearchSession {
    const analysis = QueryAnalyzer.analyzeQuery(query);
    const queryType = QueryAnalyzer.classifyQuery(query);
    const strategy = QueryAnalyzer.generateStrategy(queryType, {
      conceptCount: analysis.mainConcepts.length,
      entityCount: analysis.keyEntities.length,
      expectedSources: 50, // Default estimate
    });

    return {
      agents: [],
      query,
      query_type: queryType,
      research_strategy: strategy,
      current_phase: "assessment_and_breakdown",
      session_id: crypto.randomUUID(),
      started_at: new Date().toISOString(),
      status: "running",
      total_sources: 0,
      total_actions: 0,
    };
  }

  /**
   * Validate complete research session
   */
  static validateSession(session: unknown): ResearchSession {
    return ResearchSessionSchema.parse(session);
  }

  /**
   * Update session phase
   */
  static updatePhase(
    session: ResearchSession,
    newPhase: ResearchSession["current_phase"]
  ): ResearchSession {
    return {
      ...session,
      current_phase: newPhase,
    };
  }

  /**
   * Add agent to session
   */
  static addAgent(session: ResearchSession, agent: Agent): ResearchSession {
    return {
      ...session,
      agents: [...session.agents, agent],
      total_actions: session.total_actions + agent.total_actions,
      total_sources: session.total_sources + agent.total_sources,
    };
  }

  /**
   * Complete session with final report
   */
  static completeSession(
    session: ResearchSession,
    finalReport: string
  ): ResearchSession {
    return {
      ...session,
      current_phase: "citation_enhancement",
      completed_at: new Date().toISOString(),
      final_report: finalReport,
    };
  }
}

// All utilities are exported above in their class declarations
