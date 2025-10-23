import { Chunk, Effect } from "effect";
import type {
  AgentFinding,
  ResearchDecision,
  ResearchStrategy,
  Source,
  SubagentTask,
  ToolCall,
} from "../../baml_client/types.js";
import {
  BamlExecutionError,
  OrchestrationError,
  SessionNotFoundError,
  type SessionStateError,
} from "../domain/errors.js";
import type { ResearchSession, SessionId } from "../domain/models/session.js";
import { SynthesizedResult } from "../domain/models/session.js";
import { BamlClientService } from "./BamlClientService.js";
import { SessionManagerService } from "./SessionManagerService.js";
import { ToolRouterService } from "./ToolRouterService.js";

/**
 * Orchestration configuration options
 */
export interface OrchestrationOptions {
  readonly maxParallelSubagents: number;
  readonly qualityThreshold: number;
  readonly preDecision?: ResearchDecision;
}

/**
 * Default orchestration options
 * @internal - exported for testing purposes
 */
export const DEFAULT_OPTIONS: OrchestrationOptions = {
  maxParallelSubagents: 10,
  qualityThreshold: 7.0,
};

// ============================================================================
// PHASE EXTRACTION FUNCTIONS (ORCHESTRATION PIPELINE)
// ============================================================================

/**
 * Phase 1: Determine if the query needs full research
 *
 * Uses the BAML General Assistant to decide if comprehensive research is needed
 * or if the query is simple/conversational.
 *
 * @param baml - BAML client service for LLM interactions
 * @param sessionManager - Session management service
 * @param queryText - User's research query
 * @param context - Additional context provided by user
 * @param currentDate - Current ISO date for temporal context
 * @param sessionId - Session identifier for status updates
 * @returns Effect with research decision
 *
 * @internal - exported for testing purposes
 */
export function determineResearchNeed(
  baml: BamlClientService,
  sessionManager: SessionManagerService,
  queryText: string,
  context: string,
  currentDate: string,
  sessionId: SessionId
): Effect.Effect<
  ResearchDecision,
  BamlExecutionError | SessionNotFoundError | SessionStateError
> {
  return Effect.gen(function* () {
    yield* Effect.logInfo("Phase 1: Evaluating research need...");
    yield* sessionManager.updateSessionStatus(sessionId, "planning");

    const decision = yield* baml.determineResearchNeed(
      queryText,
      context,
      currentDate
    );

    return decision;
  }).pipe(
    Effect.withSpan("orchestrator.phase1.determineResearchNeed", {
      attributes: {
        "app.query.length": queryText.length,
        "app.context.present": context.length > 0,
        "app.session.id": sessionId as string,
      },
    })
  );
}

/**
 * Phase 2: Plan research strategy
 *
 * Uses the BAML Research Lead Agent to create a comprehensive research strategy
 * including query type classification, approach, and required subagent count.
 *
 * @param baml - BAML client service for LLM interactions
 * @param sessionManager - Session management service
 * @param toolRouter - Tool router for discovering available tools
 * @param queryText - User's research query
 * @param context - Additional context provided by user
 * @param currentDate - Current ISO date for temporal context
 * @param sessionId - Session identifier for status updates
 * @param maxSubagents - Maximum allowed subagent count (for capping)
 * @returns Effect with research strategy (potentially capped)
 *
 * @internal - exported for testing purposes
 */
export function planResearch(
  baml: BamlClientService,
  sessionManager: SessionManagerService,
  toolRouter: ToolRouterService,
  queryText: string,
  context: string,
  currentDate: string,
  sessionId: SessionId,
  maxSubagents: number
): Effect.Effect<
  ResearchStrategy,
  BamlExecutionError | SessionNotFoundError | SessionStateError
> {
  return Effect.gen(function* () {
    yield* Effect.logInfo("Phase 2: Planning research strategy...");
    const availableTools = yield* toolRouter.getAvailableTools;

    // Stream planning updates for transparency
    const strategy = yield* baml.planResearchStrategyWithProgress(
      queryText,
      context,
      currentDate,
      availableTools,
      (p) =>
        sessionManager
          .publishAgentProgress(sessionId, {
            type: "plan_update",
            text: `type=${p.query_type ?? "?"} subagents=${p.subagent_count ?? "?"} approach=${p.approach ?? "?"}`,
          })
          .pipe(Effect.catchAll(() => Effect.void))
    );

    // Enforce subagent limits
    const cappedStrategy = {
      ...strategy,
      subagent_count: Math.min(strategy.subagent_count, maxSubagents),
    };

    if (strategy.subagent_count > maxSubagents) {
      yield* Effect.logWarning(
        `Capping subagents from ${strategy.subagent_count} to ${maxSubagents}`
      );
    }

    yield* sessionManager.updateSessionStrategy(sessionId, cappedStrategy);

    yield* Effect.logInfo(
      `Strategy: ${cappedStrategy.query_type} with ${cappedStrategy.subagent_count} agents`
    );

    return cappedStrategy;
  }).pipe(
    Effect.withSpan("orchestrator.phase2.planResearch", {
      attributes: {
        "app.query.length": queryText.length,
        "app.max.subagents": maxSubagents,
        "app.session.id": sessionId as string,
      },
    })
  );
}

/**
 * Phase 3: Generate subagent tasks
 *
 * Uses the BAML Task Planner to decompose the research strategy into
 * specific, actionable tasks for individual subagents.
 *
 * @param baml - BAML client service for LLM interactions
 * @param strategy - Research strategy from Phase 2
 * @param queryText - User's research query
 * @param currentDate - Current ISO date for temporal context
 * @param availableTools - List of available tool names
 * @returns Effect with array of subagent tasks
 *
 * @internal - exported for testing purposes
 */
export function generateResearchTasks(
  baml: BamlClientService,
  strategy: ResearchStrategy,
  queryText: string,
  currentDate: string,
  availableTools: ReadonlyArray<string>
): Effect.Effect<ReadonlyArray<SubagentTask>, BamlExecutionError> {
  return Effect.gen(function* () {
    yield* Effect.logInfo("Phase 3: Generating subagent tasks...");
    let announced = 0;
    const tasks = yield* baml.generateSubagentTasksWithProgress(
      strategy,
      queryText,
      currentDate,
      availableTools,
      (partial) =>
        Effect.gen(function* () {
          // announce new tasks as they appear
          for (let i = announced; i < partial.length; i++) {
            announced++;
          }
          return undefined;
        })
    );

    yield* Effect.logInfo(`Generated ${tasks.length} tasks`);

    return tasks;
  }).pipe(
    Effect.withSpan("orchestrator.phase3.generateTasks", {
      attributes: {
        "app.strategy.queryType": strategy.query_type,
        "app.strategy.subagentCount": strategy.subagent_count,
        "app.tools.available": availableTools.length,
      },
    })
  );
}

/**
 * Phase 5 & 6: Synthesize research and finalize session
 *
 * Uses the BAML Synthesis Agent to combine agent findings into a coherent
 * research report, then creates the final session with all metadata.
 *
 * @param baml - BAML client service for LLM interactions
 * @param sessionManager - Session management service
 * @param findings - Results from all executed subagents
 * @param strategy - Research strategy that was executed
 * @param queryText - Original user query
 * @param currentDate - Current ISO date for temporal context
 * @param sessionId - Session identifier for final update
 * @returns Effect with completed research session
 *
 * @internal - exported for testing purposes
 */
export function synthesizeResearch(
  baml: BamlClientService,
  sessionManager: SessionManagerService,
  findings: ReadonlyArray<AgentFinding>,
  strategy: ResearchStrategy,
  queryText: string,
  currentDate: string,
  sessionId: SessionId
): Effect.Effect<
  ResearchSession,
  BamlExecutionError | SessionNotFoundError | SessionStateError
> {
  return Effect.gen(function* () {
    yield* Effect.logInfo("Phase 5: Synthesizing research findings...");
    yield* sessionManager.updateSessionStatus(sessionId, "synthesizing");
    // Write a log hint that synthesis started
    yield* sessionManager
      .publishAgentProgress(sessionId, {
        type: "started",
        agentIndex: 0,
        taskName: "synthesis",
      })
      .pipe(Effect.catchAll(() => Effect.void));

    // Stream tokens to stdout for low-latency UX while accumulating final report
    const report = yield* baml.streamSynthesisToStdout(
      findings,
      strategy,
      queryText,
      currentDate
    );
    // Mark synthetic agent complete for logs
    yield* sessionManager
      .publishAgentProgress(sessionId, {
        type: "completed",
        agentIndex: 0,
        taskName: "synthesis",
        sourcesFound: findings.reduce((s, f) => s + f.sources_found, 0),
        facts: findings.reduce((s, f) => s + f.key_facts.length, 0),
      })
      .pipe(Effect.catchAll(() => Effect.void));

    // Phase 6: Extract sources and create final result
    yield* Effect.logInfo("Phase 6: Finalizing research session...");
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
      methodology_notes: `Multi-agent research using ${strategy.query_type} approach with ${findings.length} agents`,
      limitations: identifyLimitations(findings),
    });

    // Complete session (ResearchSession schema validates findings automatically)
    const completedSession = yield* sessionManager.completeSession(
      sessionId,
      synthesizedResult,
      findings
    );

    yield* Effect.logInfo(
      `Research completed successfully! ${findings.length} agents, ${sources.length} sources`
    );

    return completedSession;
  }).pipe(
    Effect.withSpan("orchestrator.phase5and6.synthesizeResearch", {
      attributes: {
        "app.findings.count": findings.length,
        "app.strategy.queryType": strategy.query_type,
        "app.session.id": sessionId as string,
      },
    })
  );
}

/**
 * MultiAgentOrchestratorService - Coordinates multi-agent research workflows
 *
 * Orchestrates the complete research pipeline using Effect's structured concurrency:
 * 1. Determine if research is needed
 * 2. Plan research strategy
 * 3. Generate subagent tasks
 * 4. Execute agents in parallel with bounded concurrency
 * 5. Synthesize findings into final report
 * 6. Update session with results
 *
 * **Key Features:**
 * - Structured concurrency with Effect.forEach
 * - Automatic cleanup on interruption
 * - Session state machine integration
 * - Graceful degradation (failed agents don't fail entire research)
 * - Comprehensive error handling and recovery
 *
 * @example
 * ```ts
 * Effect.gen(function* () {
 *   const orchestrator = yield* MultiAgentOrchestratorService;
 *
 *   const session = yield* orchestrator.processQuery(
 *     "What is Effect-TS?",
 *     "User learning functional programming",
 *     { maxParallelSubagents: 5 }
 *   );
 *
 *   yield* Effect.logInfo("Research complete", {
 *     answer: session.synthesizedResult?.answer
 *   });
 * });
 * ```
 */
export class MultiAgentOrchestratorService extends Effect.Service<MultiAgentOrchestratorService>()(
  "app/MultiAgentOrchestratorService",
  {
    dependencies: [
      BamlClientService.Default,
      SessionManagerService.Default,
      ToolRouterService.Default,
    ],
    effect: Effect.gen(function* () {
      // Acquire dependencies during layer construction
      const baml = yield* BamlClientService;
      const sessionManager = yield* SessionManagerService;
      const toolRouter = yield* ToolRouterService;

      yield* Effect.logInfo("MultiAgentOrchestrator initialized");

      return {
        /**
         * Main entry point for processing user queries
         *
         * Executes the complete research pipeline with proper error handling
         * and session state management.
         *
         * @param queryText - User's research query
         * @param context - Additional context for the research
         * @param options - Orchestration options (concurrency limits, etc.)
         * @returns Completed research session
         */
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
              `Starting research session for: "${queryText}"`
            );

            // Create session
            const session = yield* sessionManager.createSession(
              queryText,
              context
            );
            const sessionId = session.sessionId;

            // Wrap entire process in error handler
            return yield* Effect.gen(function* () {
              // Phase 1: Determine if research is needed (allow preDecision to avoid duplicate LLM calls)
              // Use opts.preDecision if provided, otherwise determine need for research
              let decision: ResearchDecision;
              if (opts.preDecision) {
                yield* sessionManager.updateSessionStatus(
                  sessionId,
                  "planning"
                );
                decision = opts.preDecision;
              } else {
                decision = yield* determineResearchNeed(
                  baml,
                  sessionManager,
                  queryText,
                  context,
                  currentDate,
                  sessionId
                );
              }

              if (!decision.needs_research) {
                yield* Effect.logInfo("Simple query - no full research needed");
                return yield* handleSimpleResponse(
                  sessionManager,
                  sessionId,
                  decision.reasoning
                );
              }

              // Phase 2: Plan research strategy
              const strategy = yield* planResearch(
                baml,
                sessionManager,
                toolRouter,
                queryText,
                context,
                currentDate,
                sessionId,
                opts.maxParallelSubagents
              );

              // Phase 3: Generate subagent tasks
              const availableTools = yield* toolRouter.getAvailableTools;
              const tasks = yield* generateResearchTasks(
                baml,
                strategy,
                queryText,
                currentDate,
                availableTools
              );

              // Phase 4: Execute subagents in parallel (already extracted)
              yield* Effect.logInfo(
                "Phase 4: Executing research subagents in parallel..."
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
                `Completed research with ${findings.length} agent findings`
              );

              // Phase 5 & 6: Synthesize and finalize
              return yield* synthesizeResearch(
                baml,
                sessionManager,
                findings,
                strategy,
                queryText,
                currentDate,
                sessionId
              );
            }).pipe(
              // Handle all errors and mark session as failed
              Effect.catchAll((error) =>
                Effect.gen(function* () {
                  yield* Effect.logError(
                    `Research session failed: ${JSON.stringify(error)}`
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
              Effect.withSpan("MultiAgentOrchestratorService.processQuery", {
                attributes: {
                  query: queryText.slice(0, 100),
                  sessionId: sessionId as string,
                },
              })
            );
          }),

        /**
         * Start research asynchronously and return immediately with the session.
         *
         * Runs the full pipeline in a background fiber while callers can
         * subscribe to status updates via SessionManagerService.getSessionStatusStream.
         * This keeps the orchestration logic consistent with processQuery.
         */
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

            // Create session immediately and launch the pipeline in a scoped fiber
            const session = yield* sessionManager.createSession(
              queryText,
              context
            );
            const sessionId = session.sessionId;

            const runPipeline = Effect.gen(function* () {
              // Phase 1
              // Use opts.preDecision if provided, otherwise determine need for research
              let decision: ResearchDecision;
              if (opts.preDecision) {
                yield* sessionManager.updateSessionStatus(
                  sessionId,
                  "planning"
                );
                decision = opts.preDecision;
              } else {
                decision = yield* determineResearchNeed(
                  baml,
                  sessionManager,
                  queryText,
                  context,
                  currentDate,
                  sessionId
                );
              }

              if (!decision.needs_research) {
                yield* Effect.logInfo("Simple query - no full research needed");
                return yield* handleSimpleResponse(
                  sessionManager,
                  sessionId,
                  decision.reasoning
                );
              }

              // Phase 2
              const strategy = yield* planResearch(
                baml,
                sessionManager,
                toolRouter,
                queryText,
                context,
                currentDate,
                sessionId,
                opts.maxParallelSubagents
              );

              // Phase 3
              const availableTools = yield* toolRouter.getAvailableTools;
              const tasks = yield* generateResearchTasks(
                baml,
                strategy,
                queryText,
                currentDate,
                availableTools
              );

              // Phase 4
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

              // Phase 5 & 6
              return yield* synthesizeResearch(
                baml,
                sessionManager,
                findings,
                strategy,
                queryText,
                currentDate,
                sessionId
              );
            }).pipe(
              Effect.catchAll((error) =>
                Effect.gen(function* () {
                  // Convert errors to failed session and finish
                  const errorMessage = getErrorMessage(error);
                  yield* sessionManager.failSession(sessionId, errorMessage);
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
                "MultiAgentOrchestratorService.startStreamingQuery",
                {
                  attributes: {
                    query: queryText.slice(0, 100),
                    sessionId: sessionId as string,
                  },
                }
              )
            );

            // Run in background (daemon fiber, no Scope requirement for callers)
            yield* Effect.forkDaemon(runPipeline);

            return session;
          }),
      };
    }),
  }
) {}

// ============================================================================
// HELPER FUNCTIONS (PURE)
// ============================================================================

/**
 * Handle simple responses that don't need full research
 */
/** @internal - exported for testing purposes */
export function handleSimpleResponse(
  sessionManager: SessionManagerService,
  sessionId: SessionId,
  reasoning: string
): Effect.Effect<ResearchSession, SessionNotFoundError> {
  return Effect.gen(function* () {
    const simpleResult = new SynthesizedResult({
      answer: `This query appears to be conversational or very simple in nature: ${reasoning}.\n\nIf you need comprehensive research on this topic, please rephrase your query to be more specific or detailed.`,
      key_findings: [
        "Query identified as conversational or simple",
        "No comprehensive research required",
      ],
      sources_used: [],
      confidence_level: 0.9,
      methodology_notes: "Simple response without full research pipeline",
      limitations: ["Limited to initial assessment without deep research"],
    });

    return yield* sessionManager.completeSession(sessionId, simpleResult, []);
  });
}

/**
 * Execute subagents in parallel with bounded concurrency and error recovery
 *
 * Uses Effect.forEach for structured concurrency - if the fiber is interrupted,
 * all running agents are automatically cleaned up.
 */
/** @internal - exported for testing purposes */
export function executeSubagentsParallel(
  baml: BamlClientService,
  sessionManager: SessionManagerService,
  sessionId: SessionId,
  tasks: ReadonlyArray<SubagentTask>,
  availableTools: ReadonlyArray<string>,
  currentDate: string,
  maxConcurrency: number
): Effect.Effect<ReadonlyArray<AgentFinding>, never> {
  return Effect.gen(function* () {
    yield* Effect.logInfo(
      `Executing ${tasks.length} agents with max concurrency ${maxConcurrency}`
    );

    // Execute all tasks in parallel with bounded concurrency
    // Individual failures are caught and converted to failed findings
    const findings = yield* Effect.forEach(
      tasks,
      (task, index) =>
        executeSubagentWithRecovery(
          baml,
          sessionManager,
          sessionId,
          task,
          availableTools,
          currentDate,
          index + 1
        ),
      { concurrency: maxConcurrency }
    );

    const successCount = findings.filter(
      (f) => f.status === "completed"
    ).length;
    const failureCount = findings.filter((f) => f.status === "failed").length;

    yield* Effect.logInfo(
      `Batch complete: ${successCount} successful, ${failureCount} failed`
    );

    return findings;
  }).pipe(
    Effect.withSpan("executeSubagentsParallel", {
      attributes: {
        taskCount: tasks.length,
        maxConcurrency,
      },
    })
  );
}

/**
 * Execute a single subagent with error recovery
 *
 * If the agent fails, return a failed finding instead of propagating the error.
 * This ensures that individual agent failures don't fail the entire batch.
 */
function executeSubagentWithRecovery(
  baml: BamlClientService,
  sessionManager: SessionManagerService,
  sessionId: SessionId,
  task: SubagentTask,
  availableTools: ReadonlyArray<string>,
  currentDate: string,
  agentIndex: number
): Effect.Effect<AgentFinding, never> {
  return Effect.gen(function* () {
    yield* Effect.logInfo(`Agent ${agentIndex}: ${task.name}`);

    // Notify subscribers and declare the task details
    yield* sessionManager
      .publishAgentProgress(sessionId, {
        type: "started",
        agentIndex,
        taskName: task.name,
      })
      .pipe(Effect.catchAll(() => Effect.void));
    yield* sessionManager
      .publishAgentProgress(sessionId, {
        type: "task_declared",
        agentIndex,
        taskName: task.name,
        expectedOutput: task.expected_output,
        keyQuestions: task.key_questions,
      })
      .pipe(Effect.catchAll(() => Effect.void));

    // Execute the research task with progress streaming
    let lastSources = 0;
    let lastFacts = 0;
    const finding = yield* baml.executeResearchTaskWithProgress(
      task,
      availableTools,
      currentDate,
      (partial) =>
        Effect.gen(function* () {
          const s = partial.sources_found ?? lastSources;
          const f = partial.key_facts?.length ?? lastFacts;
          if (s > lastSources || f > lastFacts) {
            lastSources = s;
            lastFacts = f;
            yield* sessionManager
              .publishAgentProgress(sessionId, {
                type: "agent_progress",
                agentIndex,
                sourcesFound: s,
                facts: f,
              })
              .pipe(Effect.catchAll(() => Effect.void));
          }
          const tc = partial.tool_calls?.length ?? 0;
          if (tc) {
            const last = partial.tool_calls?.[tc - 1];
            if (last?.tool_name) {
              yield* sessionManager
                .publishAgentProgress(sessionId, {
                  type: "tool_call",
                  agentIndex,
                  tool: last.tool_name,
                  summary: last.description ?? undefined,
                })
                .pipe(Effect.catchAll(() => Effect.void));
            }
          }
          return undefined;
        })
    );

    yield* Effect.logInfo(
      `Agent ${agentIndex} completed: ${finding.sources_found} sources, ${finding.key_facts.length} facts`
    );

    yield* sessionManager
      .publishAgentProgress(sessionId, {
        type: "completed",
        agentIndex,
        taskName: task.name,
        sourcesFound: finding.sources_found,
        facts: finding.key_facts.length,
      })
      .pipe(Effect.catchAll(() => Effect.void));

    return finding;
  }).pipe(
    // Catch all errors and return a failed finding
    Effect.catchAll((error) =>
      Effect.gen(function* () {
        yield* Effect.logError(`Agent ${agentIndex} failed: ${String(error)}`);

        yield* sessionManager
          .publishAgentProgress(sessionId, {
            type: "failed",
            agentIndex,
            taskName: task.name,
            error: String(error),
          })
          .pipe(Effect.catchAll(() => Effect.void));

        const failedFinding: AgentFinding = {
          agent_name: task.name,
          task_name: task.name,
          status: "failed",
          sources_found: 0,
          summary: `Agent execution failed: ${error instanceof BamlExecutionError ? error.cause : String(error)}`,
          tool_calls: [],
          key_facts: [],
          source_quality_notes: `Execution failed: ${String(error)}`,
          methodology_used: "failed_execution",
          time_taken_minutes: 0,
        };

        return failedFinding;
      })
    ),
    Effect.withSpan("executeSubagentWithRecovery", {
      attributes: {
        taskName: task.name,
        agentIndex,
      },
    })
  );
}

/**
 * Extract unique sources from all agent findings
 */
/** @internal - exported for testing purposes */
export function extractSourcesFromFindings(
  findings: ReadonlyArray<AgentFinding>
): ReadonlyArray<Source> {
  const sources: Source[] = [];
  const seenUrls = new Set<string>();

  for (const finding of findings) {
    for (const toolCall of finding.tool_calls) {
      // Extract URLs from web search and fetch calls
      if (
        toolCall.tool_name === "web_search" ||
        toolCall.tool_name === "web_fetch"
      ) {
        try {
          const input = JSON.parse(toolCall.tool_input);
          if (input.url && !seenUrls.has(input.url)) {
            seenUrls.add(input.url);
            sources.push({
              title: extractTitleFromToolCall(toolCall),
              url: input.url,
              quality_score: toolCall.source_quality_score ?? 7,
              source_type: inferSourceType(input.url),
              recency: "recent",
              authority_level: "medium",
              is_primary_source: isPrimarySource(input.url),
              potential_issues: [],
              found_by_agent: finding.agent_name,
            });
          }
        } catch {
          // Skip malformed tool calls
        }
      }
    }
  }

  return sources;
}

/**
 * Extract title from tool call metadata
 */
function extractTitleFromToolCall(toolCall: ToolCall): string {
  if (toolCall.description) {
    const titleMatch = toolCall.description.match(/title[:\s]+([^\n\r]+)/i);
    if (titleMatch?.[1]) return titleMatch[1].trim();
  }
  return toolCall.description || "Unknown Source";
}

/**
 * Infer source type from URL patterns
 */
function inferSourceType(url: string): string {
  if (url.includes("github.com")) return "code_repository";
  if (url.includes("arxiv.org")) return "academic";
  if (url.includes(".edu")) return "academic";
  if (url.includes(".gov")) return "government";
  if (url.includes("wikipedia.org")) return "encyclopedia";
  return "web_article";
}

/**
 * Determine if URL points to a primary source
 */
function isPrimarySource(url: string): boolean {
  return (
    url.includes(".gov") ||
    url.includes(".edu") ||
    url.includes("arxiv.org") ||
    url.includes("sec.gov")
  );
}

/**
 * Calculate average confidence across all findings
 */
/** @internal - exported for testing purposes */
export function calculateAverageConfidence(
  findings: ReadonlyArray<AgentFinding>
): number {
  const successfulFindings = findings.filter((f) => f.status === "completed");

  if (successfulFindings.length === 0) {
    return 0.5; // Low confidence if all agents failed
  }

  // Weight by number of sources found
  const totalWeight = successfulFindings.reduce(
    (sum, f) => sum + f.sources_found,
    0
  );

  if (totalWeight === 0) {
    return 0.6; // Moderate confidence if no sources found
  }

  // Weighted average based on sources found
  const weightedScore = successfulFindings.reduce((sum, f) => {
    const weight = f.sources_found / totalWeight;
    const agentConfidence = f.sources_found > 0 ? 0.8 : 0.5;
    return sum + weight * agentConfidence;
  }, 0);

  return Math.min(Math.max(weightedScore, 0), 1);
}

/**
 * Identify limitations from research process
 */
/** @internal - exported for testing purposes */
export function identifyLimitations(
  findings: ReadonlyArray<AgentFinding>
): ReadonlyArray<string> {
  const limitations: string[] = [];

  const failedCount = findings.filter((f) => f.status === "failed").length;
  if (failedCount > 0) {
    limitations.push(
      `${failedCount} of ${findings.length} research agents failed to complete`
    );
  }

  const totalSources = findings.reduce((sum, f) => sum + f.sources_found, 0);
  if (totalSources < 5) {
    limitations.push("Limited number of sources found during research");
  }

  const qualityConcerns = findings.filter(
    (f) => f.source_quality_notes && f.source_quality_notes.length > 0
  );
  if (qualityConcerns.length > 0) {
    limitations.push("Some agents reported source quality concerns");
  }

  if (limitations.length === 0) {
    limitations.push("Research completed without significant limitations");
  }

  return limitations;
}

/**
 * Extract error message from different error types
 */
/** @internal - exported for testing purposes */
export function getErrorMessage(
  error:
    | BamlExecutionError
    | OrchestrationError
    | SessionNotFoundError
    | unknown
): string {
  if (error instanceof BamlExecutionError) {
    return `BAML execution failed: ${String(error.cause)}`;
  }
  if (error instanceof OrchestrationError) {
    return `Orchestration error in ${error.phase}: ${error.reason}`;
  }
  if (error instanceof SessionNotFoundError) {
    return `Session not found: ${error.sessionId}`;
  }
  return String(error);
}
