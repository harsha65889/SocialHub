/**
 * lib/ai.ts — OpenAI helper (same retry + JSON-repair approach as the original lib/ai-providers.ts).
 */
import { makeLogger } from "@/lib/logger"

const log = makeLogger("lib/ai")

export function aiConfigured() {
  return Boolean(process.env.OPENAI_API_KEY)
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 3): Promise<T> {
  let lastErr: unknown
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn()
    } catch (err) {
      lastErr = err
      const msg = String((err as Error)?.message ?? "")
      const is429 = msg.includes("429") || msg.toLowerCase().includes("rate_limit")
      if (!is429 || attempt === maxRetries) break
      const waitMatch = msg.match(/try again in ([\d.]+)s/i)
      const waitMs = waitMatch ? Math.ceil(parseFloat(waitMatch[1]) * 1000) + 500 : 8000
      log.warn("withRetry", `rate-limited (attempt ${attempt}/${maxRetries}), waiting ${waitMs}ms`)
      await new Promise((r) => setTimeout(r, waitMs))
    }
  }
  throw lastErr
}

export async function callAI(prompt: string, opts: { maxTokens?: number; temperature?: number; json?: boolean } = {}) {
  const key = process.env.OPENAI_API_KEY
  if (!key) throw new Error("OPENAI_API_KEY is not set. Add it to .env.local to use AI features.")
  return withRetry(async () => {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        max_tokens: opts.maxTokens ?? 2000,
        temperature: opts.temperature ?? 0.8,
        ...(opts.json ? { response_format: { type: "json_object" } } : {}),
        messages: [{ role: "user", content: prompt }],
      }),
    })
    if (!res.ok) throw new Error(`OpenAI ${res.status}: ${(await res.text()).slice(0, 300)}`)
    const json = await res.json()
    return String(json?.choices?.[0]?.message?.content ?? "")
  })
}

/** Parses a JSON reply, tolerating markdown fences and surrounding text. */
export function parseAIJson<T>(raw: string): T {
  const cleaned = raw.replace(/```json|```/gi, "").trim()
  try {
    return JSON.parse(cleaned) as T
  } catch {
    const start = cleaned.search(/[{[]/)
    const end = Math.max(cleaned.lastIndexOf("}"), cleaned.lastIndexOf("]"))
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1)) as T
    throw new Error("The AI reply was not valid JSON. Try again.")
  }
}
