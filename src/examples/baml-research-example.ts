import { MultiAgentOrchestrator } from "../orchestrator/MultiAgentOrchestrator";

/**
 * Example demonstrating the BAML-based multi-agent research system
 */
async function demonstrateBAMLResearch() {
  console.log("🚀 BAML Multi-Agent Research System Demo\n");

  // Initialize the orchestrator
  const orchestrator = new MultiAgentOrchestrator({
    enableParallelExecution: true,
    maxParallelSubagents: 5,
    defaultTimeout: 300000, // 5 minutes
    qualityThreshold: 7.0,
  });

  try {
    // Example 1: Simple query (should not trigger full research)
    console.log("📝 Example 1: Simple Query");
    const simpleResult = await orchestrator.processQuery(
      "Hello, how are you?",
      "Just a greeting"
    );
    console.log("Result status:", simpleResult.status);
    console.log(
      "Response:",
      simpleResult.final_report?.substring(0, 200) + "...\n"
    );

    // Example 2: Research query (should trigger full multi-agent research)
    console.log("📝 Example 2: Research Query");
    const researchResult = await orchestrator.processQuery(
      "What are the latest developments in quantum computing as of 2025?",
      "I need comprehensive information for a research paper"
    );

    console.log("Research Results:");
    console.log(`- Status: ${researchResult.status}`);
    console.log(`- Strategy: ${researchResult.strategy.approach}`);
    console.log(`- Agents Used: ${researchResult.agents.length}`);
    console.log(`- Sources Found: ${researchResult.total_sources}`);
    console.log(`- Tool Calls: ${researchResult.total_tool_calls}`);
    console.log(`- Quality Score: ${researchResult.quality_score}/10`);

    if (researchResult.final_report) {
      console.log("\nFinal Report Preview:");
      console.log(researchResult.final_report.substring(0, 500) + "...");
    }

    // Show agent breakdown
    console.log("\nAgent Breakdown:");
    researchResult.agents.forEach((agent, index) => {
      console.log(`  ${index + 1}. ${agent.agent_name}`);
      console.log(`     Status: ${agent.status}`);
      console.log(`     Sources: ${agent.sources_found}`);
      console.log(`     Tool Calls: ${agent.tool_calls.length}`);
      console.log(`     Key Facts: ${agent.key_facts.length}`);
    });

    // Example 3: Complex breadth-first query
    console.log("\n📝 Example 3: Complex Breadth-First Query");
    const complexResult = await orchestrator.processQuery(
      "Compare the AI strategies of the top 5 tech companies (Google, Microsoft, Apple, Amazon, Meta) including their investments, partnerships, and product launches in 2024-2025",
      "Need detailed comparison for business strategy analysis"
    );

    console.log("Complex Research Results:");
    console.log(`- Strategy Type: ${complexResult.strategy.query_type}`);
    console.log(`- Methodology: ${complexResult.strategy.methodology}`);
    console.log(
      `- Subagents Deployed: ${complexResult.strategy.subagent_count}`
    );
    console.log(
      `- Estimated Time: ${complexResult.strategy.estimated_time_minutes} minutes`
    );
  } catch (error) {
    console.error("❌ Demo failed:", error);
  }
}

/**
 * Example showing manual BAML function usage (for testing individual components)
 */
async function demonstrateBAMLFunctions() {
  console.log("\n🔧 BAML Function Testing\n");

  // Import the BAML client directly
  const { b } = await import("../../baml_client");

  try {
    // Test 1: Research need determination
    console.log("🤖 Testing DetermineResearchNeed...");
    const decision = await b.DetermineResearchNeed(
      "What are the key features of TypeScript 5.0?",
      "Developer asking about programming language updates",
      new Date().toISOString(),
      "Vienna, Austria",
      ["web_search", "web_fetch", "launch_extended_search_task"]
    );

    console.log("Research Decision:");
    console.log(`- Needs Research: ${decision.needs_research}`);
    console.log(`- Reasoning: ${decision.reasoning}`);
    console.log(`- Estimated Complexity: ${decision.estimated_complexity}`);

    if (
      decision.suggested_clarifications &&
      decision.suggested_clarifications.length > 0
    ) {
      console.log("- Clarifying Questions:");
      decision.suggested_clarifications.forEach((q, i) => {
        console.log(`  ${i + 1}. ${q}`);
      });
    }

    // Test 2: Research strategy planning
    if (decision.needs_research) {
      console.log("\n📋 Testing PlanResearchStrategy...");
      const strategy = await b.PlanResearchStrategy(
        "What are the key features of TypeScript 5.0?",
        "Developer asking about programming language updates",
        new Date().toISOString(),
        ["web_search", "web_fetch", "complete_task"]
      );

      console.log("Research Strategy:");
      console.log(`- Query Type: ${strategy.query_type}`);
      console.log(`- Approach: ${strategy.approach}`);
      console.log(`- Subagent Count: ${strategy.subagent_count}`);
      console.log(`- Methodology: ${strategy.methodology}`);
      console.log(
        `- Estimated Time: ${strategy.estimated_time_minutes} minutes`
      );

      // Test 3: Subagent task generation
      console.log("\n⚙️  Testing GenerateSubagentTasks...");
      const tasks = await b.GenerateSubagentTasks(
        strategy,
        "What are the key features of TypeScript 5.0?",
        new Date().toISOString(),
        ["web_search", "web_fetch", "complete_task"]
      );

      console.log(`Generated ${tasks.length} tasks:`);
      tasks.forEach((task, index) => {
        console.log(`\n  Task ${index + 1}: ${task.name}`);
        console.log(`  Priority: ${task.priority}`);
        console.log(`  Key Questions: ${task.key_questions.length}`);
        console.log(`  Scope Boundaries: ${task.scope_boundaries.length}`);
        console.log(
          `  Expected Output: ${task.expected_output.substring(0, 100)}...`
        );
      });
    }
  } catch (error) {
    console.error("❌ BAML function testing failed:", error);
  }
}

/**
 * Performance and stress testing example
 */
async function performanceTest() {
  console.log("\n⚡ Performance Testing\n");

  const orchestrator = new MultiAgentOrchestrator({
    maxParallelSubagents: 3, // Limit for testing
    defaultTimeout: 60000, // 1 minute for faster testing
  });

  const testQueries = [
    "What is machine learning?",
    "Current trends in renewable energy",
    "Latest developments in space exploration",
    "Impact of AI on healthcare",
  ];

  console.log(`Running ${testQueries.length} concurrent research queries...`);
  const startTime = Date.now();

  try {
    const results = await Promise.all(
      testQueries.map(async (query, index) => {
        const queryStart = Date.now();
        const result = await orchestrator.processQuery(
          query,
          `Test query ${index + 1}`
        );
        const queryTime = Date.now() - queryStart;

        return {
          query,
          status: result.status,
          agents: result.agents.length,
          sources: result.total_sources,
          toolCalls: result.total_tool_calls,
          timeMs: queryTime,
          qualityScore: result.quality_score,
        };
      })
    );

    const totalTime = Date.now() - startTime;

    console.log("\nPerformance Results:");
    console.log(
      `- Total Time: ${totalTime}ms (${(totalTime / 1000).toFixed(1)}s)`
    );
    console.log(
      `- Average Time per Query: ${(totalTime / testQueries.length).toFixed(0)}ms`
    );

    results.forEach((result, index) => {
      console.log(
        `\n  Query ${index + 1}: "${result.query.substring(0, 30)}..."`
      );
      console.log(`    Status: ${result.status}`);
      console.log(`    Time: ${result.timeMs}ms`);
      console.log(
        `    Agents: ${result.agents}, Sources: ${result.sources}, Tools: ${result.toolCalls}`
      );
      console.log(`    Quality: ${result.qualityScore}/10`);
    });

    // Calculate success rate
    const successfulQueries = results.filter(
      (r) => r.status === "completed"
    ).length;
    const successRate = (successfulQueries / results.length) * 100;
    console.log(`\n- Success Rate: ${successRate.toFixed(1)}%`);
  } catch (error) {
    console.error("❌ Performance test failed:", error);
  }
}

// Main execution
async function main() {
  console.log("🎯 Starting BAML Multi-Agent Research System Examples\n");

  try {
    await demonstrateBAMLResearch();
    await demonstrateBAMLFunctions();
    await performanceTest();

    console.log("\n✅ All examples completed successfully!");
  } catch (error) {
    console.error("❌ Example execution failed:", error);
    process.exit(1);
  }
}

// Run if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}

export { demonstrateBAMLResearch, demonstrateBAMLFunctions, performanceTest };
