import { NextRequest, NextResponse } from "next/server"
import { messageFromError } from "@/lib/http"
import { getInsights, syncAll, syncAccount } from "@/lib/insights"
import { isPlatformId } from "@/lib/platforms"

export const maxDuration = 300

export async function GET(req: NextRequest) {
  try {
    const p = req.nextUrl.searchParams
    const platforms = (p.get("platforms") || "").split(",").filter(isPlatformId)
    const sort = p.get("sort")
    return NextResponse.json(
      await getInsights({
        platforms: platforms.length ? platforms : undefined,
        sort: sort === "likes" || sort === "reach" || sort === "revenue" || sort === "recent" ? sort : "views",
      })
    )
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 500 })
  }
}

/** Pulls fresh numbers from the platforms. Body: {accountId?} — omit to sync every account. */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const results = body.accountId ? [await syncAccount(String(body.accountId))] : await syncAll()
    return NextResponse.json({ results })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 500 })
  }
}
