# BAML Schema Patterns and Type Safety Guide

## Overview

This document describes the architectural patterns for integrating BAML-generated types with Effect-TS schemas in the Research Squad codebase. These patterns ensure runtime type safety while maintaining compatibility with external BAML type generation.

**Last Updated:** 2025-10-20
**Phase:** Post-Remediation (Phases 1-3 Complete)

---

## Table of Contents

1. [The Dual-Schema Pattern](#the-dual-schema-pattern)
2. [Why Two Schema Types?](#why-two-schema-types)
3. [Usage Guidelines](#usage-guidelines)
4. [Validation Patterns](#validation-patterns)
5. [Service Boundary Design](#service-boundary-design)
6. [Common Pitfalls](#common-pitfalls)
7. [Migration from Legacy Patterns](#migration-from-legacy-patterns)

---

## The Dual-Schema Pattern

### Architecture Overview

The codebase uses **two complementary schema definitions** for each BAML type:

```typescript
// File: src/domain/models/baml-types.ts

// 1. CLASS SCHEMA - Creates branded instances with methods
export class BamlResearchStrategy extends Schema.Class<BamlResearchStrategy>(
  "BamlResearchStrategy"
)({
  query_type: BamlComplexity,
  approach: Schema.String.pipe(Schema.minLength(1)),
  subagent_count: Schema.Number.pipe(Schema.int(), Schema.between(1, 20)),
  // ... other fields
}) {}

// 2. STRUCTURAL SCHEMA - Validates plain objects
export const BamlResearchStrategyStruct = Schema.Struct({
  query_type: BamlComplexity,
  approach: Schema.String.pipe(Schema.minLength(1)),
  subagent_count: Schema.Number.pipe(Schema.int(), Schema.between(1, 20)),
  // ... same fields as Class schema
});
```

### Schema Type Comparison

| Aspect                | Class Schema (`Schema.Class`)       | Struct Schema (`Schema.Struct`)     |
| :-------------------- | :---------------------------------- | :---------------------------------- |
| **Creates**           | Branded class instances             | Plain validated objects             |
| **Type Safety**       | Nominal (brand prevents mixing)     | Structural (duck typing)            |
| **Instance Methods**  | ✅ Can add methods                  | ❌ No methods                        |
| **Equal/Hash**        | ✅ Automatic via Effect             | ❌ Manual implementation required    |
| **Accepts**           | Only instances of the class         | Any structurally compatible object  |
| **Use Case**          | Domain entities, rich behavior      | Storage, serialization, boundaries  |

---

## Why Two Schema Types?

### Problem: Class Schemas Don't Accept Plain Objects

```typescript
// ❌ BREAKS: Class schema rejects plain BAML objects
const rawBamlData = {
  query_type: "straightforward",
  approach: "single_agent",
  subagent_count: 1,
  // ... from BAML
};

new ResearchSession({
  strategy: rawBamlData, // ❌ ParseError: Expected BamlResearchStrategy instance
  // ...
});
```

**Error:**
```
ParseError: Expected BamlResearchStrategy, actual {"approach":"...","query_type":"..."}
```

### Solution: Use Structural Schemas at Boundaries

```typescript
// ✅ WORKS: Structural schema accepts plain objects
export class ResearchSession extends Schema.Class<ResearchSession>(
  "ResearchSession"
)({
  strategy: Schema.optional(BamlResearchStrategyStruct), // ✅ Accepts plain objects
  agentFindings: Schema.Array(BamlAgentFindingStruct),   // ✅ Accepts plain arrays
  // ...
}) {}
```

---

## Usage Guidelines

### Rule 1: Struct Schemas for Storage

**Use structural schemas when:**
- Storing data in ResearchSession
- Accepting data from BAML functions
- Serializing/deserializing JSON
- Crossing service boundaries

```typescript
// ✅ CORRECT: ResearchSession uses Struct schemas
export class ResearchSession extends Schema.Class<ResearchSession>(
  "ResearchSession"
)({
  researchNeed: Schema.optional(BamlResearchDecisionStruct),
  strategy: Schema.optional(BamlResearchStrategyStruct),
  agentFindings: Schema.Array(BamlAgentFindingStruct),
  // ...
}) {}
```

### Rule 2: Class Schemas for Domain Logic

**Use class schemas when:**
- Building domain entities with behavior
- Creating validated instances for business logic
- Requiring nominal type safety (preventing mixing)
- Adding methods or computed properties

```typescript
// ✅ CORRECT: Rich domain entity with methods
export class ValidatedStrategy extends Schema.Class<ValidatedStrategy>(
  "ValidatedStrategy"
)({
  query_type: BamlComplexity,
  approach: Schema.String,
  subagent_count: Schema.Number,
  // ... fields
}) {
  // Methods available on instances
  isHighComplexity(): boolean {
    return this.query_type === "high_complexity";
  }

  estimatedCost(): number {
    return this.subagent_count * this.total_tool_calls * 0.01;
  }
}
```

### Rule 3: Service Interfaces Accept Raw Types

**Service method signatures:**

```typescript
// ✅ CORRECT: Accept raw BAML types at boundaries
export class SessionManagerService extends Effect.Service<SessionManagerService>()(
  "SessionManagerService",
  {
    effect: Effect.gen(function* () {
      return {
        updateSessionStrategy: (
          sessionId: SessionId,
          strategy: ResearchStrategy // Raw BAML type (plain object)
        ): Effect.Effect<ResearchSession, SessionNotFoundError> =>
          Effect.gen(function* () {
            // ResearchSession validates via BamlResearchStrategyStruct
            const updated = new ResearchSession({
              ...session,
              strategy, // ✅ Validated automatically
            });
            return updated;
          }),
      };
    }),
  }
) {}
```

**Why:** This keeps services decoupled from schema implementation details. The ResearchSession schema handles validation.

---

## Validation Patterns

### Pattern 1: Automatic Validation (Recommended)

Let ResearchSession schema validate BAML data during construction:

```typescript
// ✅ RECOMMENDED: Automatic validation
const session = yield* sessionManager.completeSession(
  sessionId,
  synthesizedResult,
  findings // Raw AgentFinding[] from BAML
);

// Validation happens inside SessionManagerService:
const updated = new ResearchSession({
  ...existing,
  agentFindings: findings, // ✅ BamlAgentFindingStruct validates automatically
  synthesizedResult,
  status: "completed",
});
```

**Benefits:**
- Single source of truth (ResearchSession schema)
- No duplicate validation logic
- Cleaner service code

### Pattern 2: Explicit Validation (When Needed)

Use validation helpers from `baml-types.ts` when you need to fail fast:

```typescript
import { validateAgentFinding, validateResearchStrategy } from "@/domain/models/baml-types.js";

// ✅ Use when you need typed validation errors
try {
  const validatedStrategy = validateResearchStrategy(rawStrategy);
  // validatedStrategy is now a BamlResearchStrategy instance
} catch (error) {
  // Handle ParseError
}
```

**When to use:**
- Pre-flight validation before expensive operations
- Providing specific error feedback to users
- Testing/debugging validation rules

### Pattern 3: Effect-Native Validation

For integration with Effect pipelines:

```typescript
import { ValidationService } from "@/validation/ValidationService.effect.js";

const validated = Effect.gen(function* () {
  const validationService = yield* ValidationService;

  // Returns Effect with typed error channel
  yield* validationService.validateResearchStrategy(strategy);
  // ✅ Strategy is valid, continue

  yield* validationService.validateAgentFinding(finding);
  // ✅ Finding is valid
});
```

**Benefits:**
- Composable with other Effect operations
- Typed error channels
- Automatic resource cleanup

---

## Service Boundary Design

### Architecture Decision: Raw Types at Boundaries

```typescript
// Service Interface (accepts raw BAML types)
export interface SessionManagerContract {
  updateSessionStrategy(
    sessionId: SessionId,
    strategy: ResearchStrategy // ← Raw BAML type (from baml_client/types.ts)
  ): Effect.Effect<ResearchSession, SessionNotFoundError>;

  addAgentFinding(
    sessionId: SessionId,
    finding: AgentFinding // ← Raw BAML type
  ): Effect.Effect<void, SessionNotFoundError>;
}

// Implementation (validates via ResearchSession)
const SessionManagerServiceLive = Layer.effect(
  SessionManagerService,
  Effect.gen(function* () {
    const sessions = yield* Ref.make<HashMap.HashMap<SessionId, ResearchSession>>(
      HashMap.empty()
    );

    return {
      updateSessionStrategy: (sessionId, strategy) =>
        Effect.gen(function* () {
          const session = yield* getSession(sessionId);

          // Validation happens HERE via ResearchSession schema
          const updated = new ResearchSession({
            ...session,
            strategy, // BamlResearchStrategyStruct validates this
            updatedAt: DateTime.unsafeNow(),
          });

          yield* Ref.update(sessions, HashMap.set(sessionId, updated));
          return updated;
        }),
    };
  })
);
```

**Why This Pattern:**
1. **Decoupling:** Services don't depend on schema implementation
2. **Flexibility:** Can change validation strategy without changing interfaces
3. **Clarity:** Validation happens at state boundaries (ResearchSession construction)
4. **Testing:** Test doubles can use plain objects without schema dependencies

---

## Common Pitfalls

### ❌ Pitfall 1: Using Class Schema in ResearchSession

```typescript
// ❌ WRONG: Class schema in storage
export class ResearchSession extends Schema.Class<ResearchSession>(
  "ResearchSession"
)({
  strategy: Schema.optional(BamlResearchStrategy), // ❌ Class schema
  // ...
}) {}

// Breaks when accepting plain BAML objects:
const session = new ResearchSession({
  strategy: rawBamlStrategy, // ❌ ParseError!
});
```

**Fix:** Use structural schema:
```typescript
strategy: Schema.optional(BamlResearchStrategyStruct), // ✅ Struct schema
```

### ❌ Pitfall 2: Mismatched Optionality

```typescript
// ❌ WRONG: Schema field is required but BAML type has it optional
export class BamlAgentFinding extends Schema.Class<BamlAgentFinding>(
  "BamlAgentFinding"
)({
  source_quality_notes: Schema.NullOr(Schema.String), // ❌ Required
  // ...
}) {}

// BAML type definition:
interface AgentFinding {
  source_quality_notes?: string | null; // ← Optional in BAML
}
```

**Error:**
```
Property 'source_quality_notes' is optional in type 'AgentFinding'
but required in type 'BamlAgentFinding'.
```

**Fix:** Make schema field optional:
```typescript
source_quality_notes: Schema.optional(Schema.NullOr(Schema.String)), // ✅
```

**Rule:** Schema optionality MUST exactly match BAML type definition.

### ❌ Pitfall 3: Explicit Validation Before Session Construction

```typescript
// ❌ ANTI-PATTERN: Redundant validation
const validatedFindings = validateAgentFindings(findings); // Unnecessary

const session = yield* sessionManager.completeSession(
  sessionId,
  result,
  validatedFindings // Already validated by ResearchSession schema!
);
```

**Fix:** Let ResearchSession validate:
```typescript
// ✅ CORRECT: Single validation at construction
const session = yield* sessionManager.completeSession(
  sessionId,
  result,
  findings // ResearchSession validates via BamlAgentFindingStruct
);
```

---

## Migration from Legacy Patterns

### Migrating from `Schema.Unknown`

**Before (Anti-Pattern):**
```typescript
export class ResearchSession extends Schema.Class<ResearchSession>(
  "ResearchSession"
)({
  strategy: Schema.optional(Schema.Unknown), // ❌ No type safety
  agentFindings: Schema.Array(Schema.Unknown), // ❌ No validation
  // ...
}) {}
```

**After (Type-Safe):**
```typescript
import {
  BamlResearchStrategyStruct,
  BamlAgentFindingStruct,
} from "./baml-types.js";

export class ResearchSession extends Schema.Class<ResearchSession>(
  "ResearchSession"
)({
  strategy: Schema.optional(BamlResearchStrategyStruct), // ✅ Validated
  agentFindings: Schema.Array(BamlAgentFindingStruct),   // ✅ Validated
  // ...
}) {}
```

### Migrating from Exception-Based Validation

**Before (Legacy ValidationService):**
```typescript
import { ValidationService } from "@/validation/ValidationService.js"; // Deprecated

try {
  validationService.validateResearchStrategy(strategy);
  // Success - continue
} catch (error) {
  console.error("Validation failed:", error);
  throw error;
}
```

**After (Effect-Native ValidationService):**
```typescript
import { ValidationService } from "@/validation/ValidationService.effect.js";

const program = Effect.gen(function* () {
  const validationService = yield* ValidationService;

  // Returns Effect with typed error channel
  yield* validationService.validateResearchStrategy(strategy);

  // Automatic error handling via Effect error channel
}).pipe(
  Effect.catchTag("ResearchStrategyValidationError", (error) =>
    Effect.log(`Strategy validation failed: ${error.reason}`)
  )
);
```

**See:** [VALIDATION_MIGRATION.md](./VALIDATION_MIGRATION.md) for complete migration guide.

---

## Summary: Decision Matrix

| Scenario                                    | Use This Pattern                      |
| :------------------------------------------ | :------------------------------------ |
| Storing BAML data in ResearchSession        | `BamlTypeStruct` (structural)         |
| Service method accepts BAML output          | Raw BAML type (plain object)          |
| Creating rich domain entity with methods    | `Schema.Class` with methods           |
| Need nominal type safety (brand)            | `Schema.Class` with brand             |
| Validating at service boundary              | Automatic via ResearchSession schema  |
| Pre-flight validation for early feedback    | Explicit `validateX()` helpers        |
| Validation in Effect pipeline               | `ValidationService.effect.ts`         |

---

## References

- [Effect Schema Documentation](https://effect.website/docs/schema/introduction)
- [BAML Type Generation](https://docs.boundaryml.com/docs/snippets/clients/typescript)
- [ARCHITECTURE.md](./ARCHITECTURE.md) - Overall system architecture
- [VALIDATION_MIGRATION.md](./VALIDATION_MIGRATION.md) - ValidationService migration guide
- [Code Review Report](../code-review-report.md) - Original remediation requirements

---

**Last Reviewed:** 2025-10-20
**Status:** ✅ Production-Ready (Post-Phases 1-3)
