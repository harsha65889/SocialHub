import { promises as fs } from "node:fs"
import { NextRequest, NextResponse } from "next/server"
import { isSafeMediaName, mediaPath, mimeFromFileName } from "@/lib/media-store"

/** Streams an uploaded file. Instagram/Facebook fetch media from here via PUBLIC_BASE_URL. Supports Range requests. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params
  if (!isSafeMediaName(name)) return new NextResponse("Not found", { status: 404 })
  try {
    const file = mediaPath(name)
    const stat = await fs.stat(file)
    const type = mimeFromFileName(name)
    const range = req.headers.get("range")
    const handle = await fs.open(file, "r")

    let start = 0
    let end = stat.size - 1
    let status = 200
    if (range) {
      const m = range.match(/bytes=(\d*)-(\d*)/)
      if (m) {
        if (m[1]) start = Number(m[1])
        if (m[2]) end = Math.min(Number(m[2]), stat.size - 1)
        if (!m[1] && m[2]) {
          start = Math.max(0, stat.size - Number(m[2]))
          end = stat.size - 1
        }
        status = 206
      }
    }
    const length = end - start + 1
    const buffer = Buffer.alloc(length)
    await handle.read(buffer, 0, length, start)
    await handle.close()

    return new NextResponse(new Uint8Array(buffer), {
      status,
      headers: {
        "Content-Type": type,
        "Content-Length": String(length),
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=3600",
        ...(status === 206 ? { "Content-Range": `bytes ${start}-${end}/${stat.size}` } : {}),
      },
    })
  } catch {
    return new NextResponse("Not found", { status: 404 })
  }
}
