import { NextRequest, NextResponse } from "next/server"
import { messageFromError } from "@/lib/http"
import { deleteYouTubeProject, listYouTubeProjects, saveYouTubeProject } from "@/lib/youtube-projects"

export const maxDuration = 120

export async function GET() {
  try {
    return NextResponse.json({ projects: await listYouTubeProjects() })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    return NextResponse.json(
      await saveYouTubeProject({
        id: body.id ? String(body.id) : undefined,
        name: String(body.name || ""),
        description: body.description ? String(body.description) : undefined,
        clientId: body.clientId ? String(body.clientId) : undefined,
        clientSecret: body.clientSecret ? String(body.clientSecret) : undefined,
        apiKey: body.apiKey ? String(body.apiKey) : undefined,
        channels: Array.isArray(body.channels)
          ? body.channels.map((c: Record<string, unknown>) => ({
              channelId: String(c.channelId || ""),
              handle: String(c.handle || ""),
              refreshToken: c.refreshToken ? String(c.refreshToken) : undefined,
              active: c.active !== false,
            }))
          : [],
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
    await deleteYouTubeProject(id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 400 })
  }
}
