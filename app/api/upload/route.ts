import { NextRequest, NextResponse } from "next/server"
import { messageFromError } from "@/lib/http"
import { publicMediaUrl, saveUpload } from "@/lib/media-store"

export const maxDuration = 300

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData()
    const file = form.get("file")
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Choose a photo or video" }, { status: 400 })
    }
    const saved = await saveUpload(file)
    return NextResponse.json({
      name: saved.name,
      type: saved.type,
      mime: saved.mime,
      size: saved.size,
      previewUrl: `/media/${saved.name}`,
      publicUrl: publicMediaUrl(saved.name),
    })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 400 })
  }
}
