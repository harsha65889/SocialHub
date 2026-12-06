import { NextRequest, NextResponse } from "next/server"
import { messageFromError } from "@/lib/http"
import { isPlatformId } from "@/lib/platforms"
import { generateFromTrend, generateWish } from "@/lib/trending"

export const maxDuration = 120

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    if (body.kind === "wish") {
      const text = await generateWish({
        category: String(body.category || "birthday"),
        tone: String(body.tone || "warm"),
        language: String(body.language || "English"),
        details: String(body.details || ""),
      })
      return NextResponse.json({ text })
    }
    if (!String(body.trend || "").trim()) return NextResponse.json({ error: "Pick a trend first" }, { status: 400 })
    const content = await generateFromTrend({
      platforms: Array.isArray(body.platforms) ? body.platforms.filter(isPlatformId) : [],
      trend: String(body.trend),
      context: body.context ? String(body.context) : undefined,
      tone: String(body.tone || "engaging"),
      language: String(body.language || "English"),
      brand: body.brand ? String(body.brand) : undefined,
      note: body.note ? String(body.note).slice(0, 600) : undefined,
      format: body.format === "image" || body.format === "text" ? body.format : "video",
    })
    return NextResponse.json({ content })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 500 })
  }
}
