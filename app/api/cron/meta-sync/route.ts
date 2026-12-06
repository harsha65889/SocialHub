import { NextRequest, NextResponse } from "next/server"
import { isCronAuthorized } from "@/lib/cron-auth"
import { messageFromError } from "@/lib/http"
import { syncAllMetaApps } from "@/lib/meta-apps"

export const maxDuration = 300

/** Run daily (or hourly): finds Pages / Instagram accounts added to or removed from each Meta app's tokens. */
export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req, { allowWhenUnset: true })) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  try {
    return NextResponse.json({ results: await syncAllMetaApps() })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 500 })
  }
}
