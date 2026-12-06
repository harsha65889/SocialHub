import { createHash, timingSafeEqual } from "node:crypto"
import type { NextRequest } from "next/server"

function digest(value: string) {
  return createHash("sha256").update(value).digest()
}

// Constant-time comparison, so the secret cannot be guessed from response timing.
function matchesSecret(candidate: string | null, secret: string) {
  if (!candidate) return false
  return timingSafeEqual(digest(candidate), digest(secret))
}

/**
 * Accepts the CRON_SECRET in `x-cron-secret`, or in `authorization` either as-is or as "Bearer <secret>".
 * With no secret configured it fails closed, unless allowWhenUnset is true (the original behavior of the cron routes).
 */
export function isCronAuthorized(req: Pick<NextRequest, "headers">, options: { allowWhenUnset?: boolean } = {}) {
  const secret = process.env.CRON_SECRET
  if (!secret) return options.allowWhenUnset === true

  const authorization = req.headers.get("authorization")?.trim() || null
  const bearer = authorization?.replace(/^Bearer\s+/i, "") || null

  return (
    matchesSecret(req.headers.get("x-cron-secret")?.trim() || null, secret) ||
    matchesSecret(authorization, secret) ||
    matchesSecret(bearer, secret)
  )
}

/**
 * The check every /api/cron route uses. In production the CRON_SECRET is required
 * and a missing secret refuses every call (fails closed). Elsewhere (local dev) the
 * secret is checked when one is configured and calls are allowed when it isn't.
 */
export function isCronRequestAllowed(req: Pick<NextRequest, "headers">) {
  if (process.env.NODE_ENV === "production") return isCronAuthorized(req)
  return isCronAuthorized(req, { allowWhenUnset: true })
}
