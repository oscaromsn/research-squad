# Research Squad Architecture

> Multi-Agent Research System powered by Effect-TS

## Table of Contents

1. [System Overview](#system-overview)
2. [Service Dependency Graph](#service-dependency-graph)
3. [Layer Composition](#layer-composition)
4. [Error Handling Strategy](#error-handling-strategy)
5. [Testing Strategy](#testing-strategy)
6. [Concurrency Model](#concurrency-model)
7. [Observability](#observability)

---

## System Overview

Research Squad is a production-grade multi-agent research system built with Effect-TS. It orchestrates multiple specialized agents to conduct comprehensive research by decomposing queries into parallel sub-tasks.

### Key Architectural Principles

1. **Type-Safe by Construction** - All errors, dependencies, and data types are explicit in the type signature
2. **Dependency Inversion** - Services depend on abstractions (Effect.Service), not concrete implementations
3. **Structured Concurrency** - All concurrent operations are managed with Effect's built-in primitives
4. **Single Responsibility** - Each service has a clear, focused purpose
5. **Test Doubles over Mocks** - Testing uses full service implementations, not method-level mocks

### Technology Stack

- **Effect 3.x** - Functional effect system for TypeScript
- **@effect/schema** - Bidirectional runtime type validation
- **@effect/cli** - Command-line interface framework
- **BAML** - AI agent orchestration and LLM function calling
- **Bun** - Fast JavaScript runtime and package manager

---

## Service Dependency Graph

```
┌──────────────────────────────────────────────────────────────┐
│                     Application Layer                         │
│                        (MainLayer)                            │
└──────────────────────────────────────────────────────────────┘
                              │
                              │ provides
                              ▼
┌──────────────────────────────────────────────────────────────┐
│              MultiAgentOrchestratorService                    │
│                                                               │
│  • processQuery: Coordinates full research pipeline          │
│  • Orchestrates planning, execution, and synthesis           │
└──────────────────────────────────────────────────────────────┘
           │                    │                    │
           │ depends on         │ depends on         │ depends on
           ▼                    ▼                    ▼
┌─────────────────┐  ┌──────────────────┐  ┌───────────────────┐
│ BamlClientSvc   │  │SessionManagerSvc │  │  ToolRouterSvc    │
│                 │  │                  │  │                   │
│ • LLM calls     │  │ • Session state  │  │ • Tool dispatch   │
│ • BAML funcs    │  │ • Lifecycle mgmt │  │ • Validation      │
└─────────────────┘  └──────────────────┘  └───────────────────┘
                                                      │
                                                      │ depends on
                                      ┌───────────────┴───────────────┐
                                      ▼                               ▼
                           ┌──────────────────┐           ┌──────────────────┐
                           │ WebSearchService │           │ WebFetchService  │
                           │                  │           │                  │
                           │ • Brave Search   │           │ • HTTP fetching  │
                           │ • Result parsing │           │ • Content extract│
                           └──────────────────┘           └──────────────────┘
```

### Service Descriptions

#### MultiAgentOrchestratorService
**Purpose:** Top-level coordinator for multi-agent research workflows

**Responsibilities:**
- Determine if research is needed (via BAML)
- Plan research strategy and generate subagent tasks
- Execute subagents with bounded concurrency
- Synthesize findings into final report
- Manage session lifecycle transitions

**Dependencies:** `BamlClientService`, `SessionManagerService`, `ToolRouterService`

#### BamlClientService
**Purpose:** Wrapper around BAML-generated LLM function client

**Responsibilities:**
- Call BAML functions with automatic error handling
- Validate LLM responses against schemas
- Provide specialized methods for research functions

**Dependencies:** None (leaf service)

#### SessionManagerService
**Purpose:** Session state management with state machine validation

**Responsibilities:**
- Create and track research sessions
- Validate state transitions (planning → executing → synthesizing → completed)
- Store agent findings and synthesized results
- Maintain active sessions and history

**Dependencies:** None (uses `Ref` for concurrent-safe state)

#### ToolRouterService
**Purpose:** Routes tool calls to appropriate service implementations

**Responsibilities:**
- Validate tool inputs against schemas
- Dispatch to WebSearchService or WebFetchService
- Provide tool metadata for agents

**Dependencies:** `WebSearchService`, `WebFetchService`

#### WebSearchService & WebFetchService
**Purpose:** External data retrieval services

**Responsibilities:**
- WebSearchService: Brave Search API integration
- WebFetchService: HTTP content fetching with extraction

**Dependencies:** None (leaf services)

#### MetricsService
**Purpose:** Application observability and monitoring

**Responsibilities:**
- Track query counts, durations, success rates
- Maintain active session gauges
- Export metrics for Prometheus

**Dependencies:** None (uses `Ref` for state)

---

## Layer Composition

Effect's Layer system provides composable, memoized service construction. All services are provided via layers, ensuring single instantiation and proper resource cleanup.

### Layer Hierarchy

```typescript
// src/layers/AppLayer.ts

// 1. Leaf services (no dependencies)
const WebServicesLayer = Layer.mergeAll(
  WebSearchService.Default,
  WebFetchService.Default
);

// 2. Services depending on leaf services
const ToolRoutingLayer = ToolRouterService.Default; // depends on WebServices

// 3. Independent services
const SessionLayer = SessionManagerService.Default;
const BamlLayer = BamlClientService.Default;
const InfrastructureLayer = MetricsService.Default;

// 4. Top-level orchestration (depends on all)
const OrchestrationLayer = MultiAgentOrchestratorService.Default;

// 5. Complete application layer
export const MainLayer = Layer.mergeAll(
  WebServicesLayer,
  ToolRoutingLayer,
  SessionLayer,
  BamlLayer,
  InfrastructureLayer,
  OrchestrationLayer
);
```

### Critical Pattern: Single Effect.provide

**MANDATORY:** Compose all layers first, then provide **ONCE** at the application's edge.

```typescript
// ✅ CORRECT - Single provide call
const main = Command.run(cli, config).pipe(
  Effect.provide(Layer.mergeAll(MainLayer, NodeContext.layer))
);

// ❌ WRONG - Multiple provide calls break memoization
const main = Effect.gen(function* () {
  yield* effect1.pipe(Effect.provide(Layer1));  // ❌ Creates scope 1
  yield* effect2.pipe(Effect.provide(Layer2));  // ❌ Creates scope 2
});
```

### Why This Matters

- **Memoization**: Services are constructed once and reused
- **Lifecycle**: Resources are managed in a single scope
- **Testability**: Easy to swap MainLayer for TestAppLayer

---

## Error Handling Strategy

Effect distinguishes between **expected failures** (errors in the error channel) and **unexpected defects** (unrecoverable bugs).

### Error Types

All domain errors extend `Data.TaggedError` for exhaustive pattern matching:

```typescript
// src/domain/errors.ts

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

export class SessionNotFoundError extends Data.TaggedError("SessionNotFoundError")<{
  readonly sessionId: string;
}> {}
```

### Expected Errors (Failures)

Handled via Effect's typed error channel:

```typescript
type Effect<A, E, R> = {
  //        ^ Explicit error types
}

// Handle specific error tags
orchestrator.processQuery(query, context).pipe(
  Effect.catchTag("BamlExecutionError", (error) => {
    // Retry with backoff
    return Effect.retry(llmRetry);
  }),
  Effect.catchTag("OrchestrationError", (error) => {
    // Log and provide fallback
    return Effect.succeed(fallbackResult);
  })
);
```

### Unexpected Errors (Defects)

Use `Effect.die` for bugs and contract violations:

```typescript
// BAML response doesn't match schema? That's a bug!
return yield* Effect.die(
  new BamlParseError({
    functionName,
    rawOutput,
    parseError
  })
);
```

### Recovery Strategies

| Error Type | Strategy | Implementation |
|-----------|----------|---------------|
| `BamlExecutionError` | Exponential backoff retry (2x) | `Effect.retry(llmRetry)` |
| `ToolRoutingError` | Retry with circuit breaker | Cockatiel breaker + retry |
| `SessionStateError` | Fail fast (invalid transition) | No retry |
| `OrchestrationError` | Log and escalate | Fail with context |
| `BamlParseError` | Die (defect) | `Effect.die` |

---

## Testing Strategy

### Three-Layer Testing Approach

#### 1. Unit Tests (Fast, Isolated)
Test individual service methods with test doubles.

```typescript
// src/services/__tests__/SessionManagerService.test.ts

describe("SessionManagerService", () => {
  // Use in-memory test layer
  const TestLayer = SessionManagerService.Default;

  it.effect("should create session with valid ID", () =>
    Effect.gen(function* () {
      const manager = yield* SessionManagerService;
      const session = yield* manager.createSession("test query", "");

      assert.match(session.sessionId, /^[a-f0-9-]{36}$/);
      assert.strictEqual(session.status, "initializing");
    }).pipe(Effect.provide(TestLayer))
  );
});
```

#### 2. Integration Tests (Medium, Controlled)
Test service interactions with TestAppLayer.

```typescript
// src/services/__tests__/MultiAgentOrchestratorService.integration.test.ts

describe("MultiAgentOrchestrator - Integration", () => {
  // TestAppLayer provides mock BAML, real other services
  const TestLayer = Layer.provide(
    MultiAgentOrchestratorService.Default,
    TestAppLayer
  );

  it.effect("should coordinate full research pipeline", () =>
    Effect.gen(function* () {
      const orchestrator = yield* MultiAgentOrchestratorService;
      const session = yield* orchestrator.processQuery("test", "");

      assert.strictEqual(session.status, "completed");
    }).pipe(Effect.provide(TestLayer))
  );
});
```

#### 3. Contract Tests (Slow, Real Dependencies)
Test against real BAML/LLM with production layers.

### Test Doubles Pattern

Test doubles are full service implementations, not mocks:

```typescript
// src/services/__tests__/TestDoubles.ts

export const BamlClientServiceTest = Layer.succeed(
  BamlClientService,
  BamlClientService.of({
    determineResearchNeed: (query, context, date) =>
      Effect.succeed({
        needs_research: true,
        reasoning: "Test reasoning",
        estimated_complexity: "straightforward",
        // ... complete mock response
      }),
    // ... implement full contract
  })
);
```

**Benefits:**
- Type-safe: Compiler enforces test/prod parity
- No mocking framework needed
- Test realistic workflows
- Easy to reason about

---

## Concurrency Model

Effect provides **structured concurrency** - parent fibers automatically manage child fiber lifecycles.

### Bounded Concurrency

```typescript
// Execute subagents with concurrency limit
yield* Effect.forEach(
  tasks,
  (task) => executeTask(task),
  { concurrency: 3 }  // Max 3 concurrent tasks
);
```

### Benefits

- **Automatic Cleanup**: If parent is interrupted, all children are cancelled
- **Resource Safety**: Bounded concurrency prevents API overload
- **Error Handling**: Collect partial successes with `Effect.either`

### Concurrency Primitives

| Primitive | Use Case | Example |
|-----------|----------|---------|
| `Effect.forEach` | Parallel mapping with concurrency bound | Subagent execution |
| `Effect.all` | Run effects in parallel | Independent API calls |
| `Ref` | Concurrent-safe mutable state | Session storage |
| `Semaphore` | Limit concurrent access | Rate limiting |
| `Queue` | Producer-consumer patterns | Task distribution |

---

## Observability

### Structured Logging

All services use Effect's logging infrastructure:

```typescript
yield* Effect.logInfo("Query processing started", {
  sessionId,
  queryLength: query.length
});
```

**Benefits:**
- Structured context (not string concatenation)
- Log levels: logDebug, logInfo, logWarning, logError
- Annotations propagate through call stack

### Distributed Tracing

Every Effect can be traced with `Effect.withSpan`:

```typescript
orchestrator.processQuery(query, context).pipe(
  Effect.withSpan("processQuery", {
    attributes: { query, contextLength: context.length }
  })
);
```

**Integration:** OpenTelemetry export to Jaeger/Datadog

### Metrics

`MetricsService` tracks key performance indicators:

- **Counters**: queries_processed_total, queries_failed_total
- **Histograms**: query_duration_seconds, task_duration_seconds
- **Gauges**: active_sessions

**Export:** Prometheus scraping endpoint

---

## Deployment Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Docker Container                      │
│                                                          │
│  ┌────────────────┐          ┌──────────────────────┐  │
│  │ Research Squad │          │  BAML Runtime        │  │
│  │ (Bun runtime)  │  ◄────►  │  (LLM Functions)     │  │
│  └────────────────┘          └──────────────────────┘  │
│         │                                               │
│         │ exports traces                                │
│         ▼                                               │
│  ┌────────────────┐                                    │
│  │ OpenTelemetry  │                                    │
│  │  Collector     │                                    │
│  └────────────────┘                                    │
└─────────────────────────────────────────────────────────┘
         │
         │ sends to
         ▼
┌─────────────────────────────────────────────────────────┐
│              Observability Stack                        │
│                                                          │
│  ┌──────────┐   ┌──────────┐   ┌──────────────┐       │
│  │  Jaeger  │   │Prometheus│   │  Grafana     │       │
│  │ (Traces) │   │ (Metrics)│   │ (Dashboard)  │       │
│  └──────────┘   └──────────┘   └──────────────┘       │
└─────────────────────────────────────────────────────────┘
```

### Health Checks

- `/health` - Overall system health
- `/ready` - Readiness for traffic (dependencies available)

### Resource Cleanup

All resources managed with `Effect.acquireRelease` or `Layer.scoped`:

```typescript
const DatabaseServiceLive = Layer.scoped(
  Effect.gen(function* () {
    // Acquire connection pool
    const pool = yield* Effect.acquireRelease(
      createPool(),
      (pool) => Effect.promise(() => pool.end())
    );

    return { query: (sql) => /* ... */ };
  })
);
```

**Guarantee:** Release always runs, even on interruption.

---

## Migration Status

This system was migrated from promise-based TypeScript to Effect-TS following a comprehensive 5-phase plan:

- ✅ **Phase 1:** Domain models migrated to `@effect/schema`
- ✅ **Phase 2:** Services refactored with Effect.Service pattern
- ✅ **Phase 3:** Core logic converted to Effect.gen
- ✅ **Phase 4:** Observability infrastructure added
- ✅ **Phase 5:** CLI refactored, legacy code removed, deployment configs added

**Result:** Production-grade Effect-native application with:
- Zero `any` types
- Explicit error handling
- Structured concurrency
- Complete observability
- Testable architecture

---

## Further Reading

- [Effect Documentation](https://effect.website/)
- [DEVELOPMENT.md](./DEVELOPMENT.md) - Developer guide
- [Anthropic's Multi-Agent Implementation Post](./implementation-blogpost.md)
- [@effect/schema Guide](https://effect.website/docs/schema/introduction)
- [@effect/cli Documentation](https://effect.website/docs/cli/introduction)
