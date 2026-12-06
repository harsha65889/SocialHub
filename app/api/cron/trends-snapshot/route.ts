import { NextRequest, NextResponse } from "next/server"
import { isCronAuthorized } from "@/lib/cron-auth"
import { messageFromError } from "@/lib/http"
import { delay } from "@/lib/http"
import { fetchGoogleTrendsFeed } from "@/lib/trending"
import { SNAPSHOT_GEOS, saveSnapshot } from "@/lib/trend-sources"

export const maxDuration = 300

/** Run once a day. Saves today's Google Trends for India and every state, so the Trending page can show a week or more. */
export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req, { allowWhenUnset: true })) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  try {
    let saved = 0
    for (const geo of SNAPSHOT_GEOS) {
      try {
        const items = await fetchGoogleTrendsFeed(geo, "instagram")
        await saveSnapshot(geo, items)
        if (items.length) saved += 1
      } catch {
        // skip a geo that fails today
      }
      await delay(400)
    }
    return NextResponse.json({ saved, total: SNAPSHOT_GEOS.length })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 500 })
  }
}
