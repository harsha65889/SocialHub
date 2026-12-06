import { NextRequest, NextResponse } from "next/server"
import { isCronAuthorized } from "@/lib/cron-auth"
import { messageFromError } from "@/lib/http"
import { publishDuePosts } from "@/lib/post-service"

export const maxDuration = 300

/** Call this every minute from any scheduler (Vercel Cron, cron-job.org …) with `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req, { allowWhenUnset: true })) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  try {
    return NextResponse.json(await publishDuePosts())
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 500 })
  }
}
