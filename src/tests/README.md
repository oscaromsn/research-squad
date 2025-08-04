# BAML Multi-Agent Research System Tests

This directory contains comprehensive integration tests for the BAML-based multi-agent research system, validating both individual components and end-to-end workflows.

## Test Structure

### Integration Tests

#### `baml-functions.test.ts`
Tests individual BAML function implementations:

- **General Assistant Functions**
  - `DetermineResearchNeed` - Research necessity evaluation
  - Query classification and complexity assessment
  - Simple vs. complex query differentiation

- **Research Lead Agent Functions**
  - `PlanResearchStrategy` - Strategic planning
  - `GenerateSubagentTasks` - Task delegation
  - `SynthesizeFindings` - Report synthesis

- **Research Subagent Functions**
  - `ExecuteResearchTask` - Individual agent execution
  - Tool usage patterns and effectiveness
  - OODA loop methodology validation

- **Citations Agent Functions**
  - `AddCitations` - Citation integration
  - Source formatting and reference management

#### `orchestrator.test.ts`
Tests complete end-to-end research workflows:

- **Simple Query Workflows**
  - Conversational query handling
  - Basic factual question processing

- **Straightforward Research Workflows**
  - Single-agent focused research
  - Technical documentation queries

- **Breadth-First Research Workflows**
  - Multi-country/multi-topic comparisons
  - Parallel agent coordination

- **Depth-First Research Workflows**
  - Multi-perspective analysis
  - Complex impact assessments

- **High-Complexity Research Workflows**
  - Multi-faceted strategic questions
  - Comprehensive analysis requirements

- **Error Handling and Recovery**
  - Partial agent failure scenarios
  - Malformed input handling

- **Session Management**
  - Metadata tracking and validation
  - Session uniqueness and state management

- **Quality Validation**
  - Research output quality assessment
  - Source validation and scoring

- **Configuration Options**
  - Agent count limitations
  - Timeout and performance settings

#### `validation-compatibility.test.ts`
Tests compatibility with existing research logs and validation systems:

- **Research Log Compatibility**
  - Existing JSON log structure validation
  - Tool call pattern extraction and analysis
  - Schema compatibility verification

- **BAML Output Validation**
  - Mock output structure validation
  - Type safety and schema compliance
  - Cross-validation with Zod schemas

- **Schema Compatibility**
  - Existing data structure support
  - Tool call format validation
  - Legacy format migration

- **Cross-Validation with Existing System**
  - Research session completeness
  - Quality assessment accuracy
  - Integration point validation

## Running Tests

### All Integration Tests
```bash
bun run test:jest
```

### Specific Test Suites
```bash
# Individual BAML functions
bun run test:integration -- baml-functions

# End-to-end workflows  
bun run test:integration -- orchestrator

# Validation compatibility
bun run test:integration -- validation-compatibility
```

### Development Testing
```bash
# Watch mode for active development
bun run test:watch

# Coverage reports
bun run test:coverage
```

## Test Configuration

### Timeouts
- Individual function tests: 30 seconds
- End-to-end workflow tests: 2 minutes
- Validation tests: 30 seconds

### Environment
- Tests run in isolated Node.js environment
- Console output is mocked to reduce noise
- Error and warning logs are preserved for debugging

### Mock Data
Tests use a combination of:
- Real BAML function calls (for integration testing)
- Mock data structures (for validation testing)
- Existing research logs (for compatibility testing)

## Test Data Sources

### Research Logs
Tests validate against existing research logs in `data/research-logs/`:
- `i.json` through `viii.json` - Historical research sessions
- Tool call patterns and structures
- Agent coordination examples

### Mock Scenarios
- Climate policy research
- Technology analysis
- Multi-country comparisons
- Academic research queries

## Quality Validation

### Coverage Requirements
- All BAML functions must have integration tests
- All orchestration workflows must be covered
- Error scenarios must be tested
- Compatibility with existing data must be verified

### Success Criteria
- All BAML functions produce valid, structured outputs
- End-to-end workflows complete successfully
- Quality scores meet minimum thresholds
- Existing data compatibility is maintained
- Error handling is robust and informative

## Development Guidelines

### Adding New Tests
1. Place in appropriate test file based on scope
2. Use descriptive test names following existing patterns
3. Include both success and failure scenarios
4. Validate both structure and content quality
5. Use appropriate timeouts for LLM calls

### Test Structure
```typescript
describe("Feature Category", () => {
  describe("Specific Component", () => {
    it("should perform specific behavior", async () => {
      // Arrange
      const input = createMockInput();
      
      // Act
      const result = await functionUnderTest(input);
      
      // Assert
      expect(result).toBeDefined();
      expect(result.property).toBe(expectedValue);
    }, timeout);
  });
});
```

### Mock Data Creation
- Use realistic data that reflects actual usage patterns
- Ensure mock data passes validation schemas
- Include edge cases and boundary conditions
- Test both valid and invalid inputs

## Integration with CI/CD

Tests are designed to run in CI environments:
- No external dependencies required
- Deterministic outcomes where possible
- Comprehensive error reporting
- Performance benchmarking capabilities

### CI Commands
```bash
# Quick validation (no LLM calls)
bun run test:integration -- validation-compatibility

# Full integration testing (includes LLM calls)
bun run test:integration

# Coverage reporting for CI
bun run test:coverage --ci
```

## Troubleshooting

### Common Issues

**BAML Generation Errors**
```bash
bun run baml:generate
```

**TypeScript Compilation Issues**
```bash
bun run type-check
```

**Test Timeouts**
- Increase timeout values for slow networks
- Check API key configuration
- Verify BAML client setup

### Debug Mode
```bash
# Run tests with detailed output
bun run test:jest --verbose

# Run specific test with debugging
bun run test:jest -- --testNamePattern="specific test name"
```

## Future Enhancements

### Planned Test Additions
- Performance benchmarking tests
- Stress testing with high agent counts
- API rate limit handling
- Multi-language query support
- Custom tool integration testing

### Monitoring Integration
- Quality score tracking over time
- Performance regression detection
- Success rate monitoring
- Error pattern analysis

This testing framework ensures the BAML implementation maintains compatibility with the existing system while providing robust validation of new capabilities and enhanced error handling.