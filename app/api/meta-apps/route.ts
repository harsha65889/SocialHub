import { NextRequest, NextResponse } from "next/server"
import { messageFromError } from "@/lib/http"
import { deleteMetaApp, listMetaApps, saveMetaApp } from "@/lib/meta-apps"

export const maxDuration = 120

export async function GET() {
  try {
    return NextResponse.json({ apps: await listMetaApps() })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 500 })
  }
}

/** Create or update (with id) a Meta app, then discover its Facebook Pages and Instagram accounts. */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    return NextResponse.json(
      await saveMetaApp({
        id: body.id ? String(body.id) : undefined,
        name: String(body.name || ""),
        description: body.description ? String(body.description) : undefined,
        tokens: String(body.tokens || ""),
        graphVersion: body.graphVersion ? String(body.graphVersion) : undefined,
      })
    )
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 400 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id")
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 })
    await deleteMetaApp(id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 400 })
  }
}
