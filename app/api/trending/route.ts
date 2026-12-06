import { NextRequest, NextResponse } from "next/server"
import { messageFromError } from "@/lib/http"
import { getTrending } from "@/lib/trending"

export async function GET(req: NextRequest) {
  try {
    const region = (req.nextUrl.searchParams.get("region") || "IN").toUpperCase()
    const stateCode = req.nextUrl.searchParams.get("state") || undefined
    const city = req.nextUrl.searchParams.get("city") || undefined
    return NextResponse.json(await getTrending(region, { stateCode, city, days: Number(req.nextUrl.searchParams.get("days")) || 7 }))
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 500 })
  }
}
