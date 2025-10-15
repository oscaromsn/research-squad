# Application Layers

This directory contains composed application layers that wire together all services and their dependencies.

## Purpose

Centralize dependency composition and provide reusable layer configurations for different contexts (production, testing, development).

## Principles

1. **Single Provide Rule** - Compose all layers into one, provide once at the application edge
2. **Layer Memoization** - Effect ensures each service is constructed exactly once per scope
3. **Dependency Ordering** - Effect automatically resolves the dependency graph
4. **Environment Separation** - Different layers for production, test, and development

## Layer Composition Pattern

```typescript
import { Layer } from "effect";

// Production layer - compose all production services
export const MainLayer = Layer.mergeAll(
  WebSearchService.Default,
  WebFetchService.Default,
  ToolRouter.Default,
  SessionManager.Default,
  BamlClientService.Default,
  MultiAgentOrchestrator.Default
);

// Test layer - use test doubles
export const TestLayer = Layer.mergeAll(
  WebSearchServiceTest,
  WebFetchServiceTest,
  ToolRouterTest,
  SessionManagerTest,
  BamlClientServiceTest,
  MultiAgentOrchestrator.Default  // Can mix real and test services
);
```

## Usage at Application Edge

Provide the layer once at the entry point:

```typescript
// src/main.ts or CLI entry point
import { Effect } from "effect";
import { MainLayer } from "./layers/MainLayer";

const program = Effect.gen(function* () {
  const orchestrator = yield* MultiAgentOrchestrator;
  return yield* orchestrator.processQuery("query", "context");
});

// Provide once at the edge
Effect.runPromise(program.pipe(Effect.provide(MainLayer)))
  .then(console.log)
  .catch(console.error);
```

## Testing with Layers

Tests can provide custom layer configurations:

```typescript
import { Effect } from "effect";
import { describe, it } from "@effect/vitest";
import { TestLayer } from "../layers/TestLayer";

describe("Orchestrator", () => {
  it.effect("should process query", () =>
    Effect.gen(function* () {
      const orchestrator = yield* MultiAgentOrchestrator;
      const result = yield* orchestrator.processQuery("test", "");
      // Assertions...
    }).pipe(Effect.provide(TestLayer))
  );
});
```

## Layer Strategies

### 1. Full Production Layer
All real services with actual external dependencies:
```typescript
export const MainLayer = Layer.mergeAll(/* all live services */);
```

### 2. Full Test Layer
All mocked/test doubles:
```typescript
export const TestLayer = Layer.mergeAll(/* all test services */);
```

### 3. Hybrid Integration Layer
Mix real and test services for integration testing:
```typescript
export const IntegrationLayer = Layer.mergeAll(
  WebSearchServiceTest,     // Mock external API
  WebFetchServiceTest,       // Mock external API
  SessionManager.Default,    // Real service
  MultiAgentOrchestrator.Default  // Real service
);
```

### 4. Development Layer
Real services with development-friendly settings:
```typescript
export const DevLayer = Layer.mergeAll(
  WebSearchService.Default,
  // ... other services
).pipe(
  Layer.provide(ConfigService.of({
    logLevel: "debug",
    timeout: "60 seconds"
  }))
);
```

## Layer Composition Operators

- `Layer.mergeAll(...layers)` - Combine multiple independent layers
- `Layer.provide(layer, deps)` - Provide dependencies to a layer
- `Layer.provideMerge(layer, deps)` - Provide and merge additional dependencies

## Phase 2+ Implementation

This directory will be populated with:
- `MainLayer.ts` - Production application layer
- `TestLayer.ts` - Full test environment layer
- `IntegrationLayer.ts` - Integration testing layer
- `DevLayer.ts` - Development-specific configuration

## Common Patterns

### Conditional Layers
```typescript
import { Layer } from "effect";

export const AppLayer = process.env.NODE_ENV === "test"
  ? TestLayer
  : MainLayer;
```

### Partial Layer Provision
```typescript
// Provide some dependencies locally within a service
const MyServiceLive = Layer.effect(
  MyService,
  Effect.gen(function* () {
    // Acquire dependencies here
    const dependency = yield* Dependency;
    // Return service implementation
  })
).pipe(
  Layer.provide(DependencyLive)  // Provide locally
);
```

### Layer Debugging
```typescript
import { Effect, Logger, LogLevel } from "effect";

const DebugLayer = Logger.replace(
  Logger.defaultLogger,
  Logger.logfmt.pipe(Logger.withMinimumLogLevel(LogLevel.Debug))
);

const AppLayerWithDebug = MainLayer.pipe(Layer.provideMerge(DebugLayer));
```

## Best Practices

1. **Provide Once** - Never call `Effect.provide` multiple times in the same call chain
2. **Compose First** - Build complete layer graphs before providing
3. **Test Isolation** - Each test suite should provide its own layer
4. **Layer Naming** - Use descriptive names: `MainLayer`, `TestLayer`, not `Layer1`, `Layer2`
5. **Dependency Locality** - Provide dependencies as close to usage as possible while maintaining single-provide rule
