/**
 * Usage examples demonstrating the multi-agent research system schemas
 * Based on the implementation blog post and research logs analysis
 */

import {
  type Agent,
  createSubagentPrompt,
  type MultiAgentResearchSystem,
  type ResearchSession,
  type SystemConfig,
  type ToolCall,
  validateToolInput,
} from "../core/schemas/agent-types.js";

import {
  QualityValidator,
  QueryAnalyzer,
  ResearchPlanner,
  SessionManager,
} from "../core/schemas/validation.js";

// ============================================================================
// EXAMPLE 1: SIMPLE QUERY PROCESSING
// ============================================================================

export function exampleSimpleQuery() {
  const query = "What is the current population of Tokyo?";

  // Step 1: Analyze the query
  const analysis = QueryAnalyzer.analyzeQuery(query);
  console.log("Query Analysis:", analysis);

  // Step 2: Classify query type
  const queryType = QueryAnalyzer.classifyQuery(query);
  console.log("Query Type:", queryType); // Expected: 'straightforward'

  // Step 3: Generate strategy
  const strategy = QueryAnalyzer.generateStrategy(queryType, {
    conceptCount: analysis.mainConcepts.length,
    entityCount: analysis.keyEntities.length,
    expectedSources: 5,
  });
  console.log("Research Strategy:", strategy);

  // Step 4: Generate tasks
  const tasks = ResearchPlanner.generateSubagentTasks(
    query,
    strategy,
    analysis
  );
  console.log("Generated Tasks:", tasks);

  return { analysis, queryType, strategy, tasks };
}

// ============================================================================
// EXAMPLE 2: COMPLEX BREADTH-FIRST QUERY
// ============================================================================

export function exampleBreadthFirstQuery() {
  const query =
    "Compare the economic systems of Sweden, Norway, and Denmark, analyzing their tax structures, social welfare programs, and GDP growth rates from 2020-2024";

  const analysis = QueryAnalyzer.analyzeQuery(query);
  const queryType = QueryAnalyzer.classifyQuery(query);
  const strategy = QueryAnalyzer.generateStrategy(queryType, {
    conceptCount: analysis.mainConcepts.length,
    entityCount: analysis.keyEntities.length,
    expectedSources: 30,
  });

  const tasks = ResearchPlanner.generateSubagentTasks(
    query,
    strategy,
    analysis
  );
  const budget = ResearchPlanner.estimateBudget(strategy);

  console.log("Breadth-first Research Plan:", {
    query,
    queryType,
    strategy,
    tasks: tasks.length,
    estimatedBudget: budget,
  });

  return { analysis, queryType, strategy, tasks, budget };
}

// ============================================================================
// EXAMPLE 3: DEPTH-FIRST ANALYTICAL QUERY
// ============================================================================

export function exampleDepthFirstQuery() {
  const query =
    "What are the most effective treatments for depression, considering clinical effectiveness, patient outcomes, cost-effectiveness, and long-term prognosis?";

  const analysis = QueryAnalyzer.analyzeQuery(query);
  const queryType = QueryAnalyzer.classifyQuery(query);
  const strategy = QueryAnalyzer.generateStrategy(queryType, {
    conceptCount: analysis.mainConcepts.length,
    entityCount: analysis.keyEntities.length,
    expectedSources: 25,
  });

  const tasks = ResearchPlanner.generateSubagentTasks(
    query,
    strategy,
    analysis
  );

  // Demonstrate subagent prompt generation
  const examplePrompt = createSubagentPrompt(
    "Analyze depression treatments from the clinical effectiveness perspective",
    "Part of a depth-first multi-perspective investigation examining depression treatments",
    ["web_search", "web_fetch", "google_drive_search"],
    12,
    ["pubmed.ncbi.nlm.nih.gov", "cochranelibrary.com", "nejm.org"]
  );

  console.log("Depth-first Research Plan:", {
    queryType,
    strategy,
    tasksGenerated: tasks.length,
    examplePrompt: `${examplePrompt.substring(0, 200)}...`,
  });

  return { analysis, queryType, strategy, tasks, examplePrompt };
}

// ============================================================================
// EXAMPLE 4: COMPLETE RESEARCH SESSION
// ============================================================================

export function exampleCompleteSession(): ResearchSession {
  // Default system configuration
  const config: SystemConfig = {
    model_config: {
      lead_agent_model: "claude-sonnet-4",
      subagent_model: "claude-sonnet-4",
      citations_agent_model: "claude-sonnet-4",
      max_context_length: 200000,
      temperature: 0.3,
    },
    parallel_execution: true,
    max_parallel_subagents: 5,
    enable_extended_thinking: true,
    enable_interleaved_thinking: true,
    quality_requirements: {
      require_primary_sources: true,
      min_source_quality: "medium",
      require_citations: true,
    },
  };

  const query =
    "Analyze the impact of AI on healthcare in 2024, focusing on diagnostic accuracy, patient outcomes, cost reduction, and regulatory challenges";

  // Create session
  const session = SessionManager.createSession(query, config);

  // Create example lead agent
  const leadAgent: Agent = {
    name: "Healthcare_AI_Research_Lead",
    description: "Lead agent coordinating research on AI impact in healthcare",
    status: "searching",
    annotated_snippets: [
      {
        title: "Research Planning Phase",
        description: "Planning comprehensive research strategy",
        tool_calls: [
          {
            tool_name: "run_blocking_subagent",
            tool_input: JSON.stringify({
              prompt: createSubagentPrompt(
                "Research AI diagnostic accuracy improvements in healthcare in 2024",
                "Focus on clinical studies, FDA approvals, and comparative accuracy data",
                ["web_search", "web_fetch"],
                10
              ),
              name: "AI_Diagnostics_Researcher",
            }),
            metadata: [],
            description: "Creating subagent to research AI diagnostic accuracy",
            message: "Launching diagnostics research subagent",
            integration_name: "",
            integration_icon_url: "",
            output: null,
            is_error: false,
            debug_output: null,
          },
        ],
        complete: false,
      },
    ],
    messages: [],
    started_at: new Date().toISOString(),
    total_sources: 0,
    total_actions: 1,
  };

  // Add agent to session
  const updatedSession = SessionManager.addAgent(session, leadAgent);

  return updatedSession;
}

// ============================================================================
// EXAMPLE 5: TOOL VALIDATION
// ============================================================================

export function exampleToolValidation() {
  // Example valid tool calls
  const examples = [
    {
      tool_name: "web_search" as const,
      input: JSON.stringify({ query: "AI healthcare 2024" }),
    },
    {
      tool_name: "run_blocking_subagent" as const,
      input: JSON.stringify({
        prompt: "Research the semiconductor supply chain crisis of 2024...",
        name: "Semiconductor_Crisis_Researcher",
      }),
    },
    {
      tool_name: "web_fetch" as const,
      input: JSON.stringify({
        url: "https://www.nejm.org/doi/full/10.1056/NEJMra2302761",
        context: "Looking for AI diagnostic accuracy data",
      }),
    },
  ];

  const validationResults = examples.map((example) => {
    try {
      const validated = validateToolInput(example.tool_name, example.input);
      return { tool: example.tool_name, status: "valid", data: validated };
    } catch (error) {
      return {
        tool: example.tool_name,
        status: "invalid",
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });

  console.log("Tool Validation Results:", validationResults);
  return validationResults;
}

// ============================================================================
// EXAMPLE 6: QUALITY ASSESSMENT
// ============================================================================

export function exampleQualityAssessment() {
  // Example tool calls for quality assessment
  const exampleToolCalls: ToolCall[] = [
    {
      tool_name: "web_search",
      tool_input: JSON.stringify({ query: "AI healthcare diagnostics" }),
      metadata: ["https://www.nejm.org/ai-diagnostics"],
      description: "Searching for AI diagnostics information",
      message: "Search completed",
      integration_name: "",
      integration_icon_url: "",
      output: null,
      is_error: false,
      debug_output: null,
    },
    {
      tool_name: "web_fetch",
      tool_input: JSON.stringify({
        url: "https://www.nejm.org/ai-diagnostics",
        context: "Medical research on AI diagnostics",
      }),
      metadata: [],
      description: "Fetching detailed medical research",
      message: "Content retrieved",
      integration_name: "",
      integration_icon_url: "",
      output: null,
      is_error: false,
      debug_output: null,
    },
  ];

  // Assess tool usage efficiency
  const efficiency = QualityValidator.validateToolUsage(exampleToolCalls);

  // Assess source quality
  const sourceQuality = QualityValidator.validateSourceQuality(
    "https://www.nejm.org/ai-diagnostics",
    "Recent study found that AI-powered diagnostic tools showed 95% accuracy in radiology scans, published in 2024 by Johns Hopkins Medical Center..."
  );

  console.log("Quality Assessment:", {
    toolEfficiency: efficiency,
    sourceQuality: sourceQuality,
  });

  return { efficiency, sourceQuality };
}

// ============================================================================
// EXAMPLE 7: COMPLETE SYSTEM DEMO
// ============================================================================

export function exampleCompleteSystem() {
  const system: MultiAgentResearchSystem = {
    config: {
      model_config: {
        lead_agent_model: "claude-sonnet-4",
        subagent_model: "claude-sonnet-4",
        citations_agent_model: "claude-sonnet-4",
        max_context_length: 200000,
        temperature: 0.3,
      },
      parallel_execution: true,
      max_parallel_subagents: 10,
      enable_extended_thinking: true,
      enable_interleaved_thinking: true,
      quality_requirements: {
        require_primary_sources: true,
        min_source_quality: "high",
        require_citations: true,
      },
    },
    current_session: exampleCompleteSession(),
    session_history: [],
  };

  console.log("Complete Multi-Agent Research System:", {
    hasConfig: !!system.config,
    hasCurrentSession: !!system.current_session,
    sessionQuery: system.current_session?.query,
    agentCount: system.current_session?.agents.length || 0,
  });

  return system;
}

// Run examples if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log("=== Multi-Agent Research System Examples ===\n");

  console.log("1. Simple Query:");
  exampleSimpleQuery();

  console.log("\n2. Breadth-First Query:");
  exampleBreadthFirstQuery();

  console.log("\n3. Depth-First Query:");
  exampleDepthFirstQuery();

  console.log("\n4. Tool Validation:");
  exampleToolValidation();

  console.log("\n5. Quality Assessment:");
  exampleQualityAssessment();

  console.log("\n6. Complete System:");
  exampleCompleteSystem();
}
