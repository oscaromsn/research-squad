# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This repository contains a multi-agent research system inspired by Anthropic's Claude Research feature. The system implements a hierarchical agent architecture with specialized roles for comprehensive research tasks, along with a robust TypeScript validation suite for ensuring data quality and schema compliance.

## Architecture

The system follows a **multi-agent orchestrator-worker pattern** with four specialized agent types:

### Agent Hierarchy
1. **General Assistant** (`1-general_assistant`) - Entry point that determines when to launch research tasks
2. **Research Lead Agent** (`2-research_lead_agent`) - Orchestrates research strategy and coordinates subagents  
3. **Research Subagents** (`3-research_subagent`) - Execute parallel research tasks with specialized focus
4. **Citations Agent** (`4-citations_agent`) - Adds proper citations to final research reports

### Key Design Principles
- **Parallel execution**: Lead agent spawns 3-5 subagents simultaneously for complex queries
- **Task decomposition**: Complex queries are broken into breadth-first (independent subtasks) or depth-first (multiple perspectives) approaches
- **Dynamic scaling**: Agent count scales with query complexity (1 for simple, up to 20 for highly complex)
- **Source validation**: Emphasis on high-quality, primary sources over secondary aggregators
- **Schema validation**: All tool calls are validated against strict Zod schemas for type safety and data integrity

## Directory Structure

```
├── src/                      # Source code
│   ├── core/                 # Core schemas and types
│   │   └── schemas/          # Agent types and validation utilities
│   ├── cli/                  # Command-line tools
│   ├── validation/           # TypeScript validation suite
│   │   ├── schemas/          # Zod validation schemas for all tools
│   │   ├── validators/       # Core validation logic
│   │   ├── parsers/          # JSON and HAR file parsers
│   │   ├── analyzers/        # Statistical analysis tools
│   │   └── reporters/        # Console and JSON report generators
│   └── examples/             # Usage examples and demonstrations
├── docs/                     # Documentation
│   └── agents/               # Agent prompt templates and documentation
├── data/                     # Data files
│   ├── research-logs/        # HAR and JSON research session logs
│   └── reports/              # Generated validation and analysis reports
└── dist/                     # Compiled TypeScript output
```

## Core Components

### Agent System
- **Agent Types**: Defined in `src/core/schemas/agent-types.ts`
- **Validation Utilities**: Query analysis and research planning in `src/core/schemas/validation.ts`
- **Tool Schemas**: Comprehensive Zod schemas for all 9 tool types in `src/validation/schemas/`

### Validation Suite
A comprehensive TypeScript-based validation system that:
- Validates all tool calls against strict Zod schemas
- Provides statistical analysis of tool usage patterns
- Supports HAR file cross-validation
- Generates detailed console and JSON reports
- Includes CLI interface for automation and CI/CD

### Supported Tools
- `run_blocking_subagent` - Agent orchestration
- `web_search` - Web search queries  
- `web_fetch` - Web content fetching
- `google_drive_search` - Google Drive document search
- `gmail_search` - Gmail message search
- `gcal_search` - Google Calendar search
- `slack_search` - Slack message search
- `complete_task` - Task completion
- `launch_extended_search_task` - Extended search tasks

## Agent Prompt Engineering Patterns

### Research Lead Agent (2-)
- Implements 4-step research process: Assessment → Query type determination → Plan development → Execution
- Uses parallel tool calls for efficiency (3+ subagents simultaneously)
- Manages research budgets and prevents infinite loops
- Synthesizes findings across subagents

### Research Subagents (3-)
- Follow OODA loop: Observe → Orient → Decide → Act
- Budget-conscious (5-15 tool calls based on complexity)
- Required to use internal tools (Google Drive, Gmail, etc.) when available
- Emphasis on `web_fetch` for complete content retrieval vs. search snippets

### Citations Agent (4-)
- Adds citations without modifying original text
- Focuses on key facts and substantive claims
- Avoids over-citation and sentence fragmentation

## Development Workflow

### Code Quality
- **Biome**: Used for code formatting, linting, and static analysis
- **TypeScript**: Strict type checking with comprehensive schemas
- **Zod**: Runtime type validation for all tool inputs

### Common Commands
```bash
# Development
bun run dev                    # Start development server
bun run build                  # Build TypeScript to dist/
bun run type-check            # Run TypeScript type checking

# Code Quality
bun run lint                   # Run Biome linting
bun run format                 # Format code with Biome
bun run check                  # Run all Biome checks and fixes

# Validation
bun run validate:logs          # Validate research logs
bun run validate:report        # Generate validation report
bun run analyze:usage          # Analyze tool usage patterns
```

### Adding New Tool Types
1. Add Zod schema to `src/validation/schemas/tool-input-schemas.ts`
2. Update `ToolInputSchemas` object
3. Add validation rules in `src/validation/validators/tool-validator.ts`
4. Update type exports in core schemas

## Research Session Logs

The `data/research-logs/` directory contains HAR (HTTP Archive) and JSON files tracking research sessions. These logs capture:
- Web requests and responses
- Tool usage patterns
- Research progression and decision points
- Agent coordination and communication

## Usage Guidelines

### When to Use Research System
- ANY query beyond basic conversation or extremely simple facts
- Information requests requiring multiple sources
- Analysis tasks requiring comprehensive investigation
- Default to using `launch_extended_search_task` tool

### Query Classification
- **Straightforward**: Single-focus queries → 1 subagent
- **Breadth-first**: Independent subtasks → 2-5 subagents  
- **Depth-first**: Multiple perspectives on same topic → 3-5 subagents
- **High complexity**: Major investigations → 5-20 subagents

### Best Practices
- Start with broad queries, then narrow down
- Prioritize primary sources over secondary
- Use parallel tool execution for efficiency
- Implement explicit research budgets to prevent overrun
- Focus on end-state evaluation rather than process validation
- Validate all tool calls against schemas before execution
- Monitor tool usage patterns for optimization opportunities

## Validation and Quality Assurance

### Schema Validation
All tool calls are validated against strict Zod schemas with:
- Input format validation (URLs, query lengths, etc.)
- Required field checking
- Type safety enforcement
- Warning generation for potential issues

### Performance Monitoring
- Tool call frequency analysis
- Agent efficiency metrics
- Source quality assessment
- Research budget tracking

### Error Handling
- Detailed error messages with field-level validation
- Source file and line number tracking
- Suggested fixes for common issues
- Graceful degradation for invalid inputs

## Development Notes

This system demonstrates production-ready multi-agent architecture with:
- Sophisticated prompt engineering for agent coordination
- Built-in safeguards against research drift and infinite loops
- Comprehensive logging and observability
- Emphasis on source quality and fact verification
- Full TypeScript type safety with runtime validation
- Automated code quality enforcement
- Comprehensive testing and validation infrastructure

The codebase serves as a reference implementation for building reliable multi-agent research systems that can operate at scale while maintaining accuracy, efficiency, and code quality.