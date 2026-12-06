import { NextRequest, NextResponse } from "next/server"
import { isCronAuthorized } from "@/lib/cron-auth"
import { runDataRetention } from "@/lib/data-retention"
import { messageFromError } from "@/lib/http"

/** Daily: deletes old synced content, trend snapshots, message logs and finished posts. */
export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req, { allowWhenUnset: true })) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  try {
    return NextResponse.json({ success: true, ...(await runDataRetention()) })
  } catch (error) {
    return NextResponse.json({ success: false, error: messageFromError(error) }, { status: 503 })
  }
}
