/**
 * lib/media-store.ts — uploaded photos/videos are kept on disk in ./.uploads and served from /media/<name>.
 * (Files added to /public after `next build` are not served, so a route handler streams them instead.)
 */
import { randomUUID } from "node:crypto"
import { promises as fs } from "node:fs"
import path from "node:path"
import { publicBaseUrl } from "@/lib/http"

export const UPLOAD_DIR = path.join(process.cwd(), ".uploads")

export const IMAGE_MIME = ["image/jpeg", "image/png", "image/webp", "image/gif"]
export const VIDEO_MIME = ["video/mp4", "video/quicktime", "video/webm", "video/x-matroska"]

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "video/mp4": ".mp4",
  "video/quicktime": ".mov",
  "video/webm": ".webm",
  "video/x-matroska": ".mkv",
}

const MIME_BY_EXT = Object.fromEntries(Object.entries(EXT_BY_MIME).map(([mime, ext]) => [ext, mime]))

export function mimeFromFileName(name: string): string {
  return MIME_BY_EXT[path.extname(name).toLowerCase()] || "application/octet-stream"
}

export function mediaTypeFromMime(mime: string): "image" | "video" | null {
  if (IMAGE_MIME.includes(mime)) return "image"
  if (VIDEO_MIME.includes(mime)) return "video"
  return null
}

/** Only names we generated ourselves are accepted (blocks path traversal). */
export function isSafeMediaName(name: string): boolean {
  return /^[a-f0-9-]{36}\.[a-z0-9]{2,5}$/.test(name)
}

export function mediaPath(name: string): string {
  if (!isSafeMediaName(name)) throw new Error("Invalid media file name")
  return path.join(UPLOAD_DIR, name)
}

export async function saveUpload(file: File): Promise<{ name: string; mime: string; type: "image" | "video"; size: number }> {
  const type = mediaTypeFromMime(file.type)
  if (!type) throw new Error("Only JPG, PNG, WEBP, GIF images and MP4, MOV, WEBM videos are supported")
  await fs.mkdir(UPLOAD_DIR, { recursive: true })
  const name = `${randomUUID()}${EXT_BY_MIME[file.type]}`
  const buffer = Buffer.from(await file.arrayBuffer())
  await fs.writeFile(path.join(UPLOAD_DIR, name), buffer)
  return { name, mime: file.type, type, size: buffer.length }
}

/** Absolute URL that Instagram/Facebook can download the file from (needs PUBLIC_BASE_URL). */
export function publicMediaUrl(name: string): string | null {
  const base = publicBaseUrl()
  if (!base) return null
  return `${base}/media/${name}`
}
