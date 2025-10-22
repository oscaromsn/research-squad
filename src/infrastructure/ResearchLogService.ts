import { Effect } from "effect";
import fs from "node:fs/promises";
import path from "node:path";

/**
 * ResearchLogService
 *
 * Appends verbose, human-readable progress logs for each research session to a
 * rotating file under `logs/` (configurable via RSQ_LOG_DIR). This runs
 * independently of the console verbosity so logs are always persisted.
 */
export class ResearchLogService extends Effect.Service<ResearchLogService>()(
  "app/ResearchLogService",
  {
    effect: Effect.gen(function* () {
      const state = new Map<string, string>(); // sessionId -> filePath
      const logDir = process.env.RSQ_LOG_DIR || path.resolve(process.cwd(), "logs");

      async function ensureDir() {
        await fs.mkdir(logDir, { recursive: true }).catch(() => {});
      }

      async function appendLine(file: string, line: string) {
        const ts = new Date().toISOString();
        await fs.appendFile(file, `[${ts}] ${line}\n`).catch(() => {});
      }

      const api = {
        /** Initialize a session log file and write a header */
        init: (sessionId: string, query: string, contextLen: number) =>
          Effect.promise(async () => {
            await ensureDir();
            const file = path.join(
              logDir,
              `${new Date().toISOString().replace(/[:]/g, "-")}_${sessionId}.log`
            );
            state.set(sessionId, file);
            await fs.writeFile(
              file,
              `Research Squad Session Log\nSession: ${sessionId}\n\n`
            ).catch(() => {});
            await appendLine(
              file,
              `SESSION CREATED | query="${query.slice(0, 120)}" contextLength=${contextLen}`
            );
          }).pipe(Effect.ignore),

        /** Append a line for this session */
        append: (sessionId: string, message: string) =>
          Effect.promise(async () => {
            const file = state.get(sessionId);
            if (!file) return;
            await appendLine(file, message);
          }).pipe(Effect.ignore),

        /** Write closing marker */
        close: (sessionId: string, footer?: string) =>
          Effect.promise(async () => {
            const file = state.get(sessionId);
            if (!file) return;
            if (footer) await appendLine(file, footer);
            await appendLine(file, `SESSION CLOSED`);
          }).pipe(Effect.ignore),
      } as const;

      return api;
    }),
  }
) {}
