/**
 * lib/auth.ts — email + password sign-in with a signed session cookie.
 * Every account, post, template and insight belongs to a workspace. The person who signs up is its owner;
 * the owner can add managers who work inside the same workspace. Cron jobs run without a session and see everything.
 */
import { createHmac, randomInt, timingSafeEqual } from "node:crypto"
import { cookies } from "next/headers"
import { connectMongoDB } from "@/lib/mongodb"
import { SESSION_COOKIE, SESSION_DAYS, makeSessionToken, readSessionToken } from "@/lib/session-token"
import { UserModel } from "@/models"

export class AuthError extends Error {
  status: number
  constructor(message = "Please sign in", status = 401) {
    super(message)
    this.status = status
  }
}

export type Session = { userId: string; workspaceId: string; role: "owner" | "manager" | "admin"; name: string; email: string }

export const isAdminEmail = (email: string) => {
  const admin = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase()
  return Boolean(admin) && email.trim().toLowerCase() === admin
}

export const makeOtp = () => String(randomInt(0, 1_000_000)).padStart(6, "0")
export const hashOtp = (email: string, code: string) => createHmac("sha256", process.env.AUTH_SECRET || process.env.TOKEN_ENCRYPTION_KEY || "").update(`${email}:${code}`).digest("hex")
export const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

export async function setSessionCookie(userId: string) {
  ;(await cookies()).set(SESSION_COOKIE, makeSessionToken(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  })
}
export async function clearSessionCookie() {
  ;(await cookies()).delete(SESSION_COOKIE)
}

/** The signed-in user, or null (also null for cron / webhook calls). */
export async function getSession(): Promise<Session | null> {
  const uid = readSessionToken((await cookies()).get(SESSION_COOKIE)?.value)
  if (!uid || !(await connectMongoDB())) return null
  const user = await UserModel.findById(uid).lean()
  if (!user) return null
  return { userId: String(user._id), workspaceId: user.workspaceId, role: user.role, name: user.name, email: user.email }
}

export async function requireSession(): Promise<Session> {
  const s = await getSession()
  if (!s) throw new AuthError()
  return s
}
export async function requireAdmin(): Promise<Session> {
  const s = await requireSession()
  if (s.role !== "admin") throw new AuthError("Admin only", 403)
  return s
}
/** Owners and the platform admin (not managers). */
export async function requireOwner(): Promise<Session> {
  const s = await requireSession()
  if (s.role === "manager") throw new AuthError("Only the account owner can do this", 403)
  return s
}
/** The workspace to limit queries to: the signed-in user's, or null for cron jobs (all workspaces). */
export async function scopeWorkspace(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (!token) return null
  // a cookie is present: it must belong to a real user, otherwise never fall back to "see everything"
  const session = await getSession()
  if (!session) throw new AuthError()
  return session.role === "admin" ? null : session.workspaceId
}

/** Mongo filter limiting a query to the user's workspace. The platform admin sees every workspace ({}). */
export async function scopeFilter(): Promise<{ workspaceId?: string }> {
  const s = await requireSession()
  return s.role === "admin" ? {} : { workspaceId: s.workspaceId }
}
