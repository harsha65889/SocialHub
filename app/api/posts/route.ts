import { scopeFilter } from "@/lib/auth"
import { NextRequest, NextResponse } from "next/server"
import { connectMongoDB } from "@/lib/mongodb"
import { messageFromError } from "@/lib/http"
import { createAndPublishPost } from "@/lib/post-service"
import { PostModel } from "@/models"

export const maxDuration = 300

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const result = await createAndPublishPost({
      title: String(body.title || ""),
      caption: String(body.caption || ""),
      hashtags: Array.isArray(body.hashtags) ? body.hashtags.map(String) : [],
      mediaType: body.mediaType === "image" || body.mediaType === "video" ? body.mediaType : "text",
      mediaFile: body.mediaFile ? String(body.mediaFile) : undefined,
      visibility: body.visibility,
      accountIds: Array.isArray(body.accountIds) ? body.accountIds.map(String) : [],
      recipients: Array.isArray(body.recipients) ? body.recipients.map(String) : [],
      scheduledFor: body.scheduledFor ? String(body.scheduledFor) : undefined,
    })
    return NextResponse.json(result)
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 400 })
  }
}

export async function GET() {
  try {
    if (!(await connectMongoDB())) return NextResponse.json({ items: [] })
    const rows = await PostModel.find(await scopeFilter()).sort({ createdAt: -1 }).limit(30).lean()
    return NextResponse.json({
      items: rows.map((p) => ({
        id: String(p._id),
        title: p.title,
        caption: p.caption,
        mediaType: p.mediaType,
        mediaFile: p.mediaFile,
        scheduledFor: p.scheduledFor ? new Date(p.scheduledFor).toISOString() : null,
        createdAt: new Date(p.createdAt).toISOString(),
        targets: p.targets,
      })),
    })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 500 })
  }
}
