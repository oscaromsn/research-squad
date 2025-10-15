# Services Layer

This directory contains the service layer implementation using Effect's dependency injection system.

## Structure

```
services/
├── interfaces/       # Service contracts (Effect.Service definitions)
├── implementations/  # Production implementations (Live Layers)
└── test-doubles/     # Test implementations (Test/Mock Layers)
```

## Purpose

Organize business logic into composable, testable services with explicit dependencies.

## Principles

1. **Interface-First** - Define contracts before implementations
2. **Dependency Injection** - Services declare their dependencies explicitly
3. **Layer Composition** - Build complex services from simpler ones
4. **Testability** - Test doubles enable isolated testing

## Service Definition Pattern

Services use the modern `Effect.Service` class-based pattern:

```typescript
// interfaces/EmailService.ts
import { Effect } from "effect";

export class EmailService extends Effect.Service<EmailService>()("app/EmailService", {
  dependencies: [SmtpClient.Default],
  effect: Effect.gen(function* () {
    const smtp = yield* SmtpClient;

    return {
      send: (to: string, body: string): Effect.Effect<void, SendError> =>
        smtp.send({ to, body })
    };
  })
}) {}
```

## Live Implementation Pattern

Production implementations are provided via Layers:

```typescript
// implementations/EmailServiceLive.ts
import { Layer } from "effect";

export const EmailServiceLive = EmailService.Default;
// Dependencies are automatically wired from the service definition
```

## Test Double Pattern

Test implementations provide controlled behavior:

```typescript
// test-doubles/EmailServiceTest.ts
import { Layer } from "effect";

export const EmailServiceTest = Layer.succeed(
  EmailService,
  EmailService.of({
    send: (to, body) => Effect.log(`Mock email to ${to}: ${body}`)
  })
);
```

## Phase 2 Implementation

This directory will be populated during Phase 2 with services:

### Core Services
- `WebSearchService` - Brave Search integration
- `WebFetchService` - URL content fetching
- `ToolRouter` - Tool call routing and validation
- `SessionManager` - Research session state management
- `BamlClientService` - BAML function wrapper

### Orchestration
- `MultiAgentOrchestrator` - Main orchestration logic
- `SubagentExecutor` - Subagent execution management

## Usage

Services are composed into application layers and provided once:

```typescript
import { Layer, Effect } from "effect";

// Compose all services into one layer
const MainLayer = Layer.mergeAll(
  EmailService.Default,
  SessionManager.Default,
  MultiAgentOrchestrator.Default
);

// Provide once at application edge
const program = Effect.gen(function* () {
  const orchestrator = yield* MultiAgentOrchestrator;
  return yield* orchestrator.processQuery("research query", "");
});

Effect.runPromise(program.pipe(Effect.provide(MainLayer)));
```

## Testing

Use test doubles for isolated unit testing:

```typescript
import { Effect, Layer } from "effect";
import { describe, it } from "@effect/vitest";

const TestLayer = Layer.mergeAll(
  EmailServiceTest,
  SessionManagerTest
);

it.effect("should send email on completion", () =>
  Effect.gen(function* () {
    const service = yield* MyService;
    const result = yield* service.completeTask("task-1");
    // Assertions...
  }).pipe(Effect.provide(TestLayer))
);
```
