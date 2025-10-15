# Domain Errors

This directory contains all typed error definitions for the research-squad system using Effect's `Data.TaggedError`.

## Purpose

Define expected, recoverable failure modes as strongly-typed error classes that can be exhaustively pattern-matched and handled explicitly in the error channel.

## Principles

1. **Errors are Values** - All failures are represented as typed data, not thrown exceptions
2. **Discriminated Unions** - Each error has a unique `_tag` field for pattern matching
3. **Rich Context** - Errors carry specific, typed context (not just string messages)
4. **Semantic Clarity** - Error names indicate the failure domain (orchestration, execution, validation)

## Example Structure

```typescript
import { Data } from "effect";

export class BamlExecutionError extends Data.TaggedError("BamlExecutionError")<{
  readonly functionName: string;
  readonly input: unknown;
  readonly cause: unknown;
}> {}

export class OrchestrationError extends Data.TaggedError("OrchestrationError")<{
  readonly phase: "planning" | "execution" | "synthesis";
  readonly reason: string;
  readonly context?: Record<string, unknown>;
}> {}
```

## Usage

Errors are used in Effect type signatures to make failure modes explicit:

```typescript
// Effect.Effect<SuccessType, ErrorType, RequirementsType>
function myFunction(): Effect.Effect<string, BamlExecutionError | OrchestrationError> {
  // ...
}
```

## Phase 1 Implementation

This directory will be populated during Phase 1 with error definitions from the refactoring plan:
- BamlExecutionError
- BamlParseError
- OrchestrationError
- SubagentExecutionError
- ToolRoutingError
- ToolValidationError
- SessionNotFoundError
- SessionStateError
- ValidationError
