# Research Squad Validation Suite

A comprehensive TypeScript-based validation system for the multi-agent research system. This suite validates tool call schemas against research logs and HAR files, providing detailed analysis and reporting.

## Features

- ✅ **Tool Input Validation**: Validates all tool calls against strict Zod schemas
- 📊 **Statistical Analysis**: Comprehensive usage statistics and field analysis
- 🔍 **HAR File Support**: Cross-validation with HTTP Archive files
- 📈 **Rich Reporting**: Console and JSON report generation
- 🚀 **CLI Interface**: Easy-to-use command-line interface
- 🎯 **Type Safety**: Full TypeScript type checking with Zod schema validation

## Supported Tools

The validation suite supports all core tools in the multi-agent research system:

- `run_blocking_subagent` - Agent orchestration
- `web_search` - Web search queries  
- `web_fetch` - Web content fetching
- `google_drive_search` - Google Drive document search
- `gmail_search` - Gmail message search
- `gcal_search` - Google Calendar search
- `slack_search` - Slack message search
- `complete_task` - Task completion
- `launch_extended_search_task` - Extended search tasks

## Usage

### Basic Validation

```bash
# Validate research logs in the current directory
bun run validate:logs

# Validate with HAR cross-validation
bun run validate:logs --include-har

# Generate JSON report
bun run validate:report
```

### Usage Analysis

```bash
# Analyze tool usage patterns
bun run analyze:usage

# Save analysis to file
npm run analyze research-logs --output-report analysis.json
```

### CLI Commands

```bash
# Basic validation
tsx src/cli/validate.ts validate data/research-logs

# Validation with HAR files
tsx src/cli/validate.ts validate data/research-logs --include-har

# JSON output
tsx src/cli/validate.ts validate data/research-logs --format json

# Usage analysis
tsx src/cli/validate.ts analyze data/research-logs

# Compare reports
tsx src/cli/validate.ts compare baseline.json current.json
```

## Validation Rules

### run_blocking_subagent
- `prompt`: min 100 chars, max 10,000 chars
- `name`: 1-100 chars, alphanumeric with spaces, underscores, hyphens

### web_search  
- `query`: 1-200 chars, trimmed

### web_fetch
- `url`: valid HTTP/HTTPS URL
- `context`: optional string

### google_drive_search
- `semantic_query`: 1-500 chars
- `api_query`: 1-500 chars  
- `context`: optional string

### complete_task
- `result`: min 100 chars, max 50,000 chars

## Output Examples

### Console Output

```
🔍 Research Squad Validation Suite
Validating tool call schemas against research logs...

================================================================================
VALIDATION RESULTS SUMMARY
================================================================================

Overall Statistics:
  Total Files: 8
  Total Tool Calls: 1176
  Valid Calls: 1131
  Invalid Calls: 45
  Validation Rate: 96.2%
  Execution Time: 3006ms

Tool Distribution:
  web_search                 918 (78.1%) ████████████████░░░░
  complete_task               97 (8.2%) ██░░░░░░░░░░░░░░░░░░
  run_blocking_subagent       89 (7.6%) ██░░░░░░░░░░░░░░░░░░
```

### JSON Report Structure

```json
{
  "metadata": {
    "generatedAt": "2024-01-15T10:30:00.000Z",
    "version": "1.0.0",
    "executionTime": 3006,
    "reportType": "validation"
  },
  "summary": {
    "totalFiles": 8,
    "totalToolCalls": 1176,
    "totalValidCalls": 1131,
    "totalInvalidCalls": 45,
    "overallValidationRate": 96.2
  }
}
```

## Architecture

```
src/validation/
├── schemas/           # Zod schema definitions
│   ├── tool-input-schemas.ts
│   └── validation-result-schemas.ts
├── validators/        # Core validation logic
│   └── tool-validator.ts
├── parsers/          # File parsers
│   ├── json-parser.ts
│   └── har-parser.ts
├── analyzers/        # Statistical analysis
│   └── stats-analyzer.ts
├── reporters/        # Report generation
│   ├── console-reporter.ts
│   └── json-reporter.ts
└── index.ts          # CLI interface
```

## Migration from Python

This TypeScript validation suite replaces the previous Python validation scripts with:

- **Enhanced Type Safety**: Full TypeScript + Zod validation
- **Better Performance**: Parallel processing and efficient parsing
- **Rich Reporting**: Color-coded console output and structured JSON reports
- **HAR Support**: Cross-validation with HTTP request logs
- **CLI Integration**: Integrated with npm scripts and package.json

## Development

### Adding New Tool Types

1. Add schema to `src/validation/schemas/tool-input-schemas.ts`
2. Update `ToolInputSchemas` object
3. Add validation rules in `tool-validator.ts`
4. Update type exports

### Running Tests

```bash
# Run validation on sample data
bun run validate:logs

# Check static analysis
bun run check

# Type checking
bun run type-check
```

## Performance

- Processes 1000+ tool calls in ~3 seconds
- Parallel file processing for large datasets
- Memory-efficient streaming for large files
- Progress reporting for long-running operations

## Error Handling

The validation suite provides detailed error messages with:

- Field-level validation errors
- Source file and line number tracking
- Suggested fixes for common issues
- Warning messages for potential problems