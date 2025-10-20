import { Chunk, Effect } from "effect";
import type {
  AgentFinding,
  Source,
  SubagentTask,
  ToolCall,
} from "../../baml_client/types.js";
import {
  BamlExecutionError,
  OrchestrationError,
  SessionNotFoundError,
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
}

/**
 * Default orchestration options
 * @internal - exported for testing purposes
 */
export const DEFAULT_OPTIONS: OrchestrationOptions = {
  maxParallelSubagents: 10,
  qualityThreshold: 7.0,
};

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
              // Phase 1: Determine if research is needed
              yield* Effect.logInfo("Phase 1: Evaluating research need...");
              yield* sessionManager.updateSessionStatus(sessionId, "planning");

              const decision = yield* baml.determineResearchNeed(
                queryText,
                context,
                currentDate
              );

              if (!decision.needs_research) {
                yield* Effect.logInfo("Simple query - no full research needed");
                const simpleResult = yield* handleSimpleResponse(
                  sessionManager,
                  sessionId,
                  decision.reasoning
                );
                return simpleResult;
              }

              // Phase 2: Plan research strategy
              yield* Effect.logInfo("Phase 2: Planning research strategy...");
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
                  `Capping subagents from ${strategy.subagent_count} to ${opts.maxParallelSubagents}`
                );
              }

              yield* sessionManager.updateSessionStrategy(
                sessionId,
                cappedStrategy
              );

              yield* Effect.logInfo(
                `Strategy: ${cappedStrategy.query_type} with ${cappedStrategy.subagent_count} agents`
              );

              // Phase 3: Generate subagent tasks
              yield* Effect.logInfo("Phase 3: Generating subagent tasks...");
              const tasks = yield* baml.generateSubagentTasks(
                cappedStrategy,
                queryText,
                currentDate,
                availableTools
              );

              yield* Effect.logInfo(`Generated ${tasks.length} tasks`);

              // Phase 4: Execute subagents in parallel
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

              // Phase 5: Synthesize findings
              yield* Effect.logInfo(
                "Phase 5: Synthesizing research findings..."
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
                methodology_notes: `Multi-agent research using ${cappedStrategy.query_type} approach with ${findings.length} agents`,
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
  _sessionManager: SessionManagerService,
  _sessionId: SessionId,
  task: SubagentTask,
  availableTools: ReadonlyArray<string>,
  currentDate: string,
  agentIndex: number
): Effect.Effect<AgentFinding, never> {
  return Effect.gen(function* () {
    yield* Effect.logInfo(`Agent ${agentIndex}: ${task.name}`);

    // Execute the research task
    const finding = yield* baml.executeResearchTask(
      task,
      availableTools,
      currentDate
    );

    yield* Effect.logInfo(
      `Agent ${agentIndex} completed: ${finding.sources_found} sources, ${finding.key_facts.length} facts`
    );

    return finding;
  }).pipe(
    // Catch all errors and return a failed finding
    Effect.catchAll((error) =>
      Effect.gen(function* () {
        yield* Effect.logError(`Agent ${agentIndex} failed: ${String(error)}`);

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
