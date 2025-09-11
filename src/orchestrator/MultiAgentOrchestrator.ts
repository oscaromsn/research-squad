import { b } from "../../baml_client";
import type {
  AgentFinding,
  ClarificationRequest,
  ResearchDecision,
  ResearchQuery,
  ResearchSession,
  ResearchStrategy,
  Source,
  SubagentTask,
} from "../../baml_client/types";
import { SessionManager } from "../agents/SessionManager";
import { ToolRouter } from "../tools/ToolRouter";
import { ValidationService } from "../validation/ValidationService";

export interface OrchestrationOptions {
  enableParallelExecution?: boolean;
  maxParallelSubagents?: number;
  defaultTimeout?: number;
  qualityThreshold?: number;
}

export class MultiAgentOrchestrator {
  private toolRouter: ToolRouter;
  private sessionManager: SessionManager;
  private validator: ValidationService;
  private options: Required<OrchestrationOptions>;

  constructor(options: OrchestrationOptions = {}) {
    this.options = {
      enableParallelExecution: true,
      maxParallelSubagents: 10,
      defaultTimeout: 300000, // 5 minutes
      qualityThreshold: 7.0,
      ...options,
    };

    this.toolRouter = new ToolRouter();
    this.sessionManager = new SessionManager();
    this.validator = new ValidationService();
  }

  /**
   * Main entry point for processing user queries through the multi-agent research system
   */
  async processQuery(
    queryText: string,
    context: string = "",
    userOptions?: Partial<OrchestrationOptions>
  ): Promise<ResearchSession> {
    const currentDate = new Date().toISOString();
    const sessionId = this.generateSessionId();

    try {
      // Initialize session tracking
      const session = this.sessionManager.createSession(
        sessionId,
        queryText,
        context
      );

      console.log(`🔍 Starting research session: ${sessionId}`);
      console.log(`📝 Query: ${queryText}`);

      // Step 1: General Assistant - Determine if research needed
      console.log(`\n🤖 Step 1: Evaluating research need...`);
      const decision = await this.determineResearchNeed(
        queryText,
        context,
        currentDate
      );

      if (!decision.needs_research) {
        console.log(`✅ Simple query - no full research needed`);
        return this.handleSimpleResponse(
          queryText,
          decision.reasoning,
          session
        );
      }

      // Handle clarifying questions if needed
      if (
        decision.suggested_clarifications &&
        decision.suggested_clarifications.length > 0
      ) {
        console.log(
          `❓ Clarifying questions suggested:`,
          decision.suggested_clarifications
        );
        // In a real implementation, you'd handle user interaction here
        // For now, we'll proceed with the original query
      }

      // Step 2: Research Lead - Plan strategy
      console.log(`\n📋 Step 2: Planning research strategy...`);
      const availableTools = this.toolRouter.getAvailableTools();
      const strategy = await this.planResearchStrategy(
        queryText,
        context,
        currentDate,
        availableTools
      );
      console.log(
        `📊 Strategy: ${strategy.approach} (${strategy.subagent_count} subagents)`
      );

      // Step 3: Generate subagent tasks
      console.log(`\n⚙️  Step 3: Generating subagent tasks...`);
      const tasks = await this.generateSubagentTasks(
        strategy,
        queryText,
        currentDate,
        availableTools
      );
      console.log(`📋 Generated ${tasks.length} specialized tasks`);

      // Step 4: Execute subagents in parallel
      console.log(`\n🚀 Step 4: Executing research subagents...`);
      const findings = await this.executeSubagentsParallel(
        tasks,
        currentDate,
        userOptions
      );
      console.log(
        `✅ Completed research with ${findings.length} agent findings`
      );

      // Step 5: Synthesize findings
      console.log(`\n📑 Step 5: Synthesizing research findings...`);
      const report = await this.synthesizeFindings(
        findings,
        strategy,
        queryText,
        currentDate
      );

      // Step 6: Add citations
      console.log(`\n📖 Step 6: Adding citations...`);
      const sources = this.extractSources(findings);
      const finalReport = await this.addCitations(report, sources);

      // Step 7: Finalize session
      const finalSession = this.sessionManager.completeSession(
        session,
        strategy,
        findings,
        finalReport,
        sources
      );

      console.log(`\n🎉 Research completed successfully!`);
      console.log(
        `📊 Final stats: ${findings.length} agents, ${sources.length} sources`
      );

      return finalSession;
    } catch (error) {
      console.error(`❌ Research session failed:`, error);
      const failedSession = this.sessionManager.failSession(
        sessionId,
        error as Error
      );
      throw error;
    }
  }

  /**
   * Determine if a query needs the full research system
   */
  private async determineResearchNeed(
    query: string,
    context: string,
    currentDate: string
  ): Promise<ResearchDecision> {
    try {
      const decision = await b.DetermineResearchNeed(
        query,
        context,
        currentDate,
        "Vienna, Austria", // Default user location
        ["web_search", "web_fetch", "launch_extended_search_task"] // Available tools
      );

      // Validate the decision using our existing schemas
      this.validator.validateResearchDecision(decision);

      return decision;
    } catch (error) {
      console.error("Error determining research need:", error);
      // Fallback to always using research for robustness
      return {
        needs_research: true,
        reasoning: `Failed to determine research need, defaulting to full research: ${error}`,
        suggested_clarifications: [],
        estimated_complexity: "breadth_first",
        recommended_approach: "comprehensive_research",
        tool_priority: "launch_extended_search_task",
        requires_clarification: false,
        research_command: `Research the following query: ${query}. Context: ${context}`,
      };
    }
  }

  /**
   * Plan the research strategy based on query analysis
   */
  private async planResearchStrategy(
    query: string,
    context: string,
    currentDate: string,
    availableTools: string[]
  ): Promise<ResearchStrategy> {
    try {
      const strategy = await b.PlanResearchStrategy(
        query,
        context,
        currentDate,
        availableTools
      );

      // Validate strategy
      this.validator.validateResearchStrategy(strategy);

      // Enforce limits
      if (strategy.subagent_count > this.options.maxParallelSubagents) {
        console.warn(
          `⚠️  Reducing subagent count from ${strategy.subagent_count} to ${this.options.maxParallelSubagents}`
        );
        strategy.subagent_count = this.options.maxParallelSubagents;
      }

      return strategy;
    } catch (error) {
      console.error("Error planning research strategy:", error);
      throw new Error(`Failed to plan research strategy: ${error}`);
    }
  }

  /**
   * Generate specific tasks for subagents
   */
  private async generateSubagentTasks(
    strategy: ResearchStrategy,
    query: string,
    currentDate: string,
    availableTools: string[]
  ): Promise<SubagentTask[]> {
    try {
      const tasks = await b.GenerateSubagentTasks(
        strategy,
        query,
        currentDate,
        availableTools
      );

      // Validate each task
      tasks.forEach((task) => this.validator.validateSubagentTask(task));

      return tasks;
    } catch (error) {
      console.error("Error generating subagent tasks:", error);
      throw new Error(`Failed to generate subagent tasks: ${error}`);
    }
  }

  /**
   * Execute subagents in parallel with proper coordination
   */
  private async executeSubagentsParallel(
    tasks: SubagentTask[],
    currentDate: string,
    userOptions?: Partial<OrchestrationOptions>
  ): Promise<AgentFinding[]> {
    const batchSize =
      userOptions?.maxParallelSubagents || this.options.maxParallelSubagents;
    const availableTools = this.toolRouter.getAvailableTools();
    const results: AgentFinding[] = [];

    console.log(`🔧 Available tools: ${availableTools.join(", ")}`);

    // Process tasks in batches to avoid overwhelming the system
    for (let i = 0; i < tasks.length; i += batchSize) {
      const batch = tasks.slice(i, i + batchSize);
      console.log(
        `\n⚡ Executing batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(tasks.length / batchSize)} (${batch.length} agents)`
      );

      const batchPromises = batch.map(async (task, index) => {
        try {
          const batchIndex = i + index + 1;
          console.log(`  🤖 Agent ${batchIndex}: ${task.name}`);

          const finding = await b.ExecuteResearchTask(
            task,
            availableTools,
            currentDate
          );

          // Validate finding
          this.validator.validateAgentFinding(finding);

          console.log(
            `  ✅ Agent ${batchIndex} completed: ${finding.sources_found} sources, ${finding.tool_calls.length} tools`
          );
          return finding;
        } catch (error) {
          console.error(`  ❌ Agent ${i + index + 1} failed:`, error);
          // Return a failed finding rather than throwing
          return {
            agent_name: task.name,
            task_name: task.name,
            status: "failed" as const,
            sources_found: 0,
            summary: `Agent failed: ${error}`,
            tool_calls: [],
            key_facts: [],
            source_quality_notes: `Execution failed: ${error}`,
            methodology_used: "failed_execution",
            time_taken_minutes: 0,
          };
        }
      });

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);

      // Add a small delay between batches to be respectful of rate limits
      if (i + batchSize < tasks.length) {
        await this.delay(1000);
      }
    }

    return results;
  }

  /**
   * Synthesize findings from all subagents into final report
   */
  private async synthesizeFindings(
    findings: AgentFinding[],
    strategy: ResearchStrategy,
    originalQuery: string,
    currentDate: string
  ): Promise<string> {
    try {
      const report = await b.SynthesizeFindings(
        findings,
        strategy,
        originalQuery,
        currentDate
      );

      // Validate report quality
      this.validator.validateReportQuality(report);

      return report;
    } catch (error) {
      console.error("Error synthesizing findings:", error);
      throw new Error(`Failed to synthesize findings: ${error}`);
    }
  }

  /**
   * Add citations to the final report
   */
  private async addCitations(
    report: string,
    sources: Source[]
  ): Promise<string> {
    try {
      const citedReport = await b.AddCitations(report, sources);
      return citedReport;
    } catch (error) {
      console.error("Error adding citations:", error);
      console.warn("⚠️  Proceeding without citations due to error");
      return report; // Return original report if citation fails
    }
  }

  /**
   * Extract sources from agent findings
   */
  private extractSources(findings: AgentFinding[]): Source[] {
    const sources: Source[] = [];
    const seenUrls = new Set<string>();

    findings.forEach((finding) => {
      finding.tool_calls.forEach((toolCall) => {
        // Extract URLs from tool calls that found sources
        if (
          toolCall.tool_name === "web_search" ||
          toolCall.tool_name === "web_fetch"
        ) {
          try {
            const input = JSON.parse(toolCall.tool_input);
            if (input.url && !seenUrls.has(input.url)) {
              seenUrls.add(input.url);
              sources.push({
                title: this.extractTitleFromToolCall(toolCall),
                url: input.url,
                quality_score: toolCall.source_quality_score || 7,
                source_type: this.inferSourceType(input.url),
                recency: "recent",
                authority_level: "medium",
                is_primary_source: this.isPrimarySource(input.url),
                potential_issues: [],
                found_by_agent: finding.agent_name,
              });
            }
          } catch (error) {
            // Skip malformed tool calls
          }
        }
      });
    });

    return sources;
  }

  /**
   * Handle simple responses that don't need full research
   */
  private handleSimpleResponse(
    query: string,
    reasoning: string,
    session: ResearchSession
  ): ResearchSession {
    // For simple queries, we could use a lightweight approach
    // For now, return a minimal session
    return {
      ...session,
      status: "completed",
      final_report: `This query appears to be conversational or very simple in nature: ${reasoning}. 

If you need comprehensive research on this topic, please rephrase your query to be more specific or detailed.`,
      completed_at: new Date().toISOString(),
    };
  }

  // Utility methods
  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private extractTitleFromToolCall(toolCall: any): string {
    // Try to extract title from tool call description or output
    if (toolCall.description) {
      const titleMatch = toolCall.description.match(/title[:\s]+([^\n\r]+)/i);
      if (titleMatch) return titleMatch[1].trim();
    }
    return toolCall.description || "Unknown Source";
  }

  private inferSourceType(url: string): string {
    if (url.includes("github.com")) return "code_repository";
    if (url.includes("arxiv.org")) return "academic";
    if (url.includes(".edu")) return "academic";
    if (url.includes(".gov")) return "government";
    if (url.includes("wikipedia.org")) return "encyclopedia";
    return "web_article";
  }

  private isPrimarySource(url: string): boolean {
    // Simple heuristic for primary sources
    return (
      url.includes(".gov") ||
      url.includes(".edu") ||
      url.includes("arxiv.org") ||
      url.includes("sec.gov")
    );
  }
}
