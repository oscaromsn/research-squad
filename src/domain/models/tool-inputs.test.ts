import { describe, it } from "vitest";
import { Effect, Exit, Schema } from "effect";
import { assert } from "@effect/vitest";
import * as ToolInputs from "./tool-inputs.js";

// ============================================================================
// URL SCHEMA TESTS
// ============================================================================

describe("UrlSchema", () => {
  it.effect("accepts valid HTTP URLs", () =>
    Effect.gen(function* () {
      const urls = [
        "http://example.com",
        "https://example.com",
        "https://example.com/path",
        "https://example.com/path?query=value",
      ];

      for (const url of urls) {
        const result = yield* Schema.decodeUnknown(ToolInputs.UrlSchema)(url);
        assert.strictEqual(result, url);
      }
    })
  );

  it.effect("rejects non-HTTP protocols", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(ToolInputs.UrlSchema)("ftp://example.com")
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );

  it.effect("rejects malformed URLs", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(ToolInputs.UrlSchema)("not-a-url")
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );
});

// ============================================================================
// RUN BLOCKING SUBAGENT INPUT TESTS
// ============================================================================

describe("RunBlockingSubagentInput Schema", () => {
  it.effect("accepts valid subagent input", () =>
    Effect.gen(function* () {
      const input = yield* Schema.decodeUnknown(
        ToolInputs.RunBlockingSubagentInput
      )({
        prompt:
          "Research the current state of Effect-TS framework and provide a comprehensive analysis. " +
          "Include information about its core features, use cases, and ecosystem.",
        name: "Effect Research Agent",
      });

      assert.strictEqual(input.name, "Effect Research Agent");
      assert.isTrue(input.prompt.length >= 100);
    })
  );

  it.effect("rejects prompt shorter than 100 characters", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(ToolInputs.RunBlockingSubagentInput)({
          prompt: "Too short",
          name: "Test Agent",
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );

  it.effect("rejects prompt longer than 10000 characters", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(ToolInputs.RunBlockingSubagentInput)({
          prompt: "x".repeat(10001),
          name: "Test Agent",
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );

  it.effect("rejects empty name", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(ToolInputs.RunBlockingSubagentInput)({
          prompt: "x".repeat(100),
          name: "",
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );

  it.effect("rejects name longer than 100 characters", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(ToolInputs.RunBlockingSubagentInput)({
          prompt: "x".repeat(100),
          name: "x".repeat(101),
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );
});

// ============================================================================
// WEB SEARCH INPUT TESTS
// ============================================================================

describe("WebSearchInput Schema", () => {
  it.effect("accepts valid search query", () =>
    Effect.gen(function* () {
      const input = yield* Schema.decodeUnknown(ToolInputs.WebSearchInput)({
        query: "Effect-TS framework tutorial",
      });

      assert.strictEqual(input.query, "Effect-TS framework tutorial");
    })
  );

  it.effect("trims whitespace from query", () =>
    Effect.gen(function* () {
      const input = yield* Schema.decodeUnknown(ToolInputs.WebSearchInput)({
        query: "  Effect-TS  ",
      });

      assert.strictEqual(input.query, "Effect-TS");
    })
  );

  it.effect("rejects empty query", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(ToolInputs.WebSearchInput)({
          query: "",
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );

  it.effect("rejects query longer than 200 characters", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(ToolInputs.WebSearchInput)({
          query: "x".repeat(201),
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );
});

// ============================================================================
// WEB FETCH INPUT TESTS
// ============================================================================

describe("WebFetchInput Schema", () => {
  it.effect("accepts valid web fetch input with context", () =>
    Effect.gen(function* () {
      const input = yield* Schema.decodeUnknown(ToolInputs.WebFetchInput)({
        url: "https://effect.website",
        context: "Looking for Effect documentation",
      });

      assert.strictEqual(input.url, "https://effect.website");
      assert.strictEqual(input.context, "Looking for Effect documentation");
    })
  );

  it.effect("accepts valid web fetch input without context", () =>
    Effect.gen(function* () {
      const input = yield* Schema.decodeUnknown(ToolInputs.WebFetchInput)({
        url: "https://effect.website",
      });

      assert.strictEqual(input.url, "https://effect.website");
      assert.isUndefined(input.context);
    })
  );

  it.effect("rejects invalid URL", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(ToolInputs.WebFetchInput)({
          url: "not-a-url",
          context: "Test",
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );
});

// ============================================================================
// GOOGLE DRIVE SEARCH INPUT TESTS
// ============================================================================

describe("GoogleDriveSearchInput Schema", () => {
  it.effect("accepts valid Google Drive search input", () =>
    Effect.gen(function* () {
      const input = yield* Schema.decodeUnknown(
        ToolInputs.GoogleDriveSearchInput
      )({
        semantic_query: "Effect framework documentation",
        api_query: "name contains 'effect' and mimeType contains 'document'",
        context: "Looking for team documentation",
      });

      assert.strictEqual(
        input.semantic_query,
        "Effect framework documentation"
      );
      assert.isDefined(input.api_query);
    })
  );

  it.effect("rejects empty semantic_query", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(ToolInputs.GoogleDriveSearchInput)({
          semantic_query: "",
          api_query: "valid query",
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );

  it.effect("enforces semantic_query max length (500 chars)", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(ToolInputs.GoogleDriveSearchInput)({
          semantic_query: "x".repeat(501),
          api_query: "valid query",
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );
});

// ============================================================================
// COMPLETE TASK INPUT TESTS
// ============================================================================

describe("CompleteTaskInput Schema", () => {
  it.effect("accepts valid completion result", () =>
    Effect.gen(function* () {
      const result =
        "After comprehensive research, I found that Effect-TS is a powerful framework for building " +
        "robust TypeScript applications with excellent error handling and structured concurrency support.";

      const input = yield* Schema.decodeUnknown(ToolInputs.CompleteTaskInput)({
        result,
      });

      assert.strictEqual(input.result, result);
    })
  );

  it.effect("rejects result shorter than 100 characters", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(ToolInputs.CompleteTaskInput)({
          result: "Too short",
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );

  it.effect("rejects result longer than 50000 characters", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        Schema.decodeUnknown(ToolInputs.CompleteTaskInput)({
          result: "x".repeat(50001),
        })
      );

      assert.isTrue(Exit.isFailure(exit));
    })
  );
});

// ============================================================================
// GMAIL SEARCH INPUT TESTS
// ============================================================================

describe("GmailSearchInput Schema", () => {
  it.effect("accepts valid Gmail search", () =>
    Effect.gen(function* () {
      const input = yield* Schema.decodeUnknown(ToolInputs.GmailSearchInput)({
        query: "from:team@example.com subject:effect",
        context: "Looking for team discussions",
      });

      assert.strictEqual(input.query, "from:team@example.com subject:effect");
    })
  );

  it.effect("works without context", () =>
    Effect.gen(function* () {
      const input = yield* Schema.decodeUnknown(ToolInputs.GmailSearchInput)({
        query: "effect framework",
      });

      assert.isUndefined(input.context);
    })
  );
});

// ============================================================================
// TOOL INPUT REGISTRY TESTS
// ============================================================================

describe("ToolInputSchemas Registry", () => {
  it("contains all expected tool names", () => {
    const toolNames = Object.keys(ToolInputs.ToolInputSchemas);
    const expectedTools = [
      "run_blocking_subagent",
      "web_search",
      "web_fetch",
      "google_drive_search",
      "gmail_search",
      "gcal_search",
      "slack_search",
      "complete_task",
      "launch_extended_search_task",
    ];

    for (const tool of expectedTools) {
      assert.isTrue(toolNames.includes(tool));
    }
  });

  it("maps tool names to schema constructors", () => {
    assert.isDefined(ToolInputs.ToolInputSchemas.web_search);
    assert.isDefined(ToolInputs.ToolInputSchemas.web_fetch);
    assert.isDefined(ToolInputs.ToolInputSchemas.run_blocking_subagent);
  });
});

// ============================================================================
// INTEGRATION TESTS - CROSS-TOOL VALIDATION
// ============================================================================

describe("Integration: Tool Input Validation", () => {
  it.effect("validates multiple tool inputs in sequence", () =>
    Effect.gen(function* () {
      // Simulate validating a sequence of tool calls
      const webSearch = yield* Schema.decodeUnknown(
        ToolInputs.WebSearchInput
      )({
        query: "Effect-TS documentation",
      });

      const webFetch = yield* Schema.decodeUnknown(ToolInputs.WebFetchInput)({
        url: "https://effect.website",
        context: "Based on search results",
      });

      const subagent = yield* Schema.decodeUnknown(
        ToolInputs.RunBlockingSubagentInput
      )({
        prompt: "x".repeat(100),
        name: "Analysis Agent",
      });

      assert.isDefined(webSearch);
      assert.isDefined(webFetch);
      assert.isDefined(subagent);
    })
  );

  it.effect("collects validation errors from multiple tool inputs", () =>
    Effect.gen(function* () {
      // Test that we can validate multiple inputs and collect errors
      const results = yield* Effect.all(
        [
          Effect.either(
            Schema.decodeUnknown(ToolInputs.WebSearchInput)({ query: "" })
          ),
          Effect.either(
            Schema.decodeUnknown(ToolInputs.WebFetchInput)({
              url: "not-a-url",
            })
          ),
          Effect.either(
            Schema.decodeUnknown(ToolInputs.CompleteTaskInput)({
              result: "short",
            })
          ),
        ],
        { concurrency: "unbounded" }
      );

      // All should be Left (failures)
      assert.isTrue(results.every((r) => r._tag === "Left"));
    })
  );
});
