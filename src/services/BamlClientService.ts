import { Effect, ParseResult, Schema, Stream } from "effect";
import { b } from "../../baml_client/index.js";
import type { partial_types } from "../../baml_client/partial_types.js";
import type {
  AgentFinding,
  ResearchAction,
  ResearchDecision,
  ResearchQualityMetrics,
  ResearchStrategy,
  SubagentTask,
} from "../../baml_client/types.js";
import { BamlExecutionError, BamlParseError } from "../domain/errors.js";
import { llmRetry } from "../infrastructure/retry-policies.js";

/**
 * BamlClientService - Effect wrapper for BAML LLM function calls
 *
 * Provides safe, typed integration with BAML (Boundary ML) framework for
 * calling LLM functions with automatic error handling, retry logic, and
 * schema validation.
 *
 * **Key Features:**
 * - Generic `callFunction` for any BAML function
 * - Automatic retry for rate limits and transient failures
 * - Timeout protection (60s default for LLM calls)
 * - Parse errors treated as defects (Effect.die)
 * - Specialized type-safe methods for common operations
 *
 * **Error Handling Philosophy:**
 * - **Execution failures** (rate limits, timeouts, network errors) →
 *   `BamlExecutionError` - These are RECOVERABLE and retryable
 * - **Parse failures** (BAML output doesn't match schema) →
 *   `BamlParseError` via `Effect.die` - These are DEFECTS (bugs)
 *
 * @example
 * ```ts
 * Effect.gen(function* () {
 *   const bamlClient = yield* BamlClientService;
 *
 *   // Generic function call with optional validation
 *   const strategy = yield* bamlClient.callFunction(
 *     () => b.PlanResearchStrategy(query, context, date, tools),
 *     Schema.Unknown // Optional schema validation
 *   );
 *
 *   // Specialized type-safe method
 *   const decision = yield* bamlClient.determineResearchNeed(
 *     query,
 *     context,
 *     date
 *   );
 * });
 * ```
 */
export class BamlClientService extends Effect.Service<BamlClientService>()(
  "app/BamlClientService",
  {
    effect: Effect.gen(function* () {
      yield* Effect.logInfo("BamlClientService initialized");

      return {
        /**
         * Stream synthesis tokens as they are generated.
         */
        synthesizeFindingsStream: (
          findings: ReadonlyArray<AgentFinding>,
          strategy: ResearchStrategy,
          originalQuery: string,
          currentDate: string
        ): Effect.Effect<
          Stream.Stream<string, BamlExecutionError>,
          BamlExecutionError
        > =>
          Effect.gen(function* () {
            const iterable = yield* Effect.try({
              try: () =>
                b.stream.SynthesizeFindings(
                  [...findings],
                  strategy,
                  originalQuery,
                  currentDate
                ),
              catch: (error) =>
                new BamlExecutionError({
                  functionName: "SynthesizeFindings",
                  input: { findingsCount: findings.length, originalQuery },
                  cause: error,
                }),
            });

            const stream = Stream.fromAsyncIterable<string, BamlExecutionError>(
              iterable,
              (e) =>
                new BamlExecutionError({
                  functionName: "SynthesizeFindings",
                  input: { findingsCount: findings.length },
                  cause: e instanceof Error ? e.message : String(e),
                })
            ).pipe(
              // Convert cumulative snapshots into deltas
              Stream.mapAccum("", (prev, cur) => {
                let delta: string;
                if (cur.startsWith(prev)) {
                  delta = cur.slice(prev.length);
                } else {
                  let i = 0;
                  const max = Math.min(prev.length, cur.length);
                  while (i < max && prev.charCodeAt(i) === cur.charCodeAt(i))
                    i++;
                  delta = cur.slice(i);
                }
                return [delta, cur] as const;
              }),
              Stream.filter((s) => s.length > 0)
            );

            return stream;
          }),

        /**
         * Consume the synthesis stream and write token deltas to stdout.
         * Returns the final full report string.
         *
         * Note: Uses Effect.promise + Effect.sync to manage side effects while maintaining
         * streaming behavior. The stdout writes are wrapped in Effect.sync for testability.
         */
        streamSynthesisToStdout: (
          findings: ReadonlyArray<AgentFinding>,
          strategy: ResearchStrategy,
          originalQuery: string,
          currentDate: string
        ): Effect.Effect<string, BamlExecutionError> =>
          Effect.promise(async () => {
            const stream = b.stream.SynthesizeFindings(
              [...findings],
              strategy,
              originalQuery,
              currentDate
            );
            let prev = "";
            for await (const cur of stream) {
              if (typeof cur !== "string") continue;

              let delta: string;
              if (cur.startsWith(prev)) {
                delta = cur.slice(prev.length);
              } else {
                let i = 0;
                const max = Math.min(prev.length, cur.length);
                while (i < max && prev.charCodeAt(i) === cur.charCodeAt(i)) i++;
                delta = cur.slice(i);
              }

              // Managed side effect: stdout write wrapped in Effect.sync
              if (delta.length > 0) {
                await Effect.runPromise(
                  Effect.sync(() => process.stdout.write(delta))
                );
              }
              prev = cur;
            }

            const final = await stream.getFinalResponse();
            await Effect.runPromise(
              Effect.sync(() => process.stdout.write("\n"))
            );
            return final;
          }).pipe(
            Effect.mapError(
              (error) =>
                new BamlExecutionError({
                  functionName: "SynthesizeFindings",
                  input: { originalQuery },
                  cause: error,
                })
            )
          ),

        /**
         * Stream a direct response for simple queries from the main agent.
         * Emits only the new text appended to simple_response for low-latency printing.
         */
        processUserQueryStream: (
          query: string,
          context: string,
          currentDate: string,
          options?: {
            userLocation?: string | null;
            availableTools?: ReadonlyArray<string>;
            previousClarifications?: string | null;
            userResponses?: string | null;
          }
        ): Effect.Effect<
          Stream.Stream<string, BamlExecutionError>,
          BamlExecutionError
        > =>
          Effect.gen(function* () {
            const {
              userLocation = "Vienna, Austria",
              availableTools = [
                "web_search",
                "web_fetch",
                "launch_extended_search_task",
              ],
              previousClarifications = null,
              userResponses = null,
            } = options ?? {};

            const iterable = yield* Effect.try({
              try: () =>
                b.stream.ProcessUserQuery(
                  query,
                  context,
                  currentDate,
                  userLocation,
                  availableTools as string[],
                  previousClarifications,
                  userResponses
                ),
              catch: (error) =>
                new BamlExecutionError({
                  functionName: "ProcessUserQuery",
                  input: { query, contextLength: context.length },
                  cause: error,
                }),
            });

            const stream = Stream.fromAsyncIterable<
              partial_types.ResearchAction,
              BamlExecutionError
            >(
              iterable,
              (e) =>
                new BamlExecutionError({
                  functionName: "ProcessUserQuery",
                  input: { query },
                  cause: e instanceof Error ? e.message : String(e),
                })
            ).pipe(
              Stream.map((p) => p.simple_response ?? ""),
              Stream.mapAccum("", (prev, current) => {
                const delta = current.startsWith(prev)
                  ? current.slice(prev.length)
                  : current;
                return [delta, current] as const;
              }),
              Stream.filter((s) => s.length > 0)
            );

            return stream;
          }),

        /**
         * Generate a direct, streaming chat response for simple queries.
         */
        generateSimpleResponse: (
          query: string,
          context: string,
          currentDate: string,
          userLocation: string | null = "Vienna, Austria"
        ): Effect.Effect<string, BamlExecutionError> =>
          Effect.tryPromise({
            try: () =>
              b.GenerateSimpleResponse(
                query,
                context,
                currentDate,
                userLocation
              ),
            catch: (error) =>
              new BamlExecutionError({
                functionName: "GenerateSimpleResponse",
                input: { query, contextLength: context.length },
                cause: error,
              }),
          }),

        generateSimpleResponseStream: (
          query: string,
          context: string,
          currentDate: string,
          userLocation: string | null = "Vienna, Austria"
        ): Effect.Effect<
          Stream.Stream<string, BamlExecutionError>,
          BamlExecutionError
        > =>
          Effect.gen(function* () {
            const iterable = yield* Effect.try({
              try: () =>
                b.stream.GenerateSimpleResponse(
                  query,
                  context,
                  currentDate,
                  userLocation
                ),
              catch: (error) =>
                new BamlExecutionError({
                  functionName: "GenerateSimpleResponse",
                  input: { query, contextLength: context.length },
                  cause: error,
                }),
            });

            return Stream.fromAsyncIterable<string, BamlExecutionError>(
              iterable,
              (e) =>
                new BamlExecutionError({
                  functionName: "GenerateSimpleResponse",
                  input: { query },
                  cause: e instanceof Error ? e.message : String(e),
                })
            ).pipe(
              Stream.mapAccum("", (prev, cur) => {
                let delta: string;
                if (cur.startsWith(prev)) {
                  delta = cur.slice(prev.length);
                } else {
                  let i = 0;
                  const max = Math.min(prev.length, cur.length);
                  while (i < max && prev.charCodeAt(i) === cur.charCodeAt(i))
                    i++;
                  delta = cur.slice(i);
                }
                return [delta, cur] as const;
              }),
              Stream.filter((s) => s.length > 0)
            );
          }),

        /**
         * Stream planning updates and return final strategy.
         */
        planResearchStrategyWithProgress: (
          query: string,
          context: string,
          currentDate: string,
          availableTools: ReadonlyArray<string>,
          onPartial: (p: partial_types.ResearchStrategy) => Effect.Effect<void>
        ): Effect.Effect<ResearchStrategy, BamlExecutionError> =>
          Effect.tryPromise({
            try: async () => {
              const stream = b.stream.PlanResearchStrategy(
                query,
                context,
                currentDate,
                availableTools as string[]
              );
              for await (const partial of stream) {
                if (partial && typeof partial === "object") {
                  await Effect.runPromise(onPartial(partial));
                }
              }
              return await stream.getFinalResponse();
            },
            catch: (error) =>
              new BamlExecutionError({
                functionName: "PlanResearchStrategy",
                input: { query, contextLength: context.length },
                cause: error,
              }),
          }),

        /**
         * Stream task generation updates and return final tasks.
         */
        generateSubagentTasksWithProgress: (
          strategy: ResearchStrategy,
          query: string,
          currentDate: string,
          availableTools: ReadonlyArray<string>,
          onPartial: (
            p: ReadonlyArray<partial_types.SubagentTask>
          ) => Effect.Effect<void>
        ): Effect.Effect<ReadonlyArray<SubagentTask>, BamlExecutionError> =>
          Effect.tryPromise({
            try: async () => {
              const stream = b.stream.GenerateSubagentTasks(
                strategy,
                query,
                currentDate,
                availableTools as string[]
              );
              for await (const partial of stream) {
                if (Array.isArray(partial)) {
                  await Effect.runPromise(onPartial(partial));
                }
              }
              return await stream.getFinalResponse();
            },
            catch: (error) =>
              new BamlExecutionError({
                functionName: "GenerateSubagentTasks",
                input: { query },
                cause: error,
              }),
          }),

        /**
         * Stream agent execution updates and return final finding.
         */
        executeResearchTaskWithProgress: (
          task: SubagentTask,
          availableTools: ReadonlyArray<string>,
          currentDate: string,
          onPartial: (p: partial_types.AgentFinding) => Effect.Effect<void>
        ): Effect.Effect<AgentFinding, BamlExecutionError> =>
          Effect.tryPromise({
            try: async () => {
              const stream = b.stream.ExecuteResearchTask(
                task,
                availableTools as string[],
                currentDate
              );
              for await (const partial of stream) {
                if (partial && typeof partial === "object") {
                  await Effect.runPromise(onPartial(partial));
                }
              }
              return await stream.getFinalResponse();
            },
            catch: (error) =>
              new BamlExecutionError({
                functionName: "ExecuteResearchTask",
                input: { task: task.name },
                cause: error,
              }),
          }),

        /**
         * Stream a simple response directly to stdout with delta handling.
         * Returns the final full message.
         *
         * Note: Uses Effect.promise + Effect.sync to manage side effects while maintaining
         * streaming behavior. The stdout writes are wrapped in Effect.sync for testability.
         */
        streamSimpleResponseToStdout: (
          query: string,
          context: string,
          currentDate: string,
          userLocation: string | null = "Vienna, Austria"
        ): Effect.Effect<string, BamlExecutionError> =>
          Effect.promise(async () => {
            const stream = b.stream.GenerateSimpleResponse(
              query,
              context,
              currentDate,
              userLocation
            );
            let prev = "";
            for await (const cur of stream) {
              if (typeof cur !== "string") continue;

              let delta: string;
              if (cur.startsWith(prev)) {
                delta = cur.slice(prev.length);
              } else {
                let i = 0;
                const max = Math.min(prev.length, cur.length);
                while (i < max && prev.charCodeAt(i) === cur.charCodeAt(i)) i++;
                delta = cur.slice(i);
              }

              // Managed side effect: stdout write wrapped in Effect.sync
              if (delta.length > 0) {
                await Effect.runPromise(
                  Effect.sync(() => process.stdout.write(delta))
                );
              }
              prev = cur;
            }

            const final = await stream.getFinalResponse();
            await Effect.runPromise(
              Effect.sync(() => process.stdout.write("\n"))
            );
            return final;
          }).pipe(
            Effect.mapError(
              (error) =>
                new BamlExecutionError({
                  functionName: "GenerateSimpleResponse",
                  input: { query },
                  cause: error,
                })
            )
          ),
        /**
         * High-level router for normal chat vs. research.
         *
         * Uses the BAML `ProcessUserQuery` function which can decide to:
         * - reply directly (action = "simple_response")
         * - ask for clarifications (action = "ask_clarifications")
         * - launch research (action = "launch_research")
         */
        processUserQuery: (
          query: string,
          context: string,
          currentDate: string,
          options?: {
            userLocation?: string | null;
            availableTools?: ReadonlyArray<string>;
            previousClarifications?: string | null;
            userResponses?: string | null;
          }
        ): Effect.Effect<ResearchAction, BamlExecutionError> =>
          Effect.gen(function* () {
            const {
              userLocation = "Vienna, Austria",
              availableTools = [
                "web_search",
                "web_fetch",
                "launch_extended_search_task",
              ],
              previousClarifications = null,
              userResponses = null,
            } = options ?? {};

            yield* Effect.logInfo(`Processing user query via main agent`, {
              query: query.slice(0, 120),
            });

            const action = yield* Effect.gen(function* () {
              return yield* Effect.tryPromise({
                try: () =>
                  b.ProcessUserQuery(
                    query,
                    context,
                    currentDate,
                    userLocation,
                    availableTools as string[],
                    previousClarifications,
                    userResponses
                  ),
                catch: (error) =>
                  new BamlExecutionError({
                    functionName: "ProcessUserQuery",
                    input: {
                      query,
                      contextLength: context.length,
                      currentDate,
                    },
                    cause: error,
                  }),
              });
            }).pipe(
              Effect.timeout("45 seconds"),
              Effect.catchTag("TimeoutException", () =>
                Effect.fail(
                  new BamlExecutionError({
                    functionName: "ProcessUserQuery",
                    input: { query },
                    cause: "Main agent response timed out after 45 seconds",
                  })
                )
              ),
              Effect.retry(llmRetry)
            );

            yield* Effect.logDebug(
              `Main agent decided action: ${action.action}`
            );
            return action;
          }).pipe(
            Effect.withSpan("BamlClientService.processUserQuery", {
              attributes: { query: query.slice(0, 100) },
            })
          ),
        /**
         * Generic BAML function caller with retry logic and validation
         *
         * This is the core primitive for calling any BAML function. It:
         * 1. Executes the promise-based BAML function
         * 2. Optionally validates output against a schema
         * 3. Retries on transient failures (rate limits, timeouts)
         * 4. Dies on parse errors (defects, not failures)
         *
         * @param bamlFn - Promise-returning BAML function
         * @param outputSchema - Optional schema for validation
         * @returns Validated output or dies on parse error
         *
         * @example
         * ```ts
         * const result = yield* bamlClient.callFunction(
         *   () => b.SomeFunction(input1, input2),
         *   SomeOutputSchema
         * );
         * ```
         */
        callFunction: <A>(
          bamlFn: () => Promise<A>,
          outputSchema?: Schema.Schema<A, unknown, never>
        ): Effect.Effect<A, BamlExecutionError> =>
          Effect.gen(function* () {
            // Execute the BAML function
            const rawOutput = yield* Effect.tryPromise({
              try: bamlFn,
              catch: (error) => {
                // Extract error details
                const errorMessage =
                  error instanceof Error ? error.message : String(error);

                return new BamlExecutionError({
                  functionName: bamlFn.name || "unknown",
                  input: "function call",
                  cause: errorMessage,
                });
              },
            });

            // If no schema provided, return raw output
            if (!outputSchema) {
              yield* Effect.logDebug(
                `BAML function executed successfully (no validation)`
              );
              return rawOutput;
            }

            // Validate against schema
            const parseResult = yield* Schema.decodeUnknown(outputSchema)(
              rawOutput
            ).pipe(
              Effect.catchAll((parseError: ParseResult.ParseError) =>
                // Parse errors are DEFECTS - the contract is broken
                Effect.logError("BAML output failed schema validation").pipe(
                  Effect.zipRight(
                    Effect.logError(
                      `Parse error: ${ParseResult.TreeFormatter.formatErrorSync(parseError)}`
                    )
                  ),
                  Effect.zipRight(
                    // Die with BamlParseError - this is a bug, not a failure
                    Effect.die(
                      new BamlParseError({
                        functionName: bamlFn.name || "unknown",
                        rawOutput,
                        parseError,
                      })
                    )
                  )
                )
              )
            );

            yield* Effect.logDebug(
              `BAML function executed and validated successfully`
            );

            return parseResult;
          }).pipe(
            // Add 60-second timeout for LLM calls
            Effect.timeout("60 seconds"),
            // Convert timeout to execution error
            Effect.catchTag("TimeoutException", () =>
              Effect.fail(
                new BamlExecutionError({
                  functionName: bamlFn.name || "unknown",
                  input: "function call",
                  cause: "LLM call timed out after 60 seconds",
                })
              )
            ),
            // Retry on execution errors using centralized LLM retry policy
            Effect.retry(llmRetry),
            Effect.withSpan("BamlClientService.callFunction", {
              attributes: {
                functionName: bamlFn.name || "unknown",
              },
            })
          ),

        /**
         * Determine if a query needs full research system
         *
         * Calls `DetermineResearchNeed` BAML function to analyze if the
         * query requires comprehensive research or can be answered simply.
         *
         * @param query - User query to analyze
         * @param context - Additional context
         * @param currentDate - ISO date string for temporal awareness
         * @returns Research decision with complexity assessment
         */
        determineResearchNeed: (
          query: string,
          context: string,
          currentDate: string
        ): Effect.Effect<ResearchDecision, BamlExecutionError> =>
          Effect.gen(function* () {
            yield* Effect.logInfo(`Determining research need for: "${query}"`);

            const decision = yield* Effect.gen(function* () {
              return yield* Effect.tryPromise({
                try: () =>
                  b.DetermineResearchNeed(
                    query,
                    context,
                    currentDate,
                    "Vienna, Austria", // Default location
                    ["web_search", "web_fetch", "launch_extended_search_task"]
                  ),
                catch: (error) =>
                  new BamlExecutionError({
                    functionName: "DetermineResearchNeed",
                    input: { query, context, currentDate },
                    cause: error,
                  }),
              });
            }).pipe(
              Effect.timeout("30 seconds"),
              Effect.catchTag("TimeoutException", () =>
                Effect.fail(
                  new BamlExecutionError({
                    functionName: "DetermineResearchNeed",
                    input: { query, context },
                    cause: "Request timed out after 30 seconds",
                  })
                )
              ),
              Effect.retry(llmRetry)
            );

            yield* Effect.logDebug(
              `Research need determined: ${decision.needs_research ? "YES" : "NO"} (${decision.estimated_complexity})`
            );

            return decision;
          }).pipe(
            Effect.withSpan("BamlClientService.determineResearchNeed", {
              attributes: { query: query.slice(0, 100) },
            })
          ),

        /**
         * Plan research strategy based on query complexity
         *
         * Calls `PlanResearchStrategy` to determine optimal research approach,
         * subagent count, and methodology.
         *
         * @param query - Research query
         * @param context - Additional context
         * @param currentDate - ISO date string
         * @param availableTools - List of tool names available
         * @returns Research strategy with resource allocation
         */
        planResearchStrategy: (
          query: string,
          context: string,
          currentDate: string,
          availableTools: ReadonlyArray<string>
        ): Effect.Effect<ResearchStrategy, BamlExecutionError> =>
          Effect.gen(function* () {
            yield* Effect.logInfo("Planning research strategy...");

            const strategy = yield* Effect.gen(function* () {
              return yield* Effect.tryPromise({
                try: () =>
                  b.PlanResearchStrategy(
                    query,
                    context,
                    currentDate,
                    availableTools as string[]
                  ),
                catch: (error) =>
                  new BamlExecutionError({
                    functionName: "PlanResearchStrategy",
                    input: { query, context, availableTools },
                    cause: error,
                  }),
              });
            }).pipe(
              Effect.timeout("45 seconds"),
              Effect.catchTag("TimeoutException", () =>
                Effect.fail(
                  new BamlExecutionError({
                    functionName: "PlanResearchStrategy",
                    input: { query },
                    cause: "Strategy planning timed out after 45 seconds",
                  })
                )
              ),
              Effect.retry(llmRetry)
            );

            yield* Effect.logInfo(
              `Strategy planned: ${strategy.query_type} with ${strategy.subagent_count} agents`
            );

            return strategy;
          }).pipe(
            Effect.withSpan("BamlClientService.planResearchStrategy", {
              attributes: {
                query: query.slice(0, 100),
                toolCount: availableTools.length,
              },
            })
          ),

        /**
         * Generate specific tasks for research subagents
         *
         * Calls `GenerateSubagentTasks` to create detailed, actionable
         * tasks for parallel execution by research agents.
         *
         * @param strategy - Research strategy from planning phase
         * @param query - Original query
         * @param currentDate - ISO date string
         * @param availableTools - Tool names available
         * @returns Array of subagent tasks with prompts and constraints
         */
        generateSubagentTasks: (
          strategy: ResearchStrategy,
          query: string,
          currentDate: string,
          availableTools: ReadonlyArray<string>
        ): Effect.Effect<ReadonlyArray<SubagentTask>, BamlExecutionError> =>
          Effect.gen(function* () {
            yield* Effect.logInfo(
              `Generating ${strategy.subagent_count} subagent tasks...`
            );

            const tasks = yield* Effect.gen(function* () {
              return yield* Effect.tryPromise({
                try: () =>
                  b.GenerateSubagentTasks(
                    strategy,
                    query,
                    currentDate,
                    availableTools as string[]
                  ),
                catch: (error) =>
                  new BamlExecutionError({
                    functionName: "GenerateSubagentTasks",
                    input: { strategy, query, availableTools },
                    cause: error,
                  }),
              });
            }).pipe(
              Effect.timeout("60 seconds"),
              Effect.catchTag("TimeoutException", () =>
                Effect.fail(
                  new BamlExecutionError({
                    functionName: "GenerateSubagentTasks",
                    input: { strategy },
                    cause: "Task generation timed out after 60 seconds",
                  })
                )
              ),
              Effect.retry(llmRetry)
            );

            yield* Effect.logInfo(
              `Generated ${tasks.length} tasks successfully`
            );

            return tasks;
          }).pipe(
            Effect.withSpan("BamlClientService.generateSubagentTasks", {
              attributes: {
                strategyType: strategy.query_type,
                subagentCount: strategy.subagent_count,
              },
            })
          ),

        /**
         * Execute a single research task with tools
         *
         * Calls `ExecuteResearchTask` to run a subagent with access to
         * tools and produce research findings.
         *
         * @param task - Subagent task definition
         * @param availableTools - Tool names the agent can use
         * @param currentDate - ISO date string
         * @returns Agent findings with sources and facts
         */
        executeResearchTask: (
          task: SubagentTask,
          availableTools: ReadonlyArray<string>,
          currentDate: string
        ): Effect.Effect<AgentFinding, BamlExecutionError> =>
          Effect.gen(function* () {
            yield* Effect.logInfo(`Executing research task: ${task.name}`);

            const finding = yield* Effect.gen(function* () {
              return yield* Effect.tryPromise({
                try: () =>
                  b.ExecuteResearchTask(
                    task,
                    availableTools as string[],
                    currentDate
                  ),
                catch: (error) =>
                  new BamlExecutionError({
                    functionName: "ExecuteResearchTask",
                    input: { task: task.name, availableTools },
                    cause: error,
                  }),
              });
            }).pipe(
              Effect.timeout("5 minutes"),
              Effect.catchTag("TimeoutException", () =>
                Effect.fail(
                  new BamlExecutionError({
                    functionName: "ExecuteResearchTask",
                    input: { task: task.name },
                    cause: "Research task timed out after 5 minutes",
                  })
                )
              ),
              Effect.retry(llmRetry)
            );

            yield* Effect.logInfo(
              `Task completed: ${task.name} - ${finding.sources_found} sources, ${finding.key_facts.length} facts`
            );

            return finding;
          }).pipe(
            Effect.withSpan("BamlClientService.executeResearchTask", {
              attributes: {
                taskName: task.name,
                priority: task.priority,
              },
            })
          ),

        /**
         * Synthesize findings from all agents into final report
         *
         * Calls `SynthesizeFindings` to integrate all subagent results
         * into a comprehensive, well-structured final report.
         *
         * @param findings - All agent findings to synthesize
         * @param strategy - Original research strategy
         * @param originalQuery - User's original query
         * @param currentDate - ISO date string
         * @returns Markdown-formatted final report
         */
        synthesizeFindings: (
          findings: ReadonlyArray<AgentFinding>,
          strategy: ResearchStrategy,
          originalQuery: string,
          currentDate: string
        ): Effect.Effect<string, BamlExecutionError> =>
          Effect.gen(function* () {
            yield* Effect.logInfo(
              `Synthesizing ${findings.length} agent findings...`
            );

            const report = yield* Effect.gen(function* () {
              return yield* Effect.tryPromise({
                try: () =>
                  b.SynthesizeFindings(
                    [...findings], // Convert readonly array to mutable
                    strategy,
                    originalQuery,
                    currentDate
                  ),
                catch: (error) =>
                  new BamlExecutionError({
                    functionName: "SynthesizeFindings",
                    input: { findingsCount: findings.length, originalQuery },
                    cause: error,
                  }),
              });
            }).pipe(
              Effect.timeout("90 seconds"),
              Effect.catchTag("TimeoutException", () =>
                Effect.fail(
                  new BamlExecutionError({
                    functionName: "SynthesizeFindings",
                    input: { findingsCount: findings.length },
                    cause: "Synthesis timed out after 90 seconds",
                  })
                )
              ),
              Effect.retry(llmRetry)
            );

            const wordCount = report.split(/\s+/).length;
            yield* Effect.logInfo(
              `Synthesis complete: ${wordCount} words generated`
            );

            return report;
          }).pipe(
            Effect.withSpan("BamlClientService.synthesizeFindings", {
              attributes: {
                findingsCount: findings.length,
                originalQuery: originalQuery.slice(0, 100),
              },
            })
          ),

        /**
         * Evaluate research quality metrics
         *
         * Calls `EvaluateResearchCompleteness` to assess the quality
         * of the research process and results.
         *
         * @param query - Original research query
         * @param findings - All agent findings
         * @param strategy - Research strategy used
         * @returns Quality metrics with scores
         */
        evaluateResearchQuality: (
          query: string,
          findings: ReadonlyArray<AgentFinding>,
          strategy: ResearchStrategy
        ): Effect.Effect<ResearchQualityMetrics, BamlExecutionError> =>
          Effect.gen(function* () {
            yield* Effect.logInfo("Evaluating research quality...");

            const metrics = yield* Effect.gen(function* () {
              return yield* Effect.tryPromise({
                try: () =>
                  b.EvaluateResearchCompleteness(
                    query,
                    [...findings], // Convert readonly array to mutable
                    strategy
                  ),
                catch: (error) =>
                  new BamlExecutionError({
                    functionName: "EvaluateResearchCompleteness",
                    input: { query, findingsCount: findings.length },
                    cause: error,
                  }),
              });
            }).pipe(
              Effect.timeout("30 seconds"),
              Effect.catchTag("TimeoutException", () =>
                Effect.fail(
                  new BamlExecutionError({
                    functionName: "EvaluateResearchCompleteness",
                    input: { query },
                    cause: "Quality evaluation timed out after 30 seconds",
                  })
                )
              ),
              Effect.retry(llmRetry)
            );

            yield* Effect.logInfo(
              `Quality evaluation complete: overall score ${metrics.overall_quality_score}/10`
            );

            return metrics;
          }).pipe(
            Effect.withSpan("BamlClientService.evaluateResearchQuality", {
              attributes: {
                query: query.slice(0, 100),
                findingsCount: findings.length,
              },
            })
          ),
      };
    }),
  }
) {}
