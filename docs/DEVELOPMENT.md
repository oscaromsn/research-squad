# Development Guide

> Practical guide for developing with Effect-TS in Research Squad

## Table of Contents

1. [Getting Started](#getting-started)
2. [Development Workflow](#development-workflow)
3. [Project Structure](#project-structure)
4. [Adding New Features](#adding-new-features)
5. [Testing Guide](#testing-guide)
6. [Debugging](#debugging)
7. [Common Patterns](#common-patterns)
8. [Troubleshooting](#troubleshooting)

---

## Getting Started

### Prerequisites

- **Bun** >= 1.0.0 (JavaScript runtime and package manager)
- **Node.js** >= 18.0.0 (for compatibility)
- **BAML** API keys (for LLM integration)
- **Brave Search API** key (for web search functionality)

### Initial Setup

```bash
# 1. Install dependencies
bun install

# 2. Set up environment variables
cp .env.example .env
# Edit .env with your API keys:
# - ANTHROPIC_API_KEY=your_key_here
# - BRAVE_API_KEY=your_key_here

# 3. Generate BAML client
bun baml:generate

# 4. Verify setup
bun run validate-baml

# 5. Run tests
bun test
```

### Development Server

```bash
# Run in watch mode (auto-reload on changes)
bun dev

# Or run directly
bun start
```

### Verification Before Committing

**ALWAYS run this before committing:**

```bash
bun run verify
```

This runs:
- `bun typecheck` - TypeScript type checking
- `bun check` - Biome linting and formatting
- `bun check-smells` - Effect anti-pattern detection
- `bun test` - Test suite

---

## Development Workflow

### The Incremental TDD Cycle

We follow **Contract-Driven TDD** with Effect. Every feature follows this cycle:

#### Phase 1: Define Contracts (The "What")

```bash
# 1. Define errors first
# src/domain/errors.ts
```

```typescript
import { Data } from "effect";

export class PaymentError extends Data.TaggedError("PaymentError")<{
  readonly reason: string;
  readonly amount: number;
}> {}

export class InsufficientFundsError extends Data.TaggedError("InsufficientFundsError")<{
  readonly required: number;
  readonly available: number;
}> {}
```

```bash
# 2. Define models
# src/domain/models.ts
```

```typescript
import { Schema } from "@effect/schema";

export class Payment extends Schema.Class<Payment>("Payment")({
  id: Schema.String,
  amount: Schema.Number,
  status: Schema.Literal("pending", "completed", "failed"),
  createdAt: Schema.DateTimeUtc,
}) {}
```

```bash
# 3. Define service interface
# src/services/PaymentService.ts
```

```typescript
import { Effect, Layer } from "effect";
import { PaymentError, InsufficientFundsError } from "../domain/errors.js";
import { Payment } from "../domain/models.js";

export class PaymentService extends Effect.Service<PaymentService>()("app/PaymentService", {
  effect: Effect.gen(function* () {
    return {
      processPayment: (
        amount: number
      ): Effect.Effect<Payment, PaymentError | InsufficientFundsError> =>
        Effect.die(new Error("Not implemented")),
    };
  }),
}) {}
```

#### Phase 2: Write Tests (Red Phase)

```bash
# src/services/__tests__/PaymentService.test.ts
```

```typescript
import { describe, it } from "@effect/vitest";
import { Effect, Exit, Cause, Option } from "effect";
import { assert } from "@effect/vitest";
import { PaymentService } from "../PaymentService.js";
import { InsufficientFundsError } from "../../domain/errors.js";

describe("PaymentService", () => {
  // Test double for isolated testing
  const TestLayer = Layer.succeed(
    PaymentService,
    PaymentService.of({
      processPayment: (amount: number) =>
        amount > 1000
          ? Effect.fail(new InsufficientFundsError({ required: amount, available: 1000 }))
          : Effect.succeed(new Payment({ id: "test-id", amount, status: "completed", createdAt: new Date() })),
    })
  );

  // Happy path test
  it.effect("should process valid payment", () =>
    Effect.gen(function* () {
      const service = yield* PaymentService;
      const payment = yield* service.processPayment(500);

      assert.strictEqual(payment.status, "completed");
      assert.strictEqual(payment.amount, 500);
    }).pipe(Effect.provide(TestLayer))
  );

  // Failure test - MUST use Effect.exit
  it.effect("should fail with insufficient funds", () =>
    Effect.gen(function* () {
      const service = yield* PaymentService;
      const exit = yield* Effect.exit(service.processPayment(2000));

      assert.isTrue(Exit.isFailure(exit));
      if (Exit.isFailure(exit)) {
        const error = Cause.failureOption(exit.cause);
        assert.isTrue(Option.isSome(error));
        if (Option.isSome(error)) {
          assert.instanceOf(error.value, InsufficientFundsError);
          assert.strictEqual(error.value.required, 2000);
        }
      }
    }).pipe(Effect.provide(TestLayer))
  );
});
```

**Run tests in watch mode:**

```bash
bunx vitest
```

Tests should FAIL at this stage (Red phase).

#### Phase 3: Implement (Green Phase)

```typescript
// src/services/PaymentService.ts - Implementation
export class PaymentService extends Effect.Service<PaymentService>()("app/PaymentService", {
  dependencies: [Database.Default, Logger.Default], // Declare dependencies
  effect: Effect.gen(function* () {
    const db = yield* Database;
    const logger = yield* Logger;

    return {
      processPayment: (amount: number) =>
        Effect.gen(function* () {
          // Check balance
          const balance = yield* db.getBalance();

          if (amount > balance) {
            return yield* Effect.fail(
              new InsufficientFundsError({
                required: amount,
                available: balance,
              })
            );
          }

          // Process payment
          const payment = new Payment({
            id: crypto.randomUUID(),
            amount,
            status: "pending",
            createdAt: DateTimeUtc.now(),
          });

          yield* db.savePayment(payment);
          yield* logger.logInfo("Payment processed", { paymentId: payment.id });

          return payment;
        }),
    };
  }),
}) {}
```

**Run tests again:**

```bash
bunx vitest
```

Tests should PASS (Green phase).

#### Phase 4: Refactor

With passing tests, refactor for clarity and performance. Tests act as a safety net.

### After Every Code Change

```bash
# Type check
bun typecheck

# Lint and format
bun check

# Verify no Effect anti-patterns
bun check-smells
```

**Fix ALL errors before proceeding to the next change.**

---

## Project Structure

```
research-squad/
├── src/
│   ├── cli/              # CLI commands (@effect/cli)
│   │   └── commands.ts   # Query, list-sessions, validate-baml commands
│   ├── domain/           # Domain models and errors
│   │   ├── errors.ts     # Tagged errors (Data.TaggedError)
│   │   └── models.ts     # Schema.Class domain models
│   ├── infrastructure/   # External integrations
│   │   └── MetricsService.ts
│   ├── layers/           # Layer composition
│   │   └── AppLayer.ts   # MainLayer - single composition point
│   ├── services/         # Business logic services
│   │   ├── BamlClientService.ts
│   │   ├── MultiAgentOrchestratorService.ts
│   │   ├── SessionManagerService.ts
│   │   ├── ToolRouterService.ts
│   │   ├── WebSearchService.ts
│   │   ├── WebFetchService.ts
│   │   └── __tests__/    # Service tests
│   ├── examples/         # Usage examples
│   │   ├── effect-research-example.ts
│   │   └── baml-research-example.ts
│   ├── main.ts           # Application entry point (ONLY Effect.run* location)
│   └── tests/            # Test utilities and fixtures
├── baml_src/             # BAML AI function definitions
│   ├── agents/           # Multi-agent functions
│   ├── tools/            # Tool definitions
│   ├── clients.baml      # LLM client configuration
│   ├── tools.baml        # Tool schemas
│   └── types.baml        # BAML type definitions
├── scripts/
│   └── check-smells.sh   # Effect anti-pattern detector
├── docs/
│   ├── ARCHITECTURE.md   # System architecture
│   └── DEVELOPMENT.md    # This file
└── package.json
```

### Directory Responsibilities

| Directory            | Purpose                                   | Key Rule                                    |
| :------------------- | :---------------------------------------- | :------------------------------------------ |
| `domain/`            | Pure business domain models and errors    | No external dependencies, pure types        |
| `services/`          | Business logic as Effect services         | Use Effect.Service pattern, explicit errors |
| `infrastructure/`    | External system integrations              | Wrap third-party APIs in Effect            |
| `layers/`            | Service composition and DI                | Single MainLayer composition               |
| `cli/`               | User-facing commands                      | Only place for `console.log`               |
| `main.ts`            | Application entry point                   | ONLY place for `Effect.run*`               |

---

## Adding New Features

### Adding a New Service

**Step 1: Define Errors**

```typescript
// src/domain/errors.ts
export class EmailSendError extends Data.TaggedError("EmailSendError")<{
  readonly recipient: string;
  readonly reason: string;
}> {}
```

**Step 2: Define Models (if needed)**

```typescript
// src/domain/models.ts
export class Email extends Schema.Class<Email>("Email")({
  to: Schema.String,
  subject: Schema.String,
  body: Schema.String,
  sentAt: Schema.optional(Schema.DateTimeUtc),
}) {}
```

**Step 3: Create Service Interface**

```typescript
// src/services/EmailService.ts
import { Effect, Layer } from "effect";
import { Email } from "../domain/models.js";
import { EmailSendError } from "../domain/errors.js";

export class EmailService extends Effect.Service<EmailService>()("app/EmailService", {
  dependencies: [ConfigService.Default], // Declare what you need
  effect: Effect.gen(function* () {
    const config = yield* ConfigService;
    const smtpConfig = yield* config.getSmtpConfig();

    // Initialize SMTP client here
    const smtpClient = createSmtpClient(smtpConfig);

    return {
      send: (email: Email): Effect.Effect<void, EmailSendError> =>
        Effect.gen(function* () {
          yield* Effect.tryPromise({
            try: () => smtpClient.send(email),
            catch: (error) =>
              new EmailSendError({
                recipient: email.to,
                reason: String(error),
              }),
          });

          yield* Effect.logInfo("Email sent", { to: email.to });
        }),
    };
  }),
}) {}
```

**Step 4: Write Tests**

```typescript
// src/services/__tests__/EmailService.test.ts
describe("EmailService", () => {
  const TestLayer = Layer.succeed(
    EmailService,
    EmailService.of({
      send: (email) => Effect.succeed(void 0),
    })
  );

  it.effect("should send email successfully", () =>
    Effect.gen(function* () {
      const service = yield* EmailService;
      const email = new Email({
        to: "test@example.com",
        subject: "Test",
        body: "Hello",
      });

      yield* service.send(email);
      // Assert sent successfully (no error thrown)
    }).pipe(Effect.provide(TestLayer))
  );
});
```

**Step 5: Add to MainLayer**

```typescript
// src/layers/AppLayer.ts
export const MainLayer = Layer.mergeAll(
  WebServicesLayer,
  ToolRoutingLayer,
  SessionLayer,
  BamlLayer,
  InfrastructureLayer,
  OrchestrationLayer,
  EmailService.Default, // Add your new service
);
```

**Step 6: Use in Other Services**

```typescript
// src/services/NotificationService.ts
export class NotificationService extends Effect.Service<NotificationService>()(
  "app/NotificationService",
  {
    dependencies: [EmailService.Default], // Depend on EmailService
    effect: Effect.gen(function* () {
      const emailService = yield* EmailService;

      return {
        notifyUser: (userId: string, message: string) =>
          emailService.send(
            new Email({
              to: `user-${userId}@example.com`,
              subject: "Notification",
              body: message,
            })
          ),
      };
    }),
  }
) {}
```

### Adding a New CLI Command

```typescript
// src/cli/commands.ts
export const emailCommand = Command.make(
  "send-email",
  {
    to: Args.text({ name: "recipient" }),
    subject: Options.text("subject").pipe(Options.withDefault("No Subject")),
    body: Args.text({ name: "body" }),
  },
  ({ to, subject, body }) =>
    Effect.gen(function* () {
      const emailService = yield* EmailService;

      const email = new Email({ to, subject, body });
      yield* emailService.send(email);

      yield* Effect.logInfo("Email sent successfully");
      console.log(`✅ Email sent to ${to}`);
    })
);

// Add to CLI
export const cli = rootCommand.pipe(
  Command.withSubcommands([
    queryCommand,
    listSessionsCommand,
    validateBamlCommand,
    emailCommand, // Add new command
  ])
);
```

### Adding a New BAML Function

**Step 1: Define BAML Function**

```baml
// baml_src/agents/summarizer.baml
function SummarizeText {
  input {
    text: string
    max_length: int
  }
  output Summary

  client Claude35Sonnet
  prompt #"
    Summarize the following text in no more than {{ max_length }} words:

    {{ text }}

    {{ ctx.output_format }}
  "#
}
```

**Step 2: Define BAML Type**

```baml
// baml_src/types.baml
class Summary {
  summary string
  word_count int
  key_points string[]
}
```

**Step 3: Write BAML Test**

```baml
// baml_src/agents/summarizer.test.baml
test SummarizeText {
  functions [SummarizeText]
  args {
    text "Long text here..."
    max_length 50
  }
}
```

**Step 4: Generate TypeScript Client**

```bash
bun baml:generate
```

**Step 5: Use in Service**

```typescript
// src/services/SummarizerService.ts
export class SummarizerService extends Effect.Service<SummarizerService>()(
  "app/SummarizerService",
  {
    dependencies: [BamlClientService.Default],
    effect: Effect.gen(function* () {
      const baml = yield* BamlClientService;

      return {
        summarize: (text: string, maxLength: number) =>
          baml.client.SummarizeText({ text, max_length: maxLength }),
      };
    }),
  }
) {}
```

---

## Testing Guide

### Test File Structure

```typescript
import { describe, it } from "@effect/vitest";
import { Effect, Exit, Cause, Option, Layer } from "effect";
import { assert } from "@effect/vitest";

describe("ServiceName", () => {
  // 1. Create test double layer
  const TestLayer = Layer.succeed(ServiceName, ServiceName.of({
    method: () => Effect.succeed("test-result"),
  }));

  // 2. Happy path tests
  it.effect("should do something successfully", () =>
    Effect.gen(function* () {
      const service = yield* ServiceName;
      const result = yield* service.method();

      assert.strictEqual(result, "expected-value");
    }).pipe(Effect.provide(TestLayer))
  );

  // 3. Failure tests - ALWAYS use Effect.exit
  it.effect("should fail with specific error", () =>
    Effect.gen(function* () {
      const service = yield* ServiceName;
      const exit = yield* Effect.exit(service.failingMethod());

      assert.isTrue(Exit.isFailure(exit));
      if (Exit.isFailure(exit)) {
        const error = Cause.failureOption(exit.cause);
        assert.isTrue(Option.isSome(error));
        if (Option.isSome(error)) {
          assert.instanceOf(error.value, ExpectedError);
        }
      }
    }).pipe(Effect.provide(TestLayer))
  );
});
```

### Running Tests

```bash
# Run all tests once
bun test

# Run tests in watch mode (recommended during development)
bunx vitest

# Run tests with coverage
bun test:coverage

# Run specific test file
bunx vitest src/services/__tests__/MyService.test.ts

# Run tests matching a pattern
bunx vitest -t "should process payment"
```

### Testing Time-Dependent Code

Use `TestContext` to control time:

```typescript
import { TestContext } from "effect";

it.effect("should timeout after 5 seconds", () =>
  Effect.gen(function* () {
    const testClock = yield* TestClock.TestClock;

    // Start a slow operation
    const fiber = yield* Effect.fork(slowOperation().pipe(Effect.timeout("5 seconds")));

    // Advance clock by 5 seconds instantly
    yield* testClock.adjust("5 seconds");

    // Check that operation timed out
    const exit = yield* Fiber.await(fiber);
    assert.isTrue(Exit.isFailure(exit));
  }).pipe(Effect.provide(TestContext.TestContext))
);
```

### Testing with Multiple Services

Compose test layers:

```typescript
const TestAppLayer = Layer.mergeAll(
  UserServiceTest,
  EmailServiceTest,
  DatabaseServiceTest
);

it.effect("should integrate multiple services", () =>
  Effect.gen(function* () {
    const userService = yield* UserService;
    const emailService = yield* EmailService;

    const user = yield* userService.create("alice@example.com");
    yield* emailService.sendWelcomeEmail(user);

    // Assert integration behavior
  }).pipe(Effect.provide(TestAppLayer))
);
```

### Shadow Service Pattern (Interaction Testing)

To verify that a method was called without mocking:

```typescript
// src/services/__tests__/TestDoubles.ts
class EmailServiceShadow {
  constructor(private sentEmails: Ref.Ref<Email[]>) {}

  wasEmailSentTo(recipient: string): Effect.Effect<boolean> {
    return this.sentEmails.get().pipe(
      Effect.map((emails) => emails.some((e) => e.to === recipient))
    );
  }
}

const EmailServiceTest = Layer.effect(
  EmailService,
  Effect.gen(function* () {
    const sentEmails = yield* Ref.make<Email[]>([]);
    const shadow = new EmailServiceShadow(sentEmails);

    return {
      send: (email: Email) =>
        sentEmails.update((emails) => [...emails, email]),
      // Test-specific assertion method
      wasEmailSentTo: shadow.wasEmailSentTo.bind(shadow),
    };
  })
);

// In test:
it.effect("should send welcome email", () =>
  Effect.gen(function* () {
    const emailService = yield* EmailService;

    yield* emailService.send(new Email({ to: "alice@example.com", ... }));

    // Assert interaction
    const wasSent = yield* (emailService as any).wasEmailSentTo("alice@example.com");
    assert.isTrue(wasSent);
  }).pipe(Effect.provide(EmailServiceTest))
);
```

### BAML Function Testing

```bash
# Run all BAML tests
bun baml:test

# Run specific function tests
bun baml:test -i DetermineResearchNeed::

# Run with verbose output
bun baml:test -i DetermineResearchNeed:: --verbose
```

---

## Debugging

### Structured Logging

```typescript
// Add context to logs
yield* Effect.logInfo("Processing payment", {
  paymentId,
  amount,
  userId,
});

// Log levels
yield* Effect.logDebug("Detailed debug info", { data });
yield* Effect.logInfo("Informational message");
yield* Effect.logWarning("Warning condition", { condition });
yield* Effect.logError("Error occurred", { error });
```

### Distributed Tracing

Add spans to trace execution:

```typescript
const processPayment = (payment: Payment) =>
  Effect.gen(function* () {
    // Business logic here
  }).pipe(
    Effect.withSpan("processPayment", {
      attributes: {
        paymentId: payment.id,
        amount: payment.amount,
      },
    })
  );
```

### Debugging Effect Chains

**Problem:** Hard to understand effect composition.

**Solution:** Break down `.pipe()` chains and log intermediate values:

```typescript
// Instead of:
const result = yield* someEffect.pipe(
  Effect.map(transform1),
  Effect.flatMap(transform2),
  Effect.map(transform3)
);

// Debug version:
const step1 = yield* someEffect;
yield* Effect.logDebug("After step1", { step1 });

const step2 = yield* Effect.succeed(step1).pipe(Effect.map(transform1));
yield* Effect.logDebug("After transform1", { step2 });

const step3 = yield* Effect.flatMap(step2, transform2);
yield* Effect.logDebug("After transform2", { step3 });

const result = yield* Effect.succeed(step3).pipe(Effect.map(transform3));
```

### Debugging Failures

Use `Effect.tapError` to log errors without handling them:

```typescript
const operation = riskyOperation().pipe(
  Effect.tapError((error) =>
    Effect.logError("Operation failed", { error, context })
  )
);
```

### Debugging Layer Composition

If services aren't being provided correctly:

```typescript
// Check layer requirements
const check = Effect.gen(function* () {
  const service = yield* MyService;
  yield* Effect.logInfo("Service acquired successfully");
}).pipe(Effect.provide(MainLayer));

// Run and check for errors
Effect.runPromise(check)
  .then(() => console.log("Layer composition OK"))
  .catch((error) => console.error("Layer error:", error));
```

### Common Debugging Commands

```bash
# Type check with detailed errors
bunx tsc --noEmit --pretty

# Run single test file with console output visible
bunx vitest src/services/__tests__/MyService.test.ts --reporter=verbose

# Run code smell detector
bun check-smells

# Check for unused exports (dead code)
bunx knip
```

---

## Common Patterns

### Pattern 1: Retry with Exponential Backoff

```typescript
import { Schedule } from "effect";

const fetchWithRetry = (url: string) =>
  Effect.tryPromise({
    try: () => fetch(url),
    catch: () => new FetchError({ url }),
  }).pipe(
    Effect.retry(
      Schedule.exponential("100 millis").pipe(
        Schedule.compose(Schedule.recurs(3)) // Retry 3 times
      )
    )
  );
```

### Pattern 2: Circuit Breaker

```typescript
import { Effect } from "effect";

const withCircuitBreaker = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  maxFailures: number = 5
) => {
  let failures = 0;
  let isOpen = false;

  return Effect.gen(function* () {
    if (isOpen) {
      return yield* Effect.fail(new CircuitOpenError());
    }

    const exit = yield* Effect.exit(effect);

    if (Exit.isFailure(exit)) {
      failures++;
      if (failures >= maxFailures) {
        isOpen = true;
      }
      return yield* Effect.failCause(exit.cause);
    }

    failures = 0;
    return exit.value;
  });
};
```

### Pattern 3: Parallel Operations with Bounded Concurrency

```typescript
const tasks = [task1, task2, task3, task4, task5];

// Execute with max 3 concurrent tasks
const results = yield* Effect.forEach(
  tasks,
  (task) => processTask(task),
  { concurrency: 3 }
);
```

### Pattern 4: Graceful Degradation

```typescript
const getPremiumData = () =>
  fetchPremiumApi().pipe(
    Effect.timeout("5 seconds"),
    Effect.catchAll((error) => {
      // Fall back to basic data if premium fails
      return Effect.gen(function* () {
        yield* Effect.logWarning("Premium API failed, using fallback", { error });
        return yield* fetchBasicApi();
      });
    })
  );
```

### Pattern 5: Resource-Safe Operations

```typescript
const processFile = (path: string) =>
  Effect.acquireRelease(
    // Acquire: open file
    Effect.tryPromise({
      try: () => fs.open(path),
      catch: () => new FileOpenError({ path }),
    }),
    // Release: close file (ALWAYS runs, even on interruption)
    (handle) =>
      Effect.tryPromise({
        try: () => handle.close(),
        catch: () => new FileCloseError({ path }),
      })
  ).pipe(
    Effect.flatMap((handle) =>
      // Use file handle
      Effect.tryPromise({
        try: () => handle.read(),
        catch: () => new FileReadError({ path }),
      })
    )
  );
```

### Pattern 6: Collect Partial Successes

```typescript
const results = yield* Effect.forEach(
  tasks,
  (task) => Effect.either(processTask(task)), // Convert failures to Either
  { concurrency: 5 }
);

// Separate successes and failures
const successes = results.filter(Either.isRight).map((e) => e.right);
const failures = results.filter(Either.isLeft).map((e) => e.left);

yield* Effect.logInfo("Batch results", {
  successCount: successes.length,
  failureCount: failures.length,
});
```

### Pattern 7: Conditional Effect Execution

```typescript
const conditionalEffect = (condition: boolean) =>
  Effect.gen(function* () {
    if (condition) {
      return yield* expensiveOperation();
    }
    return yield* Effect.succeed(defaultValue);
  });

// Or using Effect.if
const conditionalEffect2 = Effect.if(condition, {
  onTrue: () => expensiveOperation(),
  onFalse: () => Effect.succeed(defaultValue),
});
```

### Pattern 8: Memoization (Cache Results)

```typescript
import { Cache, Duration } from "effect";

const makeUserService = Effect.gen(function* () {
  // Create cache that expires after 5 minutes
  const userCache = yield* Cache.make({
    capacity: 100,
    timeToLive: Duration.minutes(5),
    lookup: (userId: string) => fetchUserFromDatabase(userId),
  });

  return {
    getUser: (userId: string) => userCache.get(userId),
  };
});
```

---

## Troubleshooting

### Issue: "Service not found in context"

**Symptom:**
```
Error: Service not found: app/MyService
```

**Causes:**
1. Forgot to add service to `MainLayer`
2. Provided wrong layer to effect
3. Service depends on another service not in the layer

**Solution:**

```typescript
// Check MainLayer includes your service
export const MainLayer = Layer.mergeAll(
  WebServicesLayer,
  MyService.Default, // Ensure this is here
  // ...
);

// Verify dependencies are declared
export class MyService extends Effect.Service<MyService>()("app/MyService", {
  dependencies: [Database.Default], // All dependencies listed
  effect: Effect.gen(function* () {
    const db = yield* Database; // Can now safely acquire
    // ...
  }),
}) {}
```

### Issue: "Multiple instances of the same service"

**Symptom:** State is not shared between service calls.

**Cause:** Multiple `Effect.provide` calls create separate scopes.

**Solution:**

```typescript
// ❌ WRONG - Creates multiple scopes
const result1 = yield* effect1.pipe(Effect.provide(Layer1));
const result2 = yield* effect2.pipe(Effect.provide(Layer2));

// ✅ CORRECT - Single scope
const combined = Effect.gen(function* () {
  const result1 = yield* effect1;
  const result2 = yield* effect2;
  return [result1, result2];
}).pipe(Effect.provide(Layer.mergeAll(Layer1, Layer2)));
```

### Issue: "Tests hang indefinitely"

**Symptom:** Test never completes.

**Causes:**
1. Forgot to provide required layers
2. Effect has infinite retry
3. Deadlock in concurrent code

**Solutions:**

```typescript
// 1. Always provide layers
it.effect("test", () =>
  Effect.gen(function* () {
    // ...
  }).pipe(Effect.provide(TestLayer)) // Don't forget this!
);

// 2. Add timeouts to tests
it.effect("test with timeout", () =>
  Effect.gen(function* () {
    // ...
  }).pipe(
    Effect.timeout("10 seconds"),
    Effect.provide(TestLayer)
  )
);

// 3. Use TestClock for deterministic time
it.effect("test with clock control", () =>
  Effect.gen(function* () {
    const clock = yield* TestClock.TestClock;
    // ...
  }).pipe(Effect.provide(TestContext.TestContext))
);
```

### Issue: "Type errors with schema validation"

**Symptom:**
```
Type 'unknown' is not assignable to type 'MyType'
```

**Solution:** Always decode unknown data:

```typescript
// ❌ WRONG - No validation
const data: MyType = await fetch(url).then((r) => r.json());

// ✅ CORRECT - Validate with schema
const data = yield* Effect.tryPromise(() => fetch(url).then((r) => r.json())).pipe(
  Effect.flatMap((raw) => Schema.decodeUnknown(MySchema)(raw))
);
```

### Issue: "BAML generation errors"

**Symptom:**
```bash
bun baml:generate
# Error: Parse error at line X
```

**Solutions:**

```bash
# 1. Check BAML syntax
cat baml_src/agents/my_agent.baml

# 2. Validate BAML files
bun baml:test

# 3. Clean and regenerate
rm -rf baml_client/
bun baml:generate
```

### Issue: "Effect.gen TypeScript errors"

**Symptom:** Red squiggles in `Effect.gen` blocks.

**Common causes:**

```typescript
// ❌ WRONG - Missing `return yield*` for terminal effects
Effect.gen(function* () {
  if (error) {
    yield* Effect.fail(new MyError()); // Missing return!
  }
  // TypeScript thinks this is reachable
});

// ✅ CORRECT
Effect.gen(function* () {
  if (error) {
    return yield* Effect.fail(new MyError()); // Explicit termination
  }
  // TypeScript correctly knows this is only reachable when !error
});
```

### Issue: "Interrupted fiber"

**Symptom:**
```
Interrupted by the user
```

**Cause:** Parent fiber was interrupted before child completed.

**Solution:** Use `Effect.forkDaemon` for background tasks that should survive parent:

```typescript
// Background job that outlives parent
const backgroundJob = yield* Effect.forkDaemon(longRunningTask);
```

---

## Best Practices Checklist

### Before Committing

- [ ] Run `bun run verify` (typecheck + check + check-smells + test)
- [ ] All tests pass
- [ ] No console.log outside CLI (check-smells will catch this)
- [ ] No `try/catch` in business logic
- [ ] No `as any` type assertions
- [ ] Added tests for new features
- [ ] Updated documentation if public API changed

### Code Quality

- [ ] Services use `Effect.Service` pattern
- [ ] Errors are `Data.TaggedError` classes
- [ ] Models use `@effect/schema`
- [ ] Business logic in `Effect.gen`
- [ ] Error handling via `.pipe()` composition
- [ ] Resources managed with `Effect.acquireRelease` or `Layer.scoped`
- [ ] Concurrency uses `Effect.forEach` with `{ concurrency: N }`

### Testing

- [ ] Test file for every service
- [ ] Happy path tests
- [ ] Failure tests using `Effect.exit`
- [ ] Test doubles using `Layer.succeed`
- [ ] Tests don't use `vi.mock` or traditional mocks
- [ ] Time-dependent code uses `TestClock`

---

## Quick Reference Commands

```bash
# Development
bun dev                    # Watch mode
bun start                  # Run once

# CLI Commands
bun query "research topic" --verbose
bun list-sessions --all
bun validate-baml

# Testing
bunx vitest               # Watch mode
bun test                  # Run once
bun test:coverage         # With coverage

# BAML
bun baml:generate         # Regenerate TypeScript client
bun baml:test             # Test BAML functions
bun baml:test -i FunctionName::  # Test specific function

# Validation
bun typecheck             # TypeScript check
bun check                 # Biome lint + format
bun check-smells          # Effect anti-patterns
bun run verify            # All checks + tests

# Utilities
bunx knip                 # Find unused exports
bunx tsc --noEmit         # Detailed type errors
```

---

## Resources

- **Effect Documentation**: https://effect.website/
- **@effect/schema Guide**: https://effect.website/docs/schema/introduction
- **@effect/cli Documentation**: https://effect.website/docs/cli/introduction
- **BAML Documentation**: https://docs.boundaryml.com/
- **ARCHITECTURE.md**: System architecture deep dive
- **Implementation Blog Post**: `docs/implementation-blogpost.md`

---

**Remember:** Effect is a language for describing programs. Think in terms of **composable blueprints**, not imperative steps. Let the type system guide you to correct solutions.
