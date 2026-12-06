import { NextRequest, NextResponse } from "next/server"
import { messageFromError } from "@/lib/http"
import { syncAllMetaApps, syncMetaApp } from "@/lib/meta-apps"

export const maxDuration = 300

/** Body {id?} — sync one Meta app, or all of them. */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    if (body.id) return NextResponse.json({ results: [{ name: "", ...(await syncMetaApp(String(body.id))) }] })
    return NextResponse.json({ results: await syncAllMetaApps() })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 400 })
  }
}
