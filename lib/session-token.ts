/** Signed session token helpers (Node crypto only, so the proxy can use them too). */
import { createHmac, timingSafeEqual } from "node:crypto"

export const SESSION_COOKIE = "sh_session"
export const SESSION_DAYS = 14

function secret() {
  const s = process.env.AUTH_SECRET || process.env.TOKEN_ENCRYPTION_KEY
  if (!s) throw new Error("Set AUTH_SECRET (or TOKEN_ENCRYPTION_KEY) in the environment")
  return s
}
const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url")

export function makeSessionToken(userId: string) {
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: Date.now() + SESSION_DAYS * 86_400_000 })).toString("base64url")
  return `${payload}.${sign(payload)}`
}

/** The user id inside a valid, unexpired token; otherwise null. */
export function readSessionToken(token: string | undefined): string | null {
  if (!token) return null
  const [payload, sig] = token.split(".")
  if (!payload || !sig) return null
  const expected = sign(payload)
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null
  try {
    const { uid, exp } = JSON.parse(Buffer.from(payload, "base64url").toString()) as { uid: string; exp: number }
    return exp > Date.now() ? uid : null
  } catch {
    return null
  }
}
