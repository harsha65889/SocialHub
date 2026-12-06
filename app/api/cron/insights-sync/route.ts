import { NextRequest, NextResponse } from "next/server"
import { isCronAuthorized } from "@/lib/cron-auth"
import { messageFromError } from "@/lib/http"
import { syncAll } from "@/lib/insights"

export const maxDuration = 300

/** Fetches views / likes / reach / revenue for Instagram, Facebook and YouTube into the database. */
export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req, { allowWhenUnset: true })) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  try {
    return NextResponse.json({ success: true, results: await syncAll() })
  } catch (error) {
    return NextResponse.json({ success: false, error: messageFromError(error) }, { status: 500 })
  }
}
