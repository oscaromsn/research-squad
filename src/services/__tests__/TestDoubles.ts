/**
 * Test Doubles for Services
 *
 * Provides in-memory, fully-functional implementations of all services
 * for fast, isolated testing without external dependencies.
 *
 * These are "fakes" (not mocks) - they implement the full service interface
 * with in-memory state and predictable behavior.
 */

import {
  Chunk,
  DateTime,
  Effect,
  HashMap,
  Layer,
  Redacted,
  Ref,
  Stream,
} from "effect";
import type {
  AgentFinding,
  ResearchDecision,
  ResearchQualityMetrics,
  ResearchStrategy,
  SubagentTask,
} from "../../../baml_client/types.js";
import {
  BamlExecutionError,
  OrchestrationError,
  SessionNotFoundError,
  SessionStateError,
} from "../../domain/errors.js";
import {
  canTransitionTo,
  createNewSession,
  ResearchSession,
  type SessionId,
  type SessionStatus,
  SynthesizedResult,
} from "../../domain/models/session.js";
import type {
  WebFetchInput,
  WebSearchInput,
} from "../../domain/models/tool-inputs.js";
import type { ToolMetadata } from "../../domain/models/tools.js";
import { BamlClientService } from "../BamlClientService.js";
import { ConfigService } from "../ConfigService.js";
import {
  calculateAverageConfidence,
  DEFAULT_OPTIONS,
  executeSubagentsParallel,
  extractSourcesFromFindings,
  getErrorMessage,
  handleSimpleResponse,
  identifyLimitations,
  MultiAgentOrchestratorService,
  type OrchestrationOptions,
} from "../MultiAgentOrchestratorService.js";
import type { SessionManagerContract } from "../SessionManagerService.js";
import { SessionManagerService } from "../SessionManagerService.js";
import { ToolRouterService } from "../ToolRouterService.js";
import { WebFetchService } from "../WebFetchService.js";
import { WebSearchService } from "../WebSearchService.js";

// ============================================================================
// CONFIGURATION FOR TEST BEHAVIOR
// ============================================================================

/**
 * Configuration for test double behavior
 * Can be used to simulate failures, timeouts, etc.
 */
export interface TestDoublesConfig {
  readonly bamlShouldFail: boolean;
  readonly bamlFailureRate: number; // 0-1, probability of failure
  readonly simulateSlowResponses: boolean;
  readonly responseDelayMs: number;
}

export const defaultTestConfig: TestDoublesConfig = {
  bamlShouldFail: false,
  bamlFailureRate: 0,
  simulateSlowResponses: false,
  responseDelayMs: 0,
};

// ============================================================================
// BAML CLIENT TEST DOUBLE
// ============================================================================

/**
 * In-memory BAML client that returns predictable mock responses
 * without calling actual LLM APIs.
 */
export const BamlClientServiceTest = (
  config: TestDoublesConfig = defaultTestConfig
): Layer.Layer<BamlClientService> =>
  Layer.effect(
    BamlClientService,
    Effect.gen(function* () {
      return {
        callFunction: <A>(
          bamlFn: () => Promise<A>,
          _outputSchema?: unknown
        ): Effect.Effect<A, BamlExecutionError> =>
          Effect.gen(function* () {
            // Simulate delay if configured
            if (config.simulateSlowResponses) {
              yield* Effect.sleep(`${config.responseDelayMs} millis`);
            }

            // Simulate random failures
            if (
              config.bamlShouldFail ||
              Math.random() < config.bamlFailureRate
            ) {
              return yield* Effect.fail(
                new BamlExecutionError({
                  functionName: bamlFn.name || "test_function",
                  input: "test_input",
                  cause: "Simulated test failure",
                })
              );
            }

            // Return mock success
            return {
              needs_research: true,
              reasoning: "Test reasoning",
              query_type: "straightforward",
              confidence: 0.85,
            } as A;
          }),

        determineResearchNeed: (
          query: string,
          _context: string,
          _currentDate: string
        ): Effect.Effect<ResearchDecision, BamlExecutionError> =>
          Effect.gen(function* () {
            if (config.simulateSlowResponses) {
              yield* Effect.sleep(`${config.responseDelayMs} millis`);
            }

            if (config.bamlShouldFail) {
              return yield* Effect.fail(
                new BamlExecutionError({
                  functionName: "DetermineResearchNeed",
                  input: { query },
                  cause: "Test failure",
                })
              );
            }

            // Improved heuristic for test doubles:
            // - Greetings and trivial queries don't need research
            // - Questions (with "?") almost always trigger research
            // - Technical content triggers research
            const lowerQuery = query.toLowerCase();
            const isGreeting =
              lowerQuery.includes("hello") ||
              lowerQuery.includes("hi ") ||
              lowerQuery.includes("how are you");
            const isSimpleFact =
              (lowerQuery.includes("capital") &&
                lowerQuery.includes("france")) ||
              lowerQuery.length < 15; // Very short queries only

            const hasQuestionMark = query.trim().endsWith("?");
            const hasTechnicalTerms =
              lowerQuery.includes("typescript") ||
              lowerQuery.includes("rust") ||
              lowerQuery.includes("programming") ||
              lowerQuery.includes("blockchain") ||
              lowerQuery.includes("electric vehicle") ||
              lowerQuery.includes("remote work") ||
              lowerQuery.includes("education system");

            // Need research if: has "?" OR has technical terms, unless it's a greeting/trivial
            const needsResearch =
              !isGreeting &&
              !isSimpleFact &&
              (hasQuestionMark || hasTechnicalTerms);

            return {
              needs_research: needsResearch,
              reasoning: needsResearch
                ? "Query requires comprehensive research"
                : "Simple conversational query",
              suggested_clarifications: [],
              estimated_complexity: "straightforward",
              recommended_approach: "focused_research",
              tool_priority: "web_search",
              requires_clarification: false,
              research_command: `Research: ${query}`,
            };
          }),

        planResearchStrategy: (
          query: string,
          _context: string,
          _currentDate: string,
          _availableTools: ReadonlyArray<string>
        ): Effect.Effect<ResearchStrategy, BamlExecutionError> =>
          Effect.gen(function* () {
            if (config.simulateSlowResponses) {
              yield* Effect.sleep(`${config.responseDelayMs} millis`);
            }

            if (config.bamlShouldFail) {
              return yield* Effect.fail(
                new BamlExecutionError({
                  functionName: "PlanResearchStrategy",
                  input: { query },
                  cause: "Test failure",
                })
              );
            }

            // Determine complexity from query keywords
            const lowerQuery = query.toLowerCase();
            const isComplex =
              lowerQuery.includes("compare") ||
              lowerQuery.includes("analyze") ||
              lowerQuery.includes("pros and cons") ||
              lowerQuery.includes("benefits and challenges") ||
              lowerQuery.includes("5 different") ||
              lowerQuery.includes("across");
            const isSimple =
              lowerQuery.includes("typescript") ||
              lowerQuery.includes("rust") ||
              lowerQuery.includes("features of");
            const subagentCount = isComplex ? 2 : isSimple ? 1 : 1;

            return {
              approach: "Test research approach",
              query_type: isComplex ? "breadth_first" : "straightforward",
              subagent_count: subagentCount,
              methodology: "Standard multi-agent research methodology",
              estimated_time_minutes: subagentCount * 2,
              total_tool_calls: subagentCount * 5,
              expected_sources: subagentCount * 10,
            };
          }),

        generateSubagentTasks: (
          strategy: ResearchStrategy,
          query: string,
          _currentDate: string,
          _availableTools: ReadonlyArray<string>
        ): Effect.Effect<ReadonlyArray<SubagentTask>, BamlExecutionError> =>
          Effect.gen(function* () {
            if (config.simulateSlowResponses) {
              yield* Effect.sleep(`${config.responseDelayMs} millis`);
            }

            if (config.bamlShouldFail) {
              return yield* Effect.fail(
                new BamlExecutionError({
                  functionName: "GenerateSubagentTasks",
                  input: { strategy, query },
                  cause: "Test failure",
                })
              );
            }

            // Generate mock tasks based on subagent count
            const tasks: SubagentTask[] = [];
            for (let i = 0; i < strategy.subagent_count; i++) {
              tasks.push({
                name: `Test Agent ${i + 1}`,
                prompt: `Research aspect ${i + 1} of: ${query}`,
                priority: "high" as const,
                dependencies: [],
                budget_constraints: "Standard time and resource limits",
                expected_output: "Comprehensive research findings with sources",
                suggested_tools: ["web_search", "web_fetch"],
                scope_boundaries: [
                  "Focus on reliable sources",
                  "Limit to recent information",
                ],
                key_questions: [`What are the key aspects of ${query}?`],
                methodology_approach:
                  "Systematic web research with source validation",
              });
            }

            return tasks;
          }),

        executeResearchTask: (
          task: SubagentTask,
          _availableTools: ReadonlyArray<string>,
          _currentDate: string
        ): Effect.Effect<AgentFinding, BamlExecutionError> =>
          Effect.gen(function* () {
            if (config.simulateSlowResponses) {
              yield* Effect.sleep(`${config.responseDelayMs} millis`);
            }

            // Simulate occasional task failures
            if (
              task.name.includes("fail") ||
              Math.random() < config.bamlFailureRate
            ) {
              return yield* Effect.fail(
                new BamlExecutionError({
                  functionName: "ExecuteResearchTask",
                  input: { task: task.name },
                  cause: "Simulated task failure",
                })
              );
            }

            return {
              agent_name: task.name,
              task_name: task.name,
              status: "completed",
              sources_found: 3,
              summary: `Test findings for ${task.name}. Found comprehensive information about the topic.`,
              tool_calls: [
                {
                  tool_name: "web_search",
                  tool_input: JSON.stringify({ query: task.prompt }),
                  description: "Web search for research",
                  output: "Found 3 relevant sources with high quality content",
                  is_error: false,
                  execution_time_ms: 1200,
                  source_quality_score: 8,
                },
              ],
              key_facts: [
                `Key fact 1 from ${task.name}`,
                `Key fact 2 from ${task.name}`,
                `Key fact 3 from ${task.name}`,
              ],
              source_quality_notes: "High-quality sources found",
              methodology_used: "systematic_search",
              time_taken_minutes: 2,
            };
          }),

        synthesizeFindings: (
          findings: ReadonlyArray<AgentFinding>,
          _strategy: ResearchStrategy,
          originalQuery: string,
          _currentDate: string
        ): Effect.Effect<string, BamlExecutionError> =>
          Effect.gen(function* () {
            if (config.simulateSlowResponses) {
              yield* Effect.sleep(`${config.responseDelayMs} millis`);
            }

            if (config.bamlShouldFail) {
              return yield* Effect.fail(
                new BamlExecutionError({
                  functionName: "SynthesizeFindings",
                  input: { findingsCount: findings.length, originalQuery },
                  cause: "Test failure",
                })
              );
            }

            // Create a simple markdown report
            const report = `# Research Report: ${originalQuery}

## Summary

This is a test synthesized report based on ${findings.length} agent findings.

## Key Findings

${findings.map((f, i) => `${i + 1}. ${f.summary}`).join("\n")}

## Sources

Total sources found: ${findings.reduce((sum, f) => sum + f.sources_found, 0)}

## Conclusion

Comprehensive research completed successfully for the query: "${originalQuery}"
`;

            return report;
          }),

        evaluateResearchQuality: (
          _query: string,
          _findings: ReadonlyArray<AgentFinding>,
          _strategy: ResearchStrategy
        ): Effect.Effect<ResearchQualityMetrics, BamlExecutionError> =>
          Effect.succeed({
            source_diversity: 0.8,
            primary_source_ratio: 0.6,
            recency_score: 0.85,
            authority_score: 0.75,
            fact_density: 0.7,
            citation_completeness: 0.9,
            research_efficiency: 0.85,
            overall_quality_score: 8.0,
          }),
      } as unknown as BamlClientService;
    })
  );

// ============================================================================
// SESSION MANAGER TEST DOUBLE
// ============================================================================

/**
 * In-memory SessionManager for testing
 */
export const SessionManagerServiceTest = Layer.effect(
  SessionManagerService,
  Effect.gen(function* () {
    // Create in-memory state
    const activeSessions = yield* Ref.make(
      HashMap.empty<SessionId, ResearchSession>()
    );
    const sessionHistory = yield* Ref.make(Chunk.empty<ResearchSession>());

    // Type assertion: Ensures test double matches contract
    return {
      createSession: (
        query: string,
        context = ""
      ): Effect.Effect<ResearchSession> =>
        Effect.gen(function* () {
          const session = yield* createNewSession(query, context);

          yield* Ref.update(activeSessions, (sessions) =>
            HashMap.set(sessions, session.sessionId, session)
          );

          return session;
        }),

      getSession: (sessionId: SessionId) =>
        Effect.gen(function* () {
          const sessions = yield* Ref.get(activeSessions);
          const session = HashMap.get(sessions, sessionId);

          if (session._tag === "None") {
            return yield* Effect.fail(
              new SessionNotFoundError({ sessionId: sessionId as string })
            );
          }

          return session.value;
        }),

      updateSessionStatus: (sessionId: SessionId, newStatus: SessionStatus) =>
        Effect.gen(function* () {
          const sessions = yield* Ref.get(activeSessions);
          const maybeSession = HashMap.get(sessions, sessionId);

          if (maybeSession._tag === "None") {
            return yield* Effect.fail(
              new SessionNotFoundError({ sessionId: sessionId as string })
            );
          }

          const session = maybeSession.value;

          if (!canTransitionTo(session.status, newStatus)) {
            return yield* Effect.fail(
              new SessionStateError({
                sessionId: sessionId as string,
                currentState: session.status,
                attemptedTransition: newStatus,
              })
            );
          }

          const updated = new ResearchSession({
            ...session,
            status: newStatus,
            updatedAt: DateTime.unsafeNow(),
          });

          yield* Ref.update(activeSessions, (sessions) =>
            HashMap.set(sessions, sessionId, updated)
          );

          return updated;
        }),

      updateSessionStrategy: (
        sessionId: SessionId,
        strategy: ResearchStrategy
      ) =>
        Effect.gen(function* () {
          const sessions = yield* Ref.get(activeSessions);
          const maybeSession = HashMap.get(sessions, sessionId);

          if (maybeSession._tag === "None") {
            return yield* Effect.fail(
              new SessionNotFoundError({ sessionId: sessionId as string })
            );
          }

          const session = maybeSession.value;
          const updated = new ResearchSession({
            ...session,
            strategy,
            updatedAt: DateTime.unsafeNow(),
          });

          yield* Ref.update(activeSessions, (sessions) =>
            HashMap.set(sessions, sessionId, updated)
          );

          return updated;
        }),

      addAgentFinding: (_sessionId: SessionId, _finding: AgentFinding) =>
        Effect.void, // Simplified for tests

      completeSession: (
        sessionId: SessionId,
        result: SynthesizedResult,
        findings?: ReadonlyArray<AgentFinding>
      ) =>
        Effect.gen(function* () {
          const sessions = yield* Ref.get(activeSessions);
          const maybeSession = HashMap.get(sessions, sessionId);

          if (maybeSession._tag === "None") {
            return yield* Effect.fail(
              new SessionNotFoundError({ sessionId: sessionId as string })
            );
          }

          const session = maybeSession.value;
          const now = DateTime.unsafeNow();

          const completed = new ResearchSession({
            ...session,
            status: "completed",
            synthesizedResult: result,
            agentFindings: findings ?? session.agentFindings,
            totalDuration: now.epochMillis - session.createdAt.epochMillis,
            updatedAt: now,
          });

          yield* Ref.update(activeSessions, (sessions) =>
            HashMap.remove(sessions, sessionId)
          );
          yield* Ref.update(sessionHistory, (history) =>
            Chunk.append(history, completed)
          );

          return completed;
        }),

      failSession: (sessionId: SessionId, errorMessage: string) =>
        Effect.gen(function* () {
          const sessions = yield* Ref.get(activeSessions);
          const maybeSession = HashMap.get(sessions, sessionId);

          if (maybeSession._tag === "None") {
            return yield* Effect.fail(
              new SessionNotFoundError({ sessionId: sessionId as string })
            );
          }

          const session = maybeSession.value;
          const now = DateTime.unsafeNow();

          const failed = new ResearchSession({
            ...session,
            status: "failed",
            errorMessage,
            totalDuration: now.epochMillis - session.createdAt.epochMillis,
            updatedAt: now,
          });

          yield* Ref.update(activeSessions, (sessions) =>
            HashMap.remove(sessions, sessionId)
          );
          yield* Ref.update(sessionHistory, (history) =>
            Chunk.append(history, failed)
          );

          return failed;
        }),

      getAllSessions: () =>
        Effect.gen(function* () {
          const sessions = yield* Ref.get(activeSessions);
          return Array.from(HashMap.values(sessions));
        }),

      getSessionHistory: (limit?: number) =>
        Effect.gen(function* () {
          const history = yield* Ref.get(sessionHistory);
          const historyArray = Chunk.toReadonlyArray(history);

          if (limit !== undefined && limit > 0) {
            return historyArray.slice(-limit);
          }

          return historyArray;
        }),

      getSessionStats: () =>
        Effect.gen(function* () {
          const active = yield* Ref.get(activeSessions);
          const history = yield* Ref.get(sessionHistory);
          const historyArray = Chunk.toReadonlyArray(history);

          return {
            activeSessions: HashMap.size(active),
            completedSessions: historyArray.filter(
              (s) => s.status === "completed"
            ).length,
            failedSessions: historyArray.filter((s) => s.status === "failed")
              .length,
            totalSessions: HashMap.size(active) + historyArray.length,
            averageDuration: 0,
          };
        }),

      // Minimal stubs for streaming in tests (no real-time updates needed here)
      getSessionStatusStream: (_sessionId: SessionId) =>
        Stream.fromIterable<SessionStatus>([]),
      publishAgentProgress: (_sid, _event) => Effect.void,
      getAgentProgressStream: (_sid: SessionId) => Stream.fromIterable<any>([]),
    } satisfies SessionManagerContract as unknown as SessionManagerService;
  })
);

// ============================================================================
// CONFIGURATION TEST DOUBLE
// ============================================================================

/**
 * ConfigServiceTest - Test configuration with mock API keys
 *
 * Provides test API keys for isolated testing without real credentials.
 * Defaults to "exa" as the search provider for tests.
 *
 * Note: Uses `satisfies AppConfig` to ensure type safety, then casts to ConfigService
 * because Effect.Service adds internal tags that aren't directly constructible.
 */
export const ConfigServiceTest = Layer.effect(
  ConfigService,
  Effect.succeed({
    searchProvider: "exa",
    braveApiKey: Redacted.make("test-brave-api-key"),
    exaApiKey: Redacted.make("test-exa-api-key"),
    perplexityApiKey: Redacted.make("test-perplexity-api-key"),
    tavilyApiKey: Redacted.make("test-tavily-api-key"),
    anthropicApiKey: Redacted.make("test-anthropic-api-key"),
    openaiApiKey: undefined,
    googleApiKey: undefined,
  } satisfies import("../ConfigService.js").AppConfig as unknown as ConfigService)
);

// ============================================================================
// TOOL SERVICES TEST DOUBLES
// ============================================================================

export const WebSearchServiceTest = Layer.effect(
  WebSearchService,
  Effect.gen(function* () {
    return {
      search: (_input: WebSearchInput) =>
        Effect.succeed([
          {
            title: "Test Search Result 1",
            url: "https://example.com/result1",
            snippet: "This is a test search result snippet",
            publishedDate: new Date(),
          },
          {
            title: "Test Search Result 2",
            url: "https://example.com/result2",
            snippet: "Another test search result",
            publishedDate: new Date(),
          },
        ]),
    };
  })
);

export const WebFetchServiceTest = Layer.effect(
  WebFetchService,
  Effect.gen(function* () {
    return {
      fetch: (input: WebFetchInput) =>
        Effect.succeed({
          content: `Mock fetched content from ${input.url}. This is a test response with comprehensive information about the topic.`,
          title: "Test Page Title",
          url: input.url,
          wordCount: 100,
          contentType: "article" as const,
          extractionQuality: "high" as const,
        }),
    } as unknown as WebFetchService;
  })
);

export const ToolRouterServiceTest = Layer.effect(
  ToolRouterService,
  Effect.gen(function* () {
    return {
      getAvailableTools: Effect.succeed([
        "web_search",
        "web_fetch",
        "launch_extended_search_task",
      ]),

      getToolMetadata: Effect.succeed([
        {
          name: "web_search",
          description: "Search the web using Brave Search API",
          requiresAuth: false,
          category: "web" as const,
        },
        {
          name: "web_fetch",
          description: "Fetch complete webpage content from a URL",
          requiresAuth: false,
          category: "web" as const,
        },
      ] satisfies ReadonlyArray<ToolMetadata>),

      getToolInfo: (toolName: string) =>
        Effect.succeed({
          // Test double: accepts any tool name for flexibility in testing
          // Type assertion is intentional here to allow mock to be more permissive than production
          name: toolName,
          description: `Mock tool: ${toolName}`,
          requiresAuth: false,
          category: "web" as const,
        } as ToolMetadata),

      routeToolCall: (_toolName: string, _input: unknown) =>
        Effect.succeed({ success: true, result: "Mock tool execution result" }),
    } as unknown as ToolRouterService;
  })
);

// ============================================================================
// ORCHESTRATOR SERVICE TEST DOUBLE
// ============================================================================

/**
 * Test version of MultiAgentOrchestratorService that uses test doubles
 *
 * This is built directly from test dependencies instead of using .Default
 * to ensure test doubles are actually used instead of production layers.
 */
export const MultiAgentOrchestratorServiceTest = Layer.effect(
  MultiAgentOrchestratorService,
  Effect.gen(function* () {
    // Acquire test double dependencies from the Effect context
    // These will resolve to test doubles because of Layer.provide below
    const baml = yield* BamlClientService;
    const sessionManager = yield* SessionManagerService;
    const toolRouter = yield* ToolRouterService;

    yield* Effect.logInfo("MultiAgentOrchestrator (TEST) initialized");

    // Return the exact same service interface as production
    // The implementation will use test doubles naturally through closures
    return {
      _tag: "app/MultiAgentOrchestratorService",
      processQuery: (
        queryText: string,
        context = "",
        options: Partial<OrchestrationOptions> = {}
      ): Effect.Effect<
        ResearchSession,
        OrchestrationError | BamlExecutionError | SessionNotFoundError
      > =>
        Effect.gen(function* () {
          const opts = { ...DEFAULT_OPTIONS, ...options };
          const currentDate = new Date().toISOString();

          // Validate query is not empty
          if (!queryText || queryText.trim().length === 0) {
            return yield* Effect.fail(
              new OrchestrationError({
                phase: "validation",
                reason: "Query text cannot be empty",
                context: { queryText, userContext: context },
              })
            );
          }

          yield* Effect.logInfo(
            `[TEST] Starting research session for: "${queryText}"`
          );

          // Create session
          const session = yield* sessionManager.createSession(
            queryText,
            context
          );
          const sessionId = session.sessionId;

          // Wrap entire process in error handler
          return yield* Effect.gen(function* () {
            // Phase 1: Determine if research is needed
            yield* Effect.logInfo(
              "[TEST] Phase 1: Evaluating research need..."
            );
            yield* sessionManager.updateSessionStatus(sessionId, "planning");

            const decision = yield* baml.determineResearchNeed(
              queryText,
              context,
              currentDate
            );

            if (!decision.needs_research) {
              yield* Effect.logInfo(
                "[TEST] Simple query - no full research needed"
              );
              const simpleResult = yield* handleSimpleResponse(
                sessionManager,
                sessionId,
                decision.reasoning
              );
              return simpleResult;
            }

            // Phase 2: Plan research strategy
            yield* Effect.logInfo(
              "[TEST] Phase 2: Planning research strategy..."
            );
            const availableTools = yield* toolRouter.getAvailableTools;

            const strategy = yield* baml.planResearchStrategy(
              queryText,
              context,
              currentDate,
              availableTools
            );

            // Enforce subagent limits
            const cappedStrategy = {
              ...strategy,
              subagent_count: Math.min(
                strategy.subagent_count,
                opts.maxParallelSubagents
              ),
            };

            if (strategy.subagent_count > opts.maxParallelSubagents) {
              yield* Effect.logWarning(
                `[TEST] Capping subagents from ${strategy.subagent_count} to ${opts.maxParallelSubagents}`
              );
            }

            yield* sessionManager.updateSessionStrategy(
              sessionId,
              cappedStrategy
            );

            yield* Effect.logInfo(
              `[TEST] Strategy: ${cappedStrategy.query_type} with ${cappedStrategy.subagent_count} agents`
            );

            // Phase 3: Generate subagent tasks
            yield* Effect.logInfo(
              "[TEST] Phase 3: Generating subagent tasks..."
            );
            const tasks = yield* baml.generateSubagentTasks(
              cappedStrategy,
              queryText,
              currentDate,
              availableTools
            );

            yield* Effect.logInfo(`[TEST] Generated ${tasks.length} tasks`);

            // Phase 4: Execute subagents in parallel
            yield* Effect.logInfo(
              "[TEST] Phase 4: Executing research subagents in parallel..."
            );
            yield* sessionManager.updateSessionStatus(sessionId, "executing");

            const findings = yield* executeSubagentsParallel(
              baml,
              sessionManager,
              sessionId,
              tasks,
              availableTools,
              currentDate,
              opts.maxParallelSubagents
            );

            yield* Effect.logInfo(
              `[TEST] Completed research with ${findings.length} agent findings`
            );

            // Phase 5: Synthesize findings
            yield* Effect.logInfo(
              "[TEST] Phase 5: Synthesizing research findings..."
            );
            yield* sessionManager.updateSessionStatus(
              sessionId,
              "synthesizing"
            );

            const report = yield* baml.synthesizeFindings(
              findings,
              cappedStrategy,
              queryText,
              currentDate
            );

            // Phase 6: Extract sources and create final result
            yield* Effect.logInfo(
              "[TEST] Phase 6: Finalizing research session..."
            );
            const sources = extractSourcesFromFindings(findings);

            const synthesizedResult = new SynthesizedResult({
              answer: report,
              key_findings: Chunk.toReadonlyArray(
                Chunk.flatMap(Chunk.fromIterable(findings), (f) =>
                  Chunk.fromIterable(f.key_facts)
                )
              ).slice(0, 20), // Top 20 key findings
              sources_used: sources.map((s) => s.url),
              confidence_level: calculateAverageConfidence(findings),
              methodology_notes: `[TEST] Multi-agent research using ${cappedStrategy.query_type} approach with ${findings.length} agents`,
              limitations: identifyLimitations(findings),
            });

            // Complete session (ResearchSession schema validates findings automatically)
            const completedSession = yield* sessionManager.completeSession(
              sessionId,
              synthesizedResult,
              findings
            );

            yield* Effect.logInfo(
              `[TEST] Research completed successfully! ${findings.length} agents, ${sources.length} sources`
            );

            return completedSession;
          }).pipe(
            // Handle all errors and mark session as failed
            Effect.catchAll((error) =>
              Effect.gen(function* () {
                yield* Effect.logError(
                  `[TEST] Research session failed: ${JSON.stringify(error)}`
                );

                // Determine error message based on error type
                const errorMessage = getErrorMessage(error);

                // Mark session as failed
                yield* sessionManager.failSession(sessionId, errorMessage);

                // Re-throw as OrchestrationError
                return yield* Effect.fail(
                  new OrchestrationError({
                    phase: "execution",
                    reason: errorMessage,
                    context: { sessionId: sessionId as string },
                  })
                );
              })
            ),
            Effect.withSpan(
              "MultiAgentOrchestratorService.processQuery[TEST]",
              {
                attributes: {
                  query: queryText.slice(0, 100),
                  sessionId: sessionId as string,
                },
              }
            )
          );
        }),

      // Start async pipeline and return the created session immediately
      startStreamingQuery: (
        queryText: string,
        context = "",
        options: Partial<OrchestrationOptions> = {}
      ): Effect.Effect<
        ResearchSession,
        OrchestrationError | BamlExecutionError
      > =>
        Effect.gen(function* () {
          const opts = { ...DEFAULT_OPTIONS, ...options };
          const currentDate = new Date().toISOString();

          if (!queryText || queryText.trim().length === 0) {
            return yield* Effect.fail(
              new OrchestrationError({
                phase: "validation",
                reason: "Query text cannot be empty",
                context: { queryText, userContext: context },
              })
            );
          }

          const session = yield* sessionManager.createSession(
            queryText,
            context
          );
          const sessionId = session.sessionId;

          const run = Effect.gen(function* () {
            // Phase 1
            yield* sessionManager.updateSessionStatus(sessionId, "planning");
            const decision = yield* baml.determineResearchNeed(
              queryText,
              context,
              currentDate
            );
            if (!decision.needs_research) {
              return yield* handleSimpleResponse(
                sessionManager,
                sessionId,
                decision.reasoning
              );
            }
            const availableTools = yield* toolRouter.getAvailableTools;
            const strategy = yield* baml.planResearchStrategy(
              queryText,
              context,
              currentDate,
              availableTools
            );
            const capped = {
              ...strategy,
              subagent_count: Math.min(
                strategy.subagent_count,
                opts.maxParallelSubagents
              ),
            };
            yield* sessionManager.updateSessionStrategy(sessionId, capped);
            const tasks = yield* baml.generateSubagentTasks(
              capped,
              queryText,
              currentDate,
              availableTools
            );
            yield* sessionManager.updateSessionStatus(sessionId, "executing");
            const findings = yield* executeSubagentsParallel(
              baml,
              sessionManager,
              sessionId,
              tasks,
              availableTools,
              currentDate,
              opts.maxParallelSubagents
            );
            yield* sessionManager.updateSessionStatus(
              sessionId,
              "synthesizing"
            );
            const report = yield* baml.synthesizeFindings(
              findings,
              capped,
              queryText,
              currentDate
            );
            const sources = extractSourcesFromFindings(findings);
            const synthesizedResult = new SynthesizedResult({
              answer: report,
              key_findings: Chunk.toReadonlyArray(
                Chunk.flatMap(Chunk.fromIterable(findings), (f) =>
                  Chunk.fromIterable(f.key_facts)
                )
              ).slice(0, 20),
              sources_used: sources.map((s) => s.url),
              confidence_level: calculateAverageConfidence(findings),
              methodology_notes: `[TEST] Multi-agent research using ${capped.query_type} approach with ${findings.length} agents`,
              limitations: identifyLimitations(findings),
            });
            return yield* sessionManager.completeSession(
              sessionId,
              synthesizedResult,
              findings
            );
          }).pipe(
            Effect.catchAll((error) =>
              Effect.gen(function* () {
                const errorMessage = getErrorMessage(error);
                yield* sessionManager.failSession(sessionId, errorMessage);
                return yield* Effect.fail(
                  new OrchestrationError({
                    phase: "execution",
                    reason: errorMessage,
                  })
                );
              })
            )
          );
          yield* Effect.forkDaemon(run);
          return session;
        }),
    };
  })
).pipe(
  // CRITICAL: Provide test double dependencies so the service uses fakes
  Layer.provide(
    Layer.mergeAll(
      BamlClientServiceTest(),
      SessionManagerServiceTest,
      ToolRouterServiceTest
    )
  )
);

// ============================================================================
// COMPOSED TEST LAYER
// ============================================================================

/**
 * Complete test layer with all service dependencies using test doubles
 *
 * **IMPORTANT**: This layer uses IN-MEMORY test doubles, NOT real APIs.
 * All BAML/LLM calls return predictable mock data without making network requests.
 *
 * Use this as the base layer for all integration tests that should be fast
 * and deterministic.
 *
 * @example
 * ```ts
 * const testEffect = Effect.gen(function* () {
 *   const orchestrator = yield* MultiAgentOrchestratorService;
 *   const result = yield* orchestrator.processQuery("test", "");
 * }).pipe(Effect.provide(TestAppLayer));
 * ```
 */
export const TestAppLayer = Layer.mergeAll(
  ConfigServiceTest,
  BamlClientServiceTest(),
  SessionManagerServiceTest,
  ToolRouterServiceTest,
  WebSearchServiceTest,
  WebFetchServiceTest
).pipe(Layer.provideMerge(MultiAgentOrchestratorServiceTest));

/**
 * Test layer with configured failure behavior
 *
 * Use this to test error handling and recovery scenarios.
 *
 * @example
 * ```ts
 * const FailingLayer = TestAppLayerWithConfig({
 *   bamlShouldFail: true,
 *   bamlFailureRate: 0.5
 * });
 * ```
 */
export const TestAppLayerWithConfig = (config: Partial<TestDoublesConfig>) =>
  Layer.mergeAll(
    ConfigServiceTest,
    BamlClientServiceTest({ ...defaultTestConfig, ...config }),
    SessionManagerServiceTest,
    ToolRouterServiceTest,
    WebSearchServiceTest,
    WebFetchServiceTest,
    MultiAgentOrchestratorService.Default
  );
