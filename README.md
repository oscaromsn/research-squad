# Research Squad: Multi-Agent Research System Schemas

A comprehensive TypeScript/Zod schema implementation for building multi-agent research systems inspired by Anthropic's Claude Research feature. This project provides production-ready schemas with high fidelity to the architectural patterns described in Anthropic's implementation blog post.

## Overview

This implementation captures the complete multi-agent architecture including:

- **Hierarchical Agent System**: General Assistant → Research Lead → Subagents → Citations Agent
- **Query Classification**: Straightforward, breadth-first, depth-first, and high-complexity research strategies
- **Tool Call Schemas**: Complete validation for all research tools (web search, web fetch, document search, etc.)
- **Research Process Management**: OODA loop methodology, parallel execution, budget management
- **Quality Validation**: Source quality assessment, tool usage efficiency, citation requirements

## Architecture

### Agent Hierarchy

1. **General Assistant** (`1-general_assistant`) - Entry point that determines when to launch research tasks
2. **Research Lead Agent** (`2-research_lead_agent`) - Orchestrates research strategy and coordinates subagents  
3. **Research Subagents** (`3-research_subagent`) - Execute parallel research tasks with specialized focus
4. **Citations Agent** (`4-citations_agent`) - Adds proper citations to final research reports

### Query Types & Scaling

- **Straightforward**: Single-focus queries → 1 subagent
- **Breadth-first**: Independent subtasks → 2-5 subagents  
- **Depth-first**: Multiple perspectives → 3-5 subagents
- **High complexity**: Major investigations → 5-20 subagents

### Key Features

- **Parallel Tool Execution**: Multiple simultaneous tool calls for 90% speed improvement
- **Dynamic Agent Scaling**: Automatic subagent count based on query complexity
- **Source Quality Validation**: Emphasis on high-quality, primary sources over secondary aggregators
- **Budget Management**: Tool call limits and efficiency monitoring
- **Extended Thinking**: Support for interleaved reasoning processes

## Installation

```bash
npm install
```

## Usage

### Basic Query Processing

```typescript
import { QueryAnalyzer, ResearchPlanner } from './src/schemas/validation-utils.js';

const query = "What are the most effective treatments for depression?";

// Step 1: Analyze and classify the query
const analysis = QueryAnalyzer.analyzeQuery(query);
const queryType = QueryAnalyzer.classifyQuery(query); // 'depth_first'

// Step 2: Generate research strategy
const strategy = QueryAnalyzer.generateStrategy(queryType, {
  conceptCount: analysis.mainConcepts.length,
  entityCount: analysis.keyEntities.length,
  expectedSources: 25
});

// Step 3: Generate subagent tasks
const tasks = ResearchPlanner.generateSubagentTasks(query, strategy, analysis);
console.log(`Generated ${tasks.length} parallel research tasks`);
```

### Creating a Research Session

```typescript
import { SessionManager, SystemConfig } from './src/schemas/validation-utils.js';

const config: SystemConfig = {
  model_config: {
    lead_agent_model: 'claude-sonnet-4',
    subagent_model: 'claude-sonnet-4',
    max_context_length: 200000,
    temperature: 0.3
  },
  parallel_execution: true,
  max_parallel_subagents: 5,
  enable_extended_thinking: true,
  quality_requirements: {
    require_primary_sources: true,
    min_source_quality: 'high',
    require_citations: true
  }
};

const session = SessionManager.createSession(
  "Analyze the semiconductor supply chain crisis and its impact on the automotive industry",
  config
);
```

## Schema Structure

### Core Types

```typescript
// Agent roles in the hierarchy
type AgentRole = 'general_assistant' | 'research_lead_agent' | 'research_subagent' | 'citations_agent';

// Query classification for strategy selection
type QueryType = 'straightforward' | 'breadth_first' | 'depth_first' | 'high_complexity';

// Tool types available in the system
type ToolName = 'run_blocking_subagent' | 'web_search' | 'web_fetch' | 'google_drive_search' | 'complete_task';
```

## Performance Characteristics

Based on the implementation blog post findings:

- **Token usage**: ~15x more than chat interactions (agents use ~4x, multi-agent systems ~15x)
- **Performance gain**: 90.2% improvement over single-agent systems on research evaluations
- **Speed improvement**: Up to 90% reduction in research time through parallel execution
- **Accuracy factors**: Token usage (80% of variance), tool calls, and model choice explain 95% of performance

## Files Created

- `src/schemas/multi-agent-research.ts` - Core Zod schemas for all system components
- `src/schemas/validation-utils.ts` - Utility classes for query analysis, planning, and validation
- `src/examples/usage-examples.ts` - Comprehensive usage examples
- `package.json` - Project configuration with dependencies

## References

- [Anthropic Engineering Blog: Multi-Agent Research Implementation](https://www.anthropic.com/engineering)
- [Claude Research Feature Documentation](https://www.anthropic.com/news/research)
- Research logs and prompt templates from the implementation study