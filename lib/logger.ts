/**
 * lib/logger.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Structured logger for SocialHub.
 *
 * DEV  — concise one-liners: [FILE > method] ✓ message  (no noise)
 *        errors always print file + method + cause, never swallowed
 * PROD — only WARN / ERROR reach stdout; silence info/debug
 *
 * Usage:
 *   import { makeLogger } from "@/lib/logger"
 *   const log = makeLogger("api/ai/script")
 *   log.info("generateScript", "calling Groq", { tokens: 8192 })
 *   log.error("generateScript", "JSON parse failed", err)
 *   log.warn("generateScript", "response truncated — attempting repair")
 * ─────────────────────────────────────────────────────────────────────────────
 */

type Level = "debug" | "info" | "warn" | "error"

const IS_DEV  = process.env.NODE_ENV !== "production"
const PREFIX  = "[SocialHub]"

// Emoji markers so dev logs are scannable at a glance
const MARKS: Record<Level, string> = {
  debug: "·",
  info:  "✓",
  warn:  "⚠",
  error: "✖",
}

function fmt(file: string, method: string, level: Level, msg: string, meta?: unknown): string {
  const loc  = `${file} › ${method}`
  const mark = MARKS[level]
  if (meta !== undefined) {
    const metaStr = meta instanceof Error
      ? `${meta.message}${meta.stack ? `\n${meta.stack}` : ""}`
      : JSON.stringify(meta, null, 2)
    return `${PREFIX} ${mark} [${loc}] ${msg}\n${metaStr}`
  }
  return `${PREFIX} ${mark} [${loc}] ${msg}`
}

export interface Logger {
  debug: (method: string, msg: string, meta?: unknown) => void
  info:  (method: string, msg: string, meta?: unknown) => void
  warn:  (method: string, msg: string, meta?: unknown) => void
  error: (method: string, msg: string, meta?: unknown) => void
}

/**
 * @param file  Short filename / route path, e.g. "api/ai/script" or "lib/ai-providers"
 */
export function makeLogger(file: string): Logger {
  return {
    debug(method, msg, meta?) {
      if (!IS_DEV) return
      console.debug(fmt(file, method, "debug", msg, meta))
    },
    info(method, msg, meta?) {
      if (!IS_DEV) return
      console.log(fmt(file, method, "info", msg, meta))
    },
    warn(method, msg, meta?) {
      // warn always prints in both envs
      console.warn(fmt(file, method, "warn", msg, meta))
    },
    error(method, msg, meta?) {
      // error always prints in both envs
      console.error(fmt(file, method, "error", msg, meta))
    },
  }
}
