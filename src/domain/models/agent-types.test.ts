import { describe, it } from "vitest";
import { Effect, Exit, Schema } from "effect";
import { assert } from "@effect/vitest";
import * as AgentTypes from "./agent-types.js";

// ============================================================================
// QUERY TYPE TESTS
// ============================================================================

describe("QueryType Schema", () => {
  it.effect("accepts valid query types", () =>
    Effect.gen(function* () {
      const types = [
        "straightforward",
        "breadth_first",
        "depth_first",
        "high_complexity",
      ] as const;

      for (const type of types) {
        const result = yield* Schema.decodeUnknown(AgentTypes.QueryType)(type);
        assert.strictEqual(result, type);
      }
    })
  );

  it.effect("rejects invalid query types", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(AgentTypes.QueryType)("invalid_type")
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );
});

// ============================================================================
// RESEARCH BUDGET TESTS
// ============================================================================

describe("ResearchBudget Schema", () => {
  it.effect("accepts valid research budget", () =>
    Effect.gen(function* () {
      const budget = yield* Schema.decodeUnknown(AgentTypes.ResearchBudget)({
        total_tool_calls: 10,
        expected_sources: 5,
        estimated_time_minutes: 15,
      });

      assert.strictEqual(budget.total_tool_calls, 10);
      assert.strictEqual(budget.expected_sources, 5);
      assert.strictEqual(budget.estimated_time_minutes, 15);
    })
  );

  it.effect("rejects negative values", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(AgentTypes.ResearchBudget)({
          total_tool_calls: -1,
          expected_sources: 5,
          estimated_time_minutes: 15,
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );

  it.effect("rejects non-integer values", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(AgentTypes.ResearchBudget)({
          total_tool_calls: 10.5,
          expected_sources: 5,
          estimated_time_minutes: 15,
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );
});

// ============================================================================
// RESEARCH STRATEGY TESTS
// ============================================================================

describe("ResearchStrategy Schema", () => {
  it.effect("accepts valid research strategy", () =>
    Effect.gen(function* () {
      const strategy = yield* Schema.decodeUnknown(AgentTypes.ResearchStrategy)(
        {
          type: "breadth_first",
          approach: "parallel_independent_tasks",
          subagent_count: 5,
          methodology: "divide_and_conquer",
        }
      );

      assert.strictEqual(strategy.type, "breadth_first");
      assert.strictEqual(strategy.approach, "parallel_independent_tasks");
      assert.strictEqual(strategy.subagent_count, 5);
      assert.strictEqual(strategy.methodology, "divide_and_conquer");
    })
  );

  it.effect("enforces subagent_count range (1-20)", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(AgentTypes.ResearchStrategy)({
          type: "high_complexity",
          approach: "comprehensive",
          subagent_count: 25, // Too high
          methodology: "exhaustive",
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );
});

// ============================================================================
// SUBAGENT TASK TESTS
// ============================================================================

describe("SubagentTask Schema", () => {
  it.effect("accepts valid subagent task", () =>
    Effect.gen(function* () {
      const task = yield* Schema.decodeUnknown(AgentTypes.SubagentTask)({
        name: "Research AI Safety",
        prompt:
          "Research the current state of AI safety research, focusing on alignment techniques. " +
          "Identify key papers, researchers, and organizations working in this space.",
        priority: "high",
        dependencies: ["setup_research_context"],
      });

      assert.strictEqual(task.name, "Research AI Safety");
      assert.strictEqual(task.priority, "high");
      assert.strictEqual(task.dependencies.length, 1);
    })
  );

  it.effect("rejects short names (< 1 char)", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(AgentTypes.SubagentTask)({
          name: "",
          prompt: "x".repeat(100),
          priority: "medium",
          dependencies: [],
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );

  it.effect("rejects short prompts (< 100 chars)", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(AgentTypes.SubagentTask)({
          name: "Short task",
          prompt: "Too short",
          priority: "low",
          dependencies: [],
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );
});

// ============================================================================
// TOOL CALL TESTS
// ============================================================================

describe("ToolCall Schema", () => {
  it.effect("accepts valid tool call with all fields", () =>
    Effect.gen(function* () {
      const toolCall = yield* Schema.decodeUnknown(AgentTypes.ToolCall)({
        tool_name: "web_search",
        tool_input: JSON.stringify({ query: "Effect TypeScript" }),
        metadata: ["https://example.com"],
        description: "Searching for Effect TypeScript documentation",
        message: "Running web search...",
        integration_name: "Google",
        integration_icon_url: "https://example.com/icon.png",
        output: "Found 10 results",
        is_error: false,
        debug_output: null,
      });

      assert.strictEqual(toolCall.tool_name, "web_search");
      assert.strictEqual(toolCall.is_error, false);
    })
  );

  it.effect("accepts tool call with rich content output", () =>
    Effect.gen(function* () {
      const toolCall = yield* Schema.decodeUnknown(AgentTypes.ToolCall)({
        tool_name: "web_fetch",
        tool_input: JSON.stringify({ url: "https://example.com" }),
        metadata: [],
        description: "Fetching content",
        message: "Fetching...",
        output: {
          type: "rich_content",
          content: [
            {
              title: "Example Page",
              subtitles: ["Subtitle"],
              url: "https://example.com",
              resource_type: "webpage",
              icon_url: "https://example.com/icon.png",
              source: "web",
            },
          ],
        },
        is_error: false,
        debug_output: null,
      });

      assert.strictEqual(toolCall.tool_name, "web_fetch");
      assert.deepStrictEqual(typeof toolCall.output, "object");
    })
  );
});

// ============================================================================
// AGENT STATUS TESTS
// ============================================================================

describe("AgentStatus Schema", () => {
  it.effect("accepts all valid agent statuses", () =>
    Effect.gen(function* () {
      const statuses = [
        "planning",
        "searching",
        "creating_artifact",
        "initiating_agents",
        "completed",
        "failed",
        "blocked",
      ] as const;

      for (const status of statuses) {
        const result = yield* Schema.decodeUnknown(AgentTypes.AgentStatus)(
          status
        );
        assert.strictEqual(result, status);
      }
    })
  );
});

// ============================================================================
// MODEL CONFIG TESTS
// ============================================================================

describe("ModelConfig Schema", () => {
  it.effect("accepts valid model configuration", () =>
    Effect.gen(function* () {
      const config = yield* Schema.decodeUnknown(AgentTypes.ModelConfig)({
        lead_agent_model: "claude-3-opus-20240229",
        subagent_model: "claude-3-sonnet-20240229",
        citations_agent_model: "claude-3-haiku-20240307",
        max_context_length: 200000,
        temperature: 0.7,
      });

      assert.strictEqual(config.lead_agent_model, "claude-3-opus-20240229");
      assert.strictEqual(config.temperature, 0.7);
    })
  );

  it.effect("enforces temperature range (0-2)", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(AgentTypes.ModelConfig)({
          lead_agent_model: "claude-3-opus-20240229",
          subagent_model: "claude-3-sonnet-20240229",
          citations_agent_model: "claude-3-haiku-20240307",
          max_context_length: 200000,
          temperature: 3.0, // Too high
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );
});
