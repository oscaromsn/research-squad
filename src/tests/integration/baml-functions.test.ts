import { beforeAll, describe, expect, it, jest } from "@jest/globals";
import { b } from "../../../baml_client";
import type {
  AgentFinding,
  ResearchDecision,
  ResearchStrategy,
  SubagentTask,
} from "../../../baml_client/types";

// Mock console to avoid noise during tests
const originalConsole = console;
beforeAll(() => {
  console.log = jest.fn();
  console.warn = jest.fn();
  console.error = jest.fn();
});

afterAll(() => {
  console.log = originalConsole.log;
  console.warn = originalConsole.warn;
  console.error = originalConsole.error;
});

describe("BAML Agent Functions Integration Tests", () => {
  const currentDate = "2024-12-30T10:00:00Z";
  const timeout = 30000; // 30 seconds for LLM calls

  describe("General Assistant Functions", () => {
    it(
      "should determine research need for complex query",
      async () => {
        const query =
          "What are the latest developments in quantum computing and their potential impact on cybersecurity?";
        const context =
          "User is a tech researcher looking for comprehensive analysis";

        const decision: ResearchDecision = await b.DetermineResearchNeed(
          query,
          context,
          currentDate,
          "Vienna, Austria",
          ["web_search", "web_fetch", "launch_extended_search_task"]
        );

        expect(decision).toBeDefined();
        expect(typeof decision.needs_research).toBe("boolean");
        expect(typeof decision.reasoning).toBe("string");
        expect(decision.reasoning.length).toBeGreaterThan(10);
        expect(Array.isArray(decision.suggested_clarifications)).toBe(true);
        expect(typeof decision.estimated_complexity).toBe("string");
        expect([
          "straightforward",
          "breadth_first",
          "depth_first",
          "high_complexity",
        ]).toContain(decision.estimated_complexity);
        expect(typeof decision.recommended_approach).toBe("string");

        // For this complex query, should need research
        expect(decision.needs_research).toBe(true);
      },
      timeout
    );

    it(
      "should determine no research needed for simple query",
      async () => {
        const query = "What is 2+2?";
        const context = "Simple math question";

        const decision: ResearchDecision = await b.DetermineResearchNeed(
          query,
          context,
          currentDate,
          "Vienna, Austria",
          ["web_search", "web_fetch", "launch_extended_search_task"]
        );

        expect(decision).toBeDefined();
        expect(decision.needs_research).toBe(false);
        expect(decision.reasoning).toContain("simple");
      },
      timeout
    );
  });

  describe("Research Lead Agent Functions", () => {
    it(
      "should plan research strategy for breadth-first query",
      async () => {
        const query =
          "Compare renewable energy policies across different countries in 2024";
        const context = "Policy analysis for environmental research";

        const strategy: ResearchStrategy = await b.PlanResearchStrategy(
          query,
          context,
          currentDate,
          ["web_search", "web_fetch", "complete_task"]
        );

        expect(strategy).toBeDefined();
        expect(typeof strategy.query_type).toBe("string");
        expect([
          "straightforward",
          "breadth_first",
          "depth_first",
          "high_complexity",
        ]).toContain(strategy.query_type);
        expect(typeof strategy.approach).toBe("string");
        expect(strategy.approach.length).toBeGreaterThan(10);
        expect(typeof strategy.subagent_count).toBe("number");
        expect(strategy.subagent_count).toBeGreaterThan(0);
        expect(strategy.subagent_count).toBeLessThanOrEqual(20);
        expect(typeof strategy.methodology).toBe("string");
        expect(typeof strategy.estimated_time_minutes).toBe("number");
        expect(strategy.estimated_time_minutes).toBeGreaterThan(0);
        expect(typeof strategy.total_tool_calls).toBe("number");
        expect(strategy.total_tool_calls).toBeGreaterThan(0);
        expect(typeof strategy.expected_sources).toBe("number");
        expect(strategy.expected_sources).toBeGreaterThan(0);

        // Should be breadth-first approach for country comparison
        expect(strategy.query_type).toBe("breadth_first");
        expect(strategy.subagent_count).toBeGreaterThan(2); // Multiple countries = multiple agents
      },
      timeout
    );

    it(
      "should generate appropriate subagent tasks",
      async () => {
        const strategy: ResearchStrategy = {
          query_type: "breadth_first",
          approach: "parallel_country_analysis",
          subagent_count: 3,
          methodology: "comparative_policy_analysis",
          estimated_time_minutes: 15,
          total_tool_calls: 20,
          expected_sources: 12,
        };
        const query =
          "Compare renewable energy policies across US, EU, and China";

        const tasks: SubagentTask[] = await b.GenerateSubagentTasks(
          strategy,
          query,
          currentDate,
          ["web_search", "web_fetch", "complete_task"]
        );

        expect(tasks).toBeDefined();
        expect(Array.isArray(tasks)).toBe(true);
        expect(tasks.length).toBe(strategy.subagent_count);

        tasks.forEach((task, index) => {
          expect(task.name).toBeDefined();
          expect(typeof task.name).toBe("string");
          expect(task.name.length).toBeGreaterThan(0);
          expect(task.name.length).toBeLessThanOrEqual(100);

          expect(task.prompt).toBeDefined();
          expect(typeof task.prompt).toBe("string");
          expect(task.prompt.length).toBeGreaterThan(100);

          expect(task.priority).toBeDefined();
          expect(["high", "medium", "low"]).toContain(task.priority);

          expect(Array.isArray(task.dependencies)).toBe(true);
          expect(Array.isArray(task.key_questions)).toBe(true);
          expect(task.key_questions.length).toBeGreaterThan(0);

          expect(Array.isArray(task.scope_boundaries)).toBe(true);
          expect(task.scope_boundaries.length).toBeGreaterThan(0);

          expect(typeof task.expected_output).toBe("string");
          expect(task.expected_output.length).toBeGreaterThan(0);

          // Each task should be unique
          const otherTasks = tasks.filter((_, i) => i !== index);
          expect(otherTasks.every((t) => t.name !== task.name)).toBe(true);
        });
      },
      timeout
    );

    it(
      "should synthesize findings into coherent report",
      async () => {
        const findings: AgentFinding[] = [
          {
            agent_name: "US_Policy_Researcher",
            task_name: "US Renewable Energy Policy Analysis",
            status: "completed",
            sources_found: 4,
            summary:
              "The US has implemented the Inflation Reduction Act with $370B in clean energy investments. Key policies include production tax credits and investment tax credits for solar and wind.",
            tool_calls: [
              {
                tool_name: "web_search",
                tool_input: '{"query": "US renewable energy policy 2024"}',
                description:
                  "Searching for current US renewable energy policies",
                execution_time_ms: 1200,
                source_quality_score: 8,
                is_error: false,
              },
            ],
            key_facts: [
              "Inflation Reduction Act provides $370B for clean energy",
              "Production Tax Credit extended through 2032",
              "30% Investment Tax Credit for solar installations",
            ],
            source_quality_notes:
              "High-quality government and academic sources used",
            methodology_used: "policy_document_analysis",
            time_taken_minutes: 8,
          },
          {
            agent_name: "EU_Policy_Researcher",
            task_name: "EU Renewable Energy Policy Analysis",
            status: "completed",
            sources_found: 5,
            summary:
              "The EU Green Deal aims for 42.5% renewable energy by 2030. REPowerEU plan accelerates deployment with €300B investment to reduce Russian energy dependence.",
            tool_calls: [
              {
                tool_name: "web_search",
                tool_input: '{"query": "EU Green Deal renewable energy 2024"}',
                description: "Searching for EU renewable energy policies",
                execution_time_ms: 1100,
                source_quality_score: 9,
                is_error: false,
              },
            ],
            key_facts: [
              "42.5% renewable energy target by 2030",
              "REPowerEU plan includes €300B investment",
              "Wind and solar capacity doubled since 2019",
            ],
            source_quality_notes: "Official EU documents and reports",
            methodology_used: "policy_document_analysis",
            time_taken_minutes: 7,
          },
        ];

        const strategy: ResearchStrategy = {
          query_type: "breadth_first",
          approach: "comparative_policy_analysis",
          subagent_count: 2,
          methodology: "parallel_country_research",
          estimated_time_minutes: 15,
          total_tool_calls: 10,
          expected_sources: 9,
        };

        const originalQuery =
          "Compare renewable energy policies across US and EU";

        const report: string = await b.SynthesizeFindings(
          findings,
          strategy,
          originalQuery,
          currentDate
        );

        expect(report).toBeDefined();
        expect(typeof report).toBe("string");
        expect(report.length).toBeGreaterThan(200);

        // Should contain key information from both findings
        expect(report).toContain("US");
        expect(report).toContain("EU");
        expect(report.toLowerCase()).toContain("renewable");
        expect(report.toLowerCase()).toContain("policy");

        // Should be well-structured markdown
        expect(report).toMatch(/^#+\s/m); // Contains headers
        expect(
          report.split("\n").filter((line) => line.trim()).length
        ).toBeGreaterThan(5); // Multiple paragraphs

        // Should synthesize, not just concatenate
        expect(report.toLowerCase()).toContain("compar"); // Contains comparison language
      },
      timeout
    );
  });

  describe("Research Subagent Functions", () => {
    it(
      "should execute research task with proper tool usage",
      async () => {
        const task: SubagentTask = {
          name: "Climate_Impact_Researcher",
          prompt: `Research the impact of climate change on agricultural productivity in developing countries. Focus on recent studies and data from 2020-2024.

Key questions to answer:
- What are the primary climate impacts on crop yields?
- Which regions are most affected?
- What adaptation strategies show promise?

Scope: Focus on peer-reviewed research and reports from international organizations like FAO and IPCC.

Expected output: Comprehensive analysis with specific data points and source citations.`,
          priority: "high",
          dependencies: [],
          budget_constraints: "Maximum 8 tool calls to ensure efficiency",
          suggested_tools: ["web_search", "web_fetch"],
          key_questions: [
            "What are the primary climate impacts on crop yields?",
            "Which regions are most affected?",
            "What adaptation strategies show promise?",
          ],
          scope_boundaries: [
            "Focus on developing countries only",
            "Time period: 2020-2024",
            "Peer-reviewed sources preferred",
          ],
          expected_output: "Structured analysis with data points and citations",
          methodology_approach: "systematic_literature_review",
        };

        const availableTools = ["web_search", "web_fetch", "complete_task"];

        const finding: AgentFinding = await b.ExecuteResearchTask(
          task,
          availableTools,
          currentDate
        );

        expect(finding).toBeDefined();
        expect(finding.agent_name).toBe(task.name);
        expect(finding.task_name).toBe(task.name);
        expect(typeof finding.status).toBe("string");
        expect(["completed", "failed", "partial"]).toContain(finding.status);
        expect(typeof finding.sources_found).toBe("number");
        expect(finding.sources_found).toBeGreaterThanOrEqual(0);
        expect(typeof finding.summary).toBe("string");
        expect(finding.summary.length).toBeGreaterThan(50);
        expect(Array.isArray(finding.tool_calls)).toBe(true);
        expect(Array.isArray(finding.key_facts)).toBe(true);
        expect(typeof finding.source_quality_notes).toBe("string");
        expect(typeof finding.methodology_used).toBe("string");
        expect(typeof finding.time_taken_minutes).toBe("number");

        // Should have used tools effectively
        expect(finding.tool_calls.length).toBeGreaterThan(0);
        expect(
          finding.tool_calls.some((tc) => tc.tool_name === "web_search")
        ).toBe(true);

        // Should have found relevant information
        if (finding.status === "completed") {
          expect(finding.key_facts.length).toBeGreaterThan(0);
          expect(finding.sources_found).toBeGreaterThan(0);
        }
      },
      timeout
    );
  });

  describe("Citations Agent Functions", () => {
    it(
      "should add proper citations to research report",
      async () => {
        const report = `# Climate Change Impact on Agriculture

Climate change significantly affects agricultural productivity worldwide. Recent studies show that rising temperatures have reduced global crop yields by 10-25% since 1980.

## Regional Impacts

Sub-Saharan Africa faces the most severe challenges, with maize yields declining by 20% over the past decade. South Asia shows similar patterns for rice production.

## Adaptation Strategies

Drought-resistant crop varieties show promise, with some studies reporting 15-30% yield improvements under stress conditions.`;

        const sources = [
          {
            title: "Global Climate Change Impacts on Agriculture",
            url: "https://www.nature.com/articles/climate-agriculture-2024",
            quality_score: 9,
            source_type: "academic",
            recency: "recent" as const,
            authority_level: "high" as const,
            is_primary_source: true,
            potential_issues: [],
            found_by_agent: "Climate_Researcher",
          },
          {
            title: "FAO State of Food Security Report 2024",
            url: "https://www.fao.org/publications/sofi/2024",
            quality_score: 10,
            source_type: "government",
            recency: "current" as const,
            authority_level: "high" as const,
            is_primary_source: true,
            potential_issues: [],
            found_by_agent: "Agriculture_Analyst",
          },
        ];

        const citedReportObject = await b.AddCitations(report, sources);
        const citedReport = citedReportObject.text_with_citations;

        expect(citedReport).toBeDefined();
        expect(typeof citedReport).toBe("string");
        expect(citedReport.length).toBeGreaterThan(report.length);

        // Should contain citation markers
        expect(citedReport).toMatch(/\[\d+\]/); // Contains numbered citations like [1]

        // Should contain references section
        expect(citedReport.toLowerCase()).toContain("reference");

        // Should contain the original content
        expect(citedReport).toContain("Climate change significantly affects");

        // Should contain source URLs
        expect(citedReport).toContain("nature.com");
        expect(citedReport).toContain("fao.org");
      },
      timeout
    );
  });

  describe("Error Handling", () => {
    it("should handle invalid inputs gracefully", async () => {
      const invalidQuery = "";
      const context = "Test context";

      try {
        await b.DetermineResearchNeed(
          invalidQuery,
          context,
          currentDate,
          "Vienna, Austria",
          ["web_search", "web_fetch", "launch_extended_search_task"]
        );
        // If no error is thrown, the function should still return valid output
      } catch (error) {
        // Error handling is acceptable for invalid inputs
        expect(error).toBeDefined();
      }
    });

    it("should handle malformed strategy input", async () => {
      const malformedStrategy = {
        query_type: "invalid_type",
        approach: "",
        subagent_count: -1,
        methodology: "",
        estimated_time_minutes: -5,
        total_tool_calls: 0,
        expected_sources: -1,
      };

      try {
        await b.GenerateSubagentTasks(
          // @ts-expect-error - Intentionally passing malformed strategy to test error handling
          malformedStrategy,
          "test query",
          currentDate,
          ["web_search", "web_fetch", "complete_task"]
        );
        // Should either fix the input or fail gracefully
      } catch (error) {
        expect(error).toBeDefined();
      }
    });
  });

  describe("Template Integration", () => {
    it(
      "should use consistent methodologies across functions",
      async () => {
        const query = "Analyze renewable energy trends in 2024";
        const context = "Energy market research";

        // Get decision and strategy
        const decision = await b.DetermineResearchNeed(
          query,
          context,
          currentDate,
          "Vienna, Austria",
          ["web_search", "web_fetch", "launch_extended_search_task"]
        );

        if (decision.needs_research) {
          const strategy = await b.PlanResearchStrategy(
            query,
            context,
            currentDate,
            ["web_search", "web_fetch", "complete_task"]
          );
          const tasks = await b.GenerateSubagentTasks(
            strategy,
            query,
            currentDate,
            ["web_search", "web_fetch", "complete_task"]
          );

          // All outputs should reference similar methodologies
          expect(strategy.methodology).toBeDefined();

          tasks.forEach((task) => {
            expect(task.prompt).toContain("OODA"); // Should use OODA loop methodology
            expect(task.scope_boundaries.length).toBeGreaterThan(0);
            expect(task.key_questions.length).toBeGreaterThan(0);
          });
        }
      },
      timeout * 2
    ); // Double timeout for chained calls
  });
});
