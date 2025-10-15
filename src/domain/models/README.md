# Domain Models

This directory contains all domain data structures defined using `@effect/schema`.

## Purpose

Define the core business entities and value objects using Effect Schema, which provides:
- Runtime validation
- Type generation
- Serialization/deserialization
- Bidirectional transformations
- JSON schema generation

## Principles

1. **Schema as Single Source of Truth** - One schema definition for types, validation, and serialization
2. **Branded Types** - Use nominal typing for domain-specific types (e.g., `UserId`, `SessionId`)
3. **Validation at Boundaries** - Parse untrusted data (API responses, user input) with schemas
4. **Immutable Data** - Use `Schema.Class` for immutable domain entities

## Example Structure

```typescript
import { Schema, Brand } from "effect";

// Branded type for type safety
export type SessionId = string & Brand.Brand<"SessionId">;
export const SessionId = Schema.String.pipe(
  Schema.pattern(/^[a-f0-9-]+$/),
  Schema.brand("SessionId")
);

// Domain entity using Schema.Class
export class ResearchSession extends Schema.Class<ResearchSession>("ResearchSession")({
  sessionId: SessionId,
  query: Schema.NonEmpty,
  status: Schema.Literal("initializing", "planning", "executing", "completed"),
  createdAt: Schema.Date,
  agentFindings: Schema.Array(AgentFinding),
}) {}

// Simple data structure
export const QueryType = Schema.Literal(
  "straightforward",
  "breadth_first",
  "depth_first",
  "high_complexity"
);
```

## Usage

Schemas are used for validation and type generation:

```typescript
import { Schema } from "effect";
import { ResearchSession } from "./ResearchSession";

// Decode unknown data (parse and validate)
const parseSession = (data: unknown) =>
  Schema.decodeUnknown(ResearchSession)(data);

// Types are automatically inferred
type Session = typeof ResearchSession.Type;
```

## Phase 1 Implementation

This directory will be populated during Phase 1 with schema definitions:
- QueryType
- ResearchNeed
- ResearchStrategy
- SubagentTask
- SubagentResult
- SynthesizedResult
- ResearchSession
- AgentFinding
- Tool schemas (WebSearchInput, WebSearchResult, etc.)

## Migration from Zod

Existing Zod schemas will be migrated to Effect Schema:
- `z.object()` → `Schema.Struct()` or `Schema.Class()`
- `z.string()` → `Schema.String`
- `z.number()` → `Schema.Number`
- `z.enum()` → `Schema.Literal()` or `Schema.TaggedEnum`
- `.min(0).max(1)` → `.pipe(Schema.between(0, 1))`
