import { afterAll, beforeAll, describe, expect, it, jest } from "@jest/globals";
import type { ResearchSession } from "../../../baml_client/types";
import { MultiAgentOrchestrator } from "../../orchestrator/MultiAgentOrchestrator";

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

describe("Multi-Agent Orchestrator End-to-End Tests", () => {
  let orchestrator: MultiAgentOrchestrator;
  const timeout = 120000; // 2 minutes for full workflows

  beforeAll(() => {
    orchestrator = new MultiAgentOrchestrator({
      enableParallelExecution: true,
      maxParallelSubagents: 3, // Reduced for testing
      defaultTimeout: 60000,
      qualityThreshold: 6.0,
    });
  });

  describe("Simple Query Workflows", () => {
    it(
      "should handle simple conversational queries without full research",
      async () => {
        const query = "Hello, how are you?";
        const context = "Casual greeting";

        const session: ResearchSession = await orchestrator.processQuery(
          query,
          context
        );

        expect(session).toBeDefined();
        expect(session.query).toBe(query);
        expect(session.status).toBe("completed");
        expect(session.final_report).toBeDefined();
        expect(session.final_report).toContain("conversational");
        expect(session.agents.length).toBe(0); // No subagents for simple queries
        expect(session.total_sources).toBe(0);
        expect(session.started_at).toBeDefined();
        expect(session.completed_at).toBeDefined();
      },
      timeout
    );

    it(
      "should handle simple factual queries without full research",
      async () => {
        const query = "What is the capital of France?";
        const context = "Basic geography question";

        const session: ResearchSession = await orchestrator.processQuery(
          query,
          context
        );

        expect(session).toBeDefined();
        expect(session.status).toBe("completed");
        expect(session.agents.length).toBe(0);
        expect(session.final_report).toContain("simple");
      },
      timeout
    );
  });

  describe("Straightforward Research Workflows", () => {
    it(
      "should conduct focused research for straightforward queries",
      async () => {
        const query = "What are the main features of TypeScript 5.0?";
        const context = "Developer looking for specific version information";

        const session: ResearchSession = await orchestrator.processQuery(
          query,
          context
        );

        expect(session).toBeDefined();
        expect(session.query).toBe(query);
        expect(session.status).toBe("completed");
        expect(session.strategy).toBeDefined();
        expect(session.strategy?.query_type).toBe("straightforward");
        expect(session.strategy?.subagent_count).toBe(1);
        expect(session.agents.length).toBe(1);
        expect(session.final_report).toBeDefined();
        expect(session.final_report?.length).toBeGreaterThan(200);
        expect(session.total_sources).toBeGreaterThan(0);
        expect(session.total_tool_calls).toBeGreaterThan(0);
        expect(session.started_at).toBeDefined();
        expect(session.completed_at).toBeDefined();

        // Verify agent execution
        expect(session.agents.length).toBe(1);
        const agent = session.agents[0];
        if (!agent) throw new Error("Expected agent to be defined");

        expect(agent.agent_name).toBeDefined();
        expect(agent.summary).toBeDefined();
        expect(agent.summary.length).toBeGreaterThan(50);
        expect(agent.tool_calls.length).toBeGreaterThan(0);
        expect(agent.sources_found).toBeGreaterThan(0);
        expect(agent.status).toBe("completed");

        // Verify final report quality
        expect(session.final_report).toContain("TypeScript");
        expect(session.final_report?.toLowerCase()).toMatch(/5\.0|version/);
      },
      timeout
    );
  });

  describe("Breadth-First Research Workflows", () => {
    it(
      "should conduct parallel research for breadth-first queries",
      async () => {
        const query =
          "Compare renewable energy adoption across USA, Germany, and Japan in 2024";
        const context = "International energy policy comparison";

        const session: ResearchSession = await orchestrator.processQuery(
          query,
          context
        );

        expect(session).toBeDefined();
        expect(session.status).toBe("completed");
        expect(session.strategy).toBeDefined();
        expect(session.strategy?.query_type).toBe("breadth_first");
        expect(session.strategy?.subagent_count).toBeGreaterThanOrEqual(2);
        expect(session.strategy?.subagent_count).toBeLessThanOrEqual(3); // Limited by test config
        expect(session.agents.length).toBe(session.strategy?.subagent_count);
        expect(session.final_report).toBeDefined();
        expect(session.total_sources).toBeGreaterThan(3); // Multiple agents should find multiple sources

        // Verify each agent focused on different aspects
        const agentNames = session.agents.map((a) => a.agent_name);
        expect(agentNames.length).toBe(new Set(agentNames).size); // All unique names

        // Verify comprehensive coverage
        const finalReport = session.final_report?.toLowerCase() || "";
        expect(finalReport).toContain("usa");
        expect(finalReport).toContain("germany");
        expect(finalReport).toContain("japan");
        expect(finalReport).toContain("renewable");

        // Verify synthesis quality
        expect(finalReport).toMatch(/compar|differ|similar/); // Contains comparative language
        expect(session.final_report?.split("\n").length).toBeGreaterThan(10); // Well-structured
      },
      timeout
    );
  });

  describe("Depth-First Research Workflows", () => {
    it(
      "should conduct multi-perspective research for depth-first queries",
      async () => {
        const query =
          "Analyze the economic, environmental, and social impacts of artificial intelligence";
        const context = "Comprehensive AI impact assessment";

        const session: ResearchSession = await orchestrator.processQuery(
          query,
          context
        );

        expect(session).toBeDefined();
        expect(session.status).toBe("completed");
        expect(session.strategy).toBeDefined();
        expect(["depth_first", "high_complexity"]).toContain(
          session.strategy?.query_type
        );
        expect(session.strategy?.subagent_count).toBeGreaterThanOrEqual(2);
        expect(session.agents.length).toBe(session.strategy?.subagent_count);

        // Verify different perspectives covered
        const agentSummaries = session.agents
          .map((a) => a.summary.toLowerCase())
          .join(" ");
        expect(agentSummaries).toContain("economic");
        expect(agentSummaries).toContain("environmental");
        expect(agentSummaries).toContain("social");

        // Verify synthesis incorporates multiple viewpoints
        const finalReport = session.final_report?.toLowerCase() || "";
        expect(finalReport).toContain("artificial intelligence");
        expect(finalReport).toMatch(/economic|environment|social/);
        expect(session.final_report?.length).toBeGreaterThan(500); // Comprehensive analysis
      },
      timeout
    );
  });

  describe("High-Complexity Research Workflows", () => {
    it(
      "should handle complex multi-faceted research queries",
      async () => {
        const query =
          "How will climate change affect global supply chains in the next decade, and what strategies should companies adopt?";
        const context = "Strategic business planning for climate resilience";

        const session: ResearchSession = await orchestrator.processQuery(
          query,
          context
        );

        expect(session).toBeDefined();
        expect(session.status).toBe("completed");
        expect(session.strategy).toBeDefined();
        expect(["depth_first", "high_complexity"]).toContain(
          session.strategy?.query_type
        );
        expect(session.strategy?.subagent_count).toBeGreaterThanOrEqual(2);
        expect(session.agents.length).toBe(session.strategy?.subagent_count);

        // Should have gathered substantial information
        expect(session.total_sources).toBeGreaterThan(5);
        expect(session.total_tool_calls).toBeGreaterThan(8);

        // Verify comprehensive final report
        const finalReport = session.final_report?.toLowerCase() || "";
        expect(finalReport).toContain("climate");
        expect(finalReport).toContain("supply chain");
        expect(finalReport).toContain("strategies");
        expect(session.final_report?.length).toBeGreaterThan(800);

        // Should contain actionable insights
        expect(finalReport).toMatch(/recommend|should|strategy|approach/);
      },
      timeout
    );
  });

  describe("Error Handling and Recovery", () => {
    it(
      "should handle partial agent failures gracefully",
      async () => {
        const query = "What are the latest trends in blockchain technology?";
        const context = "Technology research with potential failures";

        // This test relies on natural variability in agent execution
        const session: ResearchSession = await orchestrator.processQuery(
          query,
          context,
          { maxParallelSubagents: 2 }
        );

        expect(session).toBeDefined();
        expect(session.status).toBe("completed"); // Should complete even with some failures
        expect(session.final_report).toBeDefined();
        expect(session.final_report?.length).toBeGreaterThan(100);

        // Even if some agents fail, should still produce results
        const successfulAgents = session.agents.filter(
          (a) => a.status === "completed"
        );
        expect(successfulAgents.length).toBeGreaterThan(0);
      },
      timeout
    );

    it("should handle empty or malformed queries appropriately", async () => {
      const query = "";
      const context = "Empty query test";

      try {
        const session = await orchestrator.processQuery(query, context);
        // Should either handle gracefully or fail predictably
        expect(session).toBeDefined();
        if (session.status === "completed") {
          expect(session.final_report).toBeDefined();
        }
      } catch (error) {
        // Acceptable to fail with clear error
        expect(error).toBeDefined();
      }
    }, 30000);
  });

  describe("Session Management", () => {
    it(
      "should properly track session metadata",
      async () => {
        const query = "Explain quantum computing basics";
        const context = "Educational content";

        const session: ResearchSession = await orchestrator.processQuery(
          query,
          context
        );

        expect(session.session_id).toBeDefined();
        expect(session.session_id.length).toBeGreaterThan(10);
        expect(session.query).toBe(query);
        expect(session.started_at).toBeDefined();
        expect(session.completed_at).toBeDefined();
        expect(new Date(session.started_at)).toBeInstanceOf(Date);

        // Type guard: We've asserted it's defined, now verify it exists before using
        if (!session.completed_at) {
          throw new Error(
            "Test failed: session.completed_at should be defined"
          );
        }
        expect(new Date(session.completed_at)).toBeInstanceOf(Date);
        expect(new Date(session.completed_at).getTime()).toBeGreaterThan(
          new Date(session.started_at).getTime()
        );

        if (session.quality_score !== null) {
          expect(session.quality_score).toBeGreaterThanOrEqual(0);
          expect(session.quality_score).toBeLessThanOrEqual(10);
        }
      },
      timeout
    );

    it(
      "should generate unique session IDs",
      async () => {
        const query = "Test query for session uniqueness";
        const context = "Testing session management";

        const session1 = await orchestrator.processQuery(query, context);
        const session2 = await orchestrator.processQuery(query, context);

        expect(session1.session_id).not.toBe(session2.session_id);
        expect(session1.started_at).not.toBe(session2.started_at);
      },
      timeout
    );
  });

  describe("Quality Validation", () => {
    it(
      "should produce high-quality research outputs",
      async () => {
        const query =
          "What are the environmental benefits and challenges of electric vehicles?";
        const context = "Balanced environmental analysis";

        const session: ResearchSession = await orchestrator.processQuery(
          query,
          context
        );

        expect(session.status).toBe("completed");
        expect(session.final_report).toBeDefined();

        // Quality checks - Type guard for optional property
        if (!session.final_report) {
          throw new Error(
            "Test failed: session.final_report should be defined"
          );
        }
        const report = session.final_report;
        expect(report.length).toBeGreaterThan(300);
        expect(
          report.split("\n").filter((line) => line.trim()).length
        ).toBeGreaterThan(8);

        // Should contain balanced analysis
        expect(report.toLowerCase()).toContain("benefit");
        expect(report.toLowerCase()).toContain("challenge");
        expect(report.toLowerCase()).toContain("electric vehicle");

        // Should be well-structured
        expect(report).toMatch(/^#+\s/m); // Contains headers
        expect(report.split(/[.!?]+/).length).toBeGreaterThan(10); // Multiple sentences

        // Source quality
        expect(session.total_sources).toBeGreaterThan(2);

        // Agent performance
        const completedAgents = session.agents.filter(
          (a) => a.status === "completed"
        );
        expect(completedAgents.length / session.agents.length).toBeGreaterThan(
          0.5
        ); // >50% success rate
      },
      timeout
    );
  });

  describe("Configuration Options", () => {
    it(
      "should respect maxParallelSubagents configuration",
      async () => {
        const query = "Compare education systems across 5 different countries";
        const context = "International education comparison";
        const maxAgents = 2;

        const session = await orchestrator.processQuery(query, context, {
          maxParallelSubagents: maxAgents,
        });

        expect(session.strategy?.subagent_count).toBeLessThanOrEqual(maxAgents);
        expect(session.agents.length).toBeLessThanOrEqual(maxAgents);
      },
      timeout
    );

    it("should handle different timeout configurations", async () => {
      const query = "Quick overview of machine learning";
      const context = "Brief technical summary";

      const startTime = Date.now();
      const session = await orchestrator.processQuery(query, context, {
        defaultTimeout: 30000,
      });
      const endTime = Date.now();

      expect(session.status).toBe("completed");
      expect(endTime - startTime).toBeLessThan(35000); // Should respect timeout
    }, 40000);
  });
});
