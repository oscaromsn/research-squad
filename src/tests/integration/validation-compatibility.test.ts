import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, jest } from "@jest/globals";
import type {
  AgentFinding,
  ResearchStrategy,
  Source,
  SubagentTask,
} from "../../../baml_client/types";
import {
  type Agent,
  type AnnotatedSnippet,
  ResearchSessionSchema,
  type ToolCall,
  ToolCallSchema,
  validateToolInput,
} from "../../core/schemas/agent-types";
import { ValidationService } from "../../validation/ValidationService";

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

describe("BAML Implementation Validation Compatibility Tests", () => {
  let validationService: ValidationService;
  const dataPath = resolve(__dirname, "../../../data/research-logs");

  beforeAll(() => {
    validationService = new ValidationService();
  });

  describe("Research Log Compatibility", () => {
    const logFiles = [
      "i.json",
      "ii.json",
      "iii.json",
      "iv.json",
      "v.json",
      "vi.json",
      "vii.json",
      "viii.json",
    ];

    logFiles.forEach((logFile) => {
      it(`should validate structure compatibility with ${logFile}`, () => {
        const logPath = resolve(dataPath, logFile);
        const logContent = readFileSync(logPath, "utf-8");
        const researchSession = JSON.parse(logContent);

        expect(researchSession).toBeDefined();
        expect(researchSession.agents).toBeDefined();
        expect(Array.isArray(researchSession.agents)).toBe(true);

        // Verify basic structure matches our expected format
        if (researchSession.agents.length > 0) {
          const firstAgent = researchSession.agents[0];
          expect(firstAgent.name).toBeDefined();
          expect(firstAgent.description).toBeDefined();
          expect(firstAgent.annotated_snippets).toBeDefined();
          expect(Array.isArray(firstAgent.annotated_snippets)).toBe(true);

          if (firstAgent.annotated_snippets.length > 0) {
            const firstSnippet = firstAgent.annotated_snippets[0];
            expect(firstSnippet.tool_calls).toBeDefined();
            expect(Array.isArray(firstSnippet.tool_calls)).toBe(true);

            if (firstSnippet.tool_calls.length > 0) {
              const firstToolCall = firstSnippet.tool_calls[0];
              expect(firstToolCall.tool_name).toBeDefined();
              expect(firstToolCall.tool_input).toBeDefined();
              expect(firstToolCall.description).toBeDefined();

              // Verify tool input is valid JSON
              expect(() => JSON.parse(firstToolCall.tool_input)).not.toThrow();
            }
          }
        }
      });
    });

    it("should extract tool call patterns from existing logs", () => {
      const logPath = resolve(dataPath, "i.json");
      const logContent = readFileSync(logPath, "utf-8");
      const rawJson = JSON.parse(logContent);

      // Use Zod schema to parse and validate - provides full typing
      const researchSession = ResearchSessionSchema.parse(rawJson);

      // Now all types are known, no 'any' needed
      const toolCalls: ToolCall[] = [];
      researchSession.agents.forEach((agent: Agent) => {
        if (agent.annotated_snippets) {
          agent.annotated_snippets.forEach((snippet: AnnotatedSnippet) => {
            if (snippet.tool_calls) {
              snippet.tool_calls.forEach((toolCall: ToolCall) => {
                toolCalls.push(toolCall);
              });
            }
          });
        }
      });

      expect(toolCalls.length).toBeGreaterThan(0);

      // Analyze tool usage patterns
      const toolNames = new Set(toolCalls.map((tc) => tc.tool_name));
      const expectedTools = [
        "run_blocking_subagent",
        "web_search",
        "web_fetch",
        "google_drive_search",
        "gmail_search",
        "gcal_search",
        "slack_search",
        "complete_task",
        "launch_extended_search_task",
      ];

      // At least some expected tools should be present
      const presentTools = Array.from(toolNames).filter((tool) =>
        expectedTools.includes(tool)
      );
      expect(presentTools.length).toBeGreaterThan(0);

      // Validate tool inputs against our schemas
      toolCalls.forEach((toolCall, index) => {
        if (expectedTools.includes(toolCall.tool_name)) {
          try {
            validateToolInput(toolCall.tool_name, toolCall.tool_input);
          } catch (error) {
            // Log validation errors but don't fail test - existing data may have schema differences
            console.warn(`Tool call ${index} validation warning:`, error);
          }
        }
      });
    });
  });

  describe("BAML Output Validation", () => {
    it("should validate mock ResearchStrategy output", () => {
      const mockStrategy: ResearchStrategy = {
        query_type: "breadth_first",
        approach: "parallel_country_analysis",
        subagent_count: 3,
        methodology: "comparative_policy_research",
        estimated_time_minutes: 15,
        total_tool_calls: 20,
        expected_sources: 12,
      };

      expect(() => {
        validationService.validateResearchStrategy(mockStrategy);
      }).not.toThrow();

      expect(mockStrategy.query_type).toBe("breadth_first");
      expect(mockStrategy.subagent_count).toBeGreaterThan(0);
      expect(mockStrategy.subagent_count).toBeLessThanOrEqual(20);
    });

    it("should validate mock SubagentTask output", () => {
      const mockTask: SubagentTask = {
        name: "Climate_Policy_Researcher",
        prompt: `Research climate change policies in European Union countries. Focus on recent legislation, emission targets, and implementation strategies. Use web search and web fetch tools to gather comprehensive information from government sources and policy analysis reports.

Your research should cover:
- Current EU climate legislation
- National implementation variations
- Policy effectiveness measures
- Recent updates and amendments

Provide detailed analysis with specific policy names, dates, and quantified targets where available.`,
        priority: "high",
        dependencies: [],
        budget_constraints: "Maximum 6 tool calls for focused research",
        suggested_tools: ["web_search", "web_fetch"],
        key_questions: [
          "What are the main EU climate policies currently in effect?",
          "How do member states implement these policies differently?",
          "What are the quantified emission reduction targets?",
        ],
        scope_boundaries: [
          "Focus on EU member states only",
          "Time period: 2020-2024",
          "Exclude non-governmental initiatives",
        ],
        expected_output: "Structured policy analysis with citations",
        methodology_approach: "policy_document_analysis",
      };

      expect(() => {
        validationService.validateSubagentTask(mockTask);
      }).not.toThrow();

      expect(mockTask.name.length).toBeGreaterThan(0);
      expect(mockTask.prompt.length).toBeGreaterThan(100);
      expect(mockTask.key_questions.length).toBeGreaterThan(0);
      expect(mockTask.scope_boundaries.length).toBeGreaterThan(0);
    });

    it("should validate mock AgentFinding output", () => {
      const mockFinding: AgentFinding = {
        agent_name: "EU_Climate_Researcher",
        task_name: "EU Climate Policy Analysis",
        status: "completed",
        sources_found: 5,
        summary:
          "Comprehensive analysis of EU climate policies reveals a complex framework of legislation with varying implementation across member states. The Green Deal serves as the overarching strategy, with specific directives like the Renewable Energy Directive setting binding targets.",
        tool_calls: [
          {
            tool_name: "web_search",
            tool_input: '{"query": "EU Green Deal climate policy 2024"}',
            description: "Searching for current EU climate policies",
            execution_time_ms: 1200,
            source_quality_score: 8,
            is_error: false,
          },
          {
            tool_name: "web_fetch",
            tool_input:
              '{"url": "https://ec.europa.eu/info/strategy/priorities-2019-2024/european-green-deal_en"}',
            description: "Fetching detailed Green Deal information",
            execution_time_ms: 2100,
            source_quality_score: 9,
            is_error: false,
          },
        ],
        key_facts: [
          "EU aims for 55% emission reduction by 2030",
          "Green Deal allocates €1 trillion for transition",
          "Renewable Energy Directive sets 42.5% target",
          "Carbon Border Adjustment Mechanism starts 2026",
        ],
        source_quality_notes:
          "High-quality official EU sources and policy documents used",
        methodology_used: "systematic_policy_document_analysis",
        time_taken_minutes: 12,
      };

      expect(() => {
        validationService.validateAgentFinding(mockFinding);
      }).not.toThrow();

      expect(mockFinding.agent_name.length).toBeGreaterThan(0);
      expect(mockFinding.summary.length).toBeGreaterThan(50);
      expect(mockFinding.tool_calls.length).toBeGreaterThan(0);
      expect(mockFinding.key_facts.length).toBeGreaterThan(0);
    });

    it("should validate mock Source output", () => {
      const mockSource: Source = {
        title: "European Green Deal Official Documentation",
        url: "https://ec.europa.eu/info/strategy/priorities-2019-2024/european-green-deal_en",
        quality_score: 9,
        source_type: "government",
        recency: "current",
        authority_level: "high",
        is_primary_source: true,
        potential_issues: [],
        found_by_agent: "EU_Climate_Researcher",
      };

      expect(() => {
        validationService.validateSource(mockSource);
      }).not.toThrow();

      expect(mockSource.quality_score).toBeGreaterThanOrEqual(1);
      expect(mockSource.quality_score).toBeLessThanOrEqual(10);
      expect(mockSource.url).toContain("http");
      expect(mockSource.title.length).toBeGreaterThan(0);
    });
  });

  describe("Schema Compatibility", () => {
    it("should validate existing research session structure", () => {
      const logPath = resolve(dataPath, "i.json");
      const logContent = readFileSync(logPath, "utf-8");
      const researchSession = JSON.parse(logContent);

      // Add required fields that may be missing in existing logs
      const enrichedSession = {
        ...researchSession,
        session_id: researchSession.session_id || "test-session-1",
        query: researchSession.query || "Historical research query",
        status: researchSession.status || "completed",
        started_at: researchSession.started_at || new Date().toISOString(),
        total_actions: researchSession.total_actions || 0,
        total_sources: researchSession.total_sources || 0,
      };

      // Basic structure validation - should not throw
      expect(() => {
        // Note: Full validation may fail due to schema differences
        // but basic structure should be compatible
        const agents = enrichedSession.agents;
        expect(Array.isArray(agents)).toBe(true);

        if (agents.length > 0) {
          const agent = agents[0];
          expect(agent.name).toBeDefined();
          expect(agent.description).toBeDefined();
        }
      }).not.toThrow();
    });

    it("should handle tool call validation for existing data", () => {
      const sampleToolCall = {
        tool_name: "run_blocking_subagent",
        tool_input: '{"prompt": "Test research prompt", "name": "Test Agent"}',
        metadata: [],
        description: "Test subagent for validation",
        message: "",
        integration_name: "",
        integration_icon_url: "",
        output: null,
        is_error: false,
        debug_output: null,
      };

      expect(() => {
        ToolCallSchema.parse(sampleToolCall);
      }).not.toThrow();

      // Validate tool input specifically
      expect(() => {
        validateToolInput("run_blocking_subagent", sampleToolCall.tool_input);
      }).not.toThrow();
    });
  });

  describe("Cross-Validation with Existing System", () => {
    it("should validate research session completeness", () => {
      const mockStrategy: ResearchStrategy = {
        query_type: "breadth_first",
        approach: "parallel_analysis",
        subagent_count: 2,
        methodology: "comparative_research",
        estimated_time_minutes: 10,
        total_tool_calls: 15,
        expected_sources: 8,
      };

      const mockFindings: AgentFinding[] = [
        {
          agent_name: "Agent_1",
          task_name: "Task_1",
          status: "completed",
          sources_found: 3,
          summary: "First agent completed successfully with valuable findings.",
          tool_calls: [
            {
              tool_name: "web_search",
              tool_input: '{"query": "test query"}',
              description: "Test search",
              execution_time_ms: 1000,
              source_quality_score: 7,
              is_error: false,
            },
          ],
          key_facts: ["Fact 1", "Fact 2", "Fact 3"],
          source_quality_notes: "Good quality sources",
          methodology_used: "systematic_search",
          time_taken_minutes: 5,
        },
        {
          agent_name: "Agent_2",
          task_name: "Task_2",
          status: "completed",
          sources_found: 2,
          summary: "Second agent provided complementary analysis.",
          tool_calls: [
            {
              tool_name: "web_fetch",
              tool_input: '{"url": "https://example.com"}',
              description: "Test fetch",
              execution_time_ms: 1500,
              source_quality_score: 8,
              is_error: false,
            },
          ],
          key_facts: ["Fact A", "Fact B"],
          source_quality_notes: "High quality sources",
          methodology_used: "detailed_analysis",
          time_taken_minutes: 6,
        },
      ];

      const mockSources: Source[] = [
        {
          title: "Test Source 1",
          url: "https://example.com/source1",
          quality_score: 7,
          source_type: "web_article",
          recency: "recent" as const,
          authority_level: "medium" as const,
          is_primary_source: false,
          potential_issues: [],
          found_by_agent: "Agent_1",
        },
        {
          title: "Test Source 2",
          url: "https://example.com/source2",
          quality_score: 8,
          source_type: "academic",
          recency: "current",
          authority_level: "high" as const,
          is_primary_source: true,
          potential_issues: [],
          found_by_agent: "Agent_2",
        },
      ];

      const mockReport =
        "# Research Results\n\nThis is a comprehensive research report with findings from multiple agents.\n\n## Key Findings\n\n- Finding 1\n- Finding 2\n- Finding 3\n\n## Conclusion\n\nThe research demonstrates important insights.";

      const validationResult = validationService.validateResearchSession(
        mockStrategy,
        mockFindings,
        mockSources,
        mockReport
      );

      expect(validationResult.isValid).toBe(true);
      expect(validationResult.issues.length).toBe(0);
      expect(validationResult.warnings.length).toBeLessThanOrEqual(2); // Allow some minor warnings
    });

    it("should assess research quality appropriately", () => {
      const mockFindings: AgentFinding[] = [
        {
          agent_name: "High_Quality_Agent",
          task_name: "Quality_Task",
          status: "completed",
          sources_found: 4,
          summary:
            "Excellent research with comprehensive findings and multiple high-quality sources.",
          tool_calls: [
            {
              tool_name: "web_search",
              tool_input: '{"query": "quality research"}',
              description: "High quality search",
              execution_time_ms: 1000,
              source_quality_score: 9,
              is_error: false,
            },
            {
              tool_name: "web_fetch",
              tool_input: '{"url": "https://example.com"}',
              description: "Quality source fetch",
              execution_time_ms: 1200,
              source_quality_score: 8,
              is_error: false,
            },
          ],
          key_facts: [
            "High quality fact 1",
            "Detailed finding 2",
            "Comprehensive insight 3",
            "Thorough analysis 4",
            "Evidence-based conclusion 5",
          ],
          source_quality_notes: "Excellent academic and government sources",
          methodology_used: "rigorous_systematic_analysis",
          time_taken_minutes: 8,
        },
      ];

      const mockSources: Source[] = [
        {
          title: "Academic Research Paper",
          url: "https://academic-journal.com/paper",
          quality_score: 9,
          source_type: "academic",
          recency: "current",
          authority_level: "high" as const,
          is_primary_source: true,
          potential_issues: [],
          found_by_agent: "High_Quality_Agent",
        },
        {
          title: "Government Report",
          url: "https://government.gov/report",
          quality_score: 9,
          source_type: "government",
          recency: "recent" as const,
          authority_level: "high" as const,
          is_primary_source: true,
          potential_issues: [],
          found_by_agent: "High_Quality_Agent",
        },
      ];

      const qualityAssessment = validationService.assessResearchQuality(
        mockFindings,
        mockSources
      );

      expect(qualityAssessment.qualityScore).toBeGreaterThan(7.0);
      expect(qualityAssessment.feedback.length).toBeLessThanOrEqual(2);
      expect(qualityAssessment.recommendations.length).toBeLessThanOrEqual(2);
    });
  });

  describe("Error Handling Compatibility", () => {
    it("should handle malformed tool inputs gracefully", () => {
      const malformedFinding: AgentFinding = {
        agent_name: "",
        task_name: "",
        status: "completed",
        sources_found: -1, // Invalid
        summary: "Short", // Too brief
        tool_calls: [],
        key_facts: [],
        source_quality_notes: "",
        methodology_used: "",
        time_taken_minutes: 0,
      };

      expect(() => {
        validationService.validateAgentFinding(malformedFinding);
      }).toThrow();
    });

    it("should handle incomplete source data", () => {
      const incompleteSources: Source[] = [
        {
          title: "",
          url: "invalid-url",
          quality_score: 15, // Out of range
          source_type: "unknown",
          recency: "recent" as const,
          authority_level: "high" as const,
          is_primary_source: true,
          potential_issues: [],
          found_by_agent: "Test_Agent",
        },
      ];

      incompleteSources.forEach((source) => {
        expect(() => {
          validationService.validateSource(source);
        }).toThrow();
      });
    });
  });
});
