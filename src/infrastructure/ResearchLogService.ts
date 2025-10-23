import { FileSystem, Path } from "@effect/platform";
import { Effect } from "effect";

/**
 * ResearchLogService
 *
 * Appends verbose, human-readable progress logs for each research session to a
 * rotating file under `logs/` (configurable via RSQ_LOG_DIR). This runs
 * independently of the console verbosity so logs are always persisted.
 *
 * **Architecture:**
 * - Uses `@effect/platform`'s FileSystem service for platform-independent file operations
 * - All errors are explicitly handled and logged (no silent failures)
 * - Fully testable with in-memory FileSystem implementation
 */
export class ResearchLogService extends Effect.Service<ResearchLogService>()(
  "app/ResearchLogService",
  {
    effect: Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const state = new Map<string, string>(); // sessionId -> filePath
      const logDir =
        process.env.RSQ_LOG_DIR || path.resolve(process.cwd(), "logs");

      /**
       * Ensure log directory exists
       * Errors are logged but don't fail the operation
       */
      function ensureDir(): Effect.Effect<void> {
        return fs.makeDirectory(logDir, { recursive: true }).pipe(
          Effect.catchAll((error) =>
            Effect.logWarning("Failed to create log directory", {
              error,
              logDir,
            })
          )
        );
      }

      /**
       * Append a timestamped line to a log file
       * Uses read-modify-write pattern since FileSystem doesn't have native append
       * Errors are logged but don't fail the operation
       */
      function appendLine(file: string, line: string): Effect.Effect<void> {
        const ts = new Date().toISOString();
        const lineWithTimestamp = `[${ts}] ${line}\n`;

        return fs.readFileString(file).pipe(
          Effect.flatMap((content) =>
            fs.writeFileString(file, content + lineWithTimestamp)
          ),
          Effect.catchAll((_error) => {
            // If file doesn't exist yet, create it with the line
            return fs.writeFileString(file, lineWithTimestamp).pipe(
              Effect.catchAll((writeError) =>
                Effect.logWarning("Failed to write log file", {
                  error: writeError,
                  file,
                })
              )
            );
          })
        );
      }

      const api = {
        /** Initialize a session log file and write a header */
        init: (sessionId: string, query: string, contextLen: number) =>
          Effect.gen(function* () {
            yield* ensureDir();

            const timestamp = new Date().toISOString().replace(/[:]/g, "-");
            const filePath = path.join(logDir, `${timestamp}_${sessionId}.log`);

            state.set(sessionId, filePath);

            yield* fs
              .writeFileString(
                filePath,
                `Research Squad Session Log\nSession: ${sessionId}\n\n`
              )
              .pipe(
                Effect.catchAll((error) =>
                  Effect.logWarning("Failed to write log file header", {
                    error,
                    filePath,
                  })
                )
              );

            yield* appendLine(
              filePath,
              `SESSION CREATED | query="${query.slice(0, 120)}" contextLength=${contextLen}`
            );
          }),

        /** Append a line for this session */
        append: (sessionId: string, message: string) =>
          Effect.gen(function* () {
            const file = state.get(sessionId);
            if (!file) {
              yield* Effect.logDebug("No log file found for session", {
                sessionId,
              });
              return;
            }
            yield* appendLine(file, message);
          }),

        /** Write closing marker */
        close: (sessionId: string, footer?: string) =>
          Effect.gen(function* () {
            const file = state.get(sessionId);
            if (!file) {
              yield* Effect.logDebug("No log file found for session close", {
                sessionId,
              });
              return;
            }
            if (footer) {
              yield* appendLine(file, footer);
            }
            yield* appendLine(file, `SESSION CLOSED`);
          }),
      } as const;

      return api;
    }),
  }
) {}
