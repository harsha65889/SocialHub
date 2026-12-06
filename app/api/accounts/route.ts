import { NextRequest, NextResponse } from "next/server"
import { createAccount, deleteAccount, listAccounts } from "@/lib/accounts"
import { messageFromError } from "@/lib/http"
import { isPlatformId } from "@/lib/platforms"
import { connectMongoDB } from "@/lib/mongodb"

export async function GET() {
  try {
    const database = Boolean(await connectMongoDB())
    return NextResponse.json({ accounts: await listAccounts(), database })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    if (!isPlatformId(body.platform)) return NextResponse.json({ error: "Choose a platform" }, { status: 400 })
    const name = String(body.name || "").trim()
    const externalId = String(body.externalId || "").trim()
    if (!name || !externalId) return NextResponse.json({ error: "Name and ID are required" }, { status: 400 })
    const id = await createAccount({
      platform: body.platform,
      name,
      externalId,
      username: String(body.username || "").trim() || undefined,
      pageId: String(body.pageId || "").trim() || undefined,
      accessToken: String(body.accessToken || "").trim() || undefined,
      refreshToken: String(body.refreshToken || "").trim() || undefined,
      wabaId: String(body.wabaId || "").trim() || undefined,
      smtpHost: String(body.smtpHost || "").trim() || undefined,
      smtpPort: body.smtpPort ? Number(body.smtpPort) : undefined,
      waApiUrl: String(body.waApiUrl || "").trim() || undefined,
      waAppId: String(body.waAppId || "").trim() || undefined,
      waVerifyToken: String(body.waVerifyToken || "").trim() || undefined,
      waAppSecret: String(body.waAppSecret || "").trim() || undefined,
      clientId: String(body.clientId || "").trim() || undefined,
      clientSecret: String(body.clientSecret || "").trim() || undefined,
      revenueRpm: body.revenueRpm !== undefined && body.revenueRpm !== "" ? Number(body.revenueRpm) : undefined,
    })
    return NextResponse.json({ id })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id") || ""
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 })
    await deleteAccount(id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 500 })
  }
}
