import { NextResponse, type NextRequest } from "next/server"
import { SESSION_COOKIE, readSessionToken } from "@/lib/session-token"

/** Everything needs a signed-in user except the sign-in page, the auth API, cron jobs, the WhatsApp webhook and public media. */
const OPEN = [/^\/login/, /^\/api\/auth\//, /^\/api\/cron\//, /^\/api\/whatsapp\/webhook/, /^\/media\//]

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl
  if (OPEN.some((r) => r.test(pathname))) return NextResponse.next()
  if (readSessionToken(req.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next()
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Please sign in" }, { status: 401 })
  return NextResponse.redirect(new URL("/login", req.url))
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] }
