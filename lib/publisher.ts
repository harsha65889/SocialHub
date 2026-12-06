/**
 * lib/publisher.ts — publishes one post to one connected account.
 * Ported from the original lib/social-publisher.ts (Meta Graph + YouTube resumable upload),
 * simplified to use credentials from lib/accounts.ts and files from lib/media-store.ts.
 */
import { promises as fs } from "node:fs"
import { getAccountCredentials, getYouTubeAccessToken, type AccountCredentials } from "@/lib/accounts"
import { delay, extractHttpError, fetchGraph, graphBase, messageFromError, whatsappGraphBase } from "@/lib/http"
import { mediaPath, mimeFromFileName, publicMediaUrl } from "@/lib/media-store"
import { toWhatsAppNumber } from "@/lib/messaging"
import type { IPost } from "@/models"

export type PublishPost = Pick<IPost, "title" | "caption" | "hashtags" | "mediaType" | "mediaFile" | "recipients" | "visibility">

export type PublishOutcome = {
  externalId?: string
  url?: string
  /** Set when the platform itself keeps the schedule (Facebook, YouTube). */
  scheduled?: boolean
}

const MIN_NATIVE_LEAD_MS = 10 * 60 * 1000
const MAX_NATIVE_LEAD_MS = 75 * 24 * 60 * 60 * 1000

/** Which platforms can hold a schedule themselves. Instagram and WhatsApp are published by our cron. */
export function supportsNativeSchedule(platform: string, when: Date): boolean {
  if (platform !== "facebook" && platform !== "youtube") return false
  const lead = when.getTime() - Date.now()
  return lead >= MIN_NATIVE_LEAD_MS && lead <= MAX_NATIVE_LEAD_MS
}

export function buildText(post: PublishPost): string {
  const tags = (post.hashtags || []).map((t) => (t.startsWith("#") ? t : `#${t}`)).join(" ")
  return [post.caption.trim(), tags].filter(Boolean).join("\n\n")
}

function requireFile(post: PublishPost): string {
  if (!post.mediaFile) throw new Error("This post has no media file")
  return post.mediaFile
}

function requirePublicUrl(post: PublishPost, platform: string): string {
  const url = publicMediaUrl(requireFile(post))
  if (!url) {
    throw new Error(
      `${platform} downloads media from a public link. Publish from the deployed app (Vercel provides the public domain automatically); localhost links cannot be downloaded.`
    )
  }
  return url
}

/* ───────────────────────── Facebook ───────────────────────── */

async function publishFacebook(account: AccountCredentials, post: PublishPost, when?: Date): Promise<PublishOutcome> {
  const pageId = account.externalId
  const token = account.accessToken
  const text = buildText(post)
  const native = when && supportsNativeSchedule("facebook", when)
  const publishFlags = (set: (k: string, v: string) => void) => {
    if (native && when) {
      set("published", "false")
      set("scheduled_publish_time", String(Math.floor(when.getTime() / 1000)))
    } else if (post.visibility === "private") {
      set("published", "false")
    }
  }

  if (post.mediaType === "text" || !post.mediaFile) {
    const body = new URLSearchParams({ message: text, access_token: token })
    publishFlags((k, v) => body.set(k, v))
    const json = await fetchGraph<{ id?: string }>(`${graphBase()}/${pageId}/feed`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    })
    return { externalId: json.id, url: json.id ? `https://www.facebook.com/${json.id}` : undefined, scheduled: Boolean(native) }
  }

  const isVideo = post.mediaType === "video"
  const form = new FormData()
  form.set("access_token", token)
  publishFlags((k, v) => form.set(k, v))
  if (isVideo) {
    form.set("title", (post.title || post.caption).slice(0, 100))
    form.set("description", text)
  } else {
    form.set("message", text)
  }
  const publicUrl = publicMediaUrl(post.mediaFile)
  if (publicUrl) {
    form.set(isVideo ? "file_url" : "url", publicUrl)
  } else {
    const buffer = await fs.readFile(mediaPath(post.mediaFile))
    form.set("source", new Blob([new Uint8Array(buffer)], { type: mimeFromFileName(post.mediaFile) }), post.mediaFile)
  }

  const json = await fetchGraph<{ id?: string; post_id?: string; permalink_url?: string }>(
    `${graphBase()}/${pageId}/${isVideo ? "videos" : "photos"}`,
    { method: "POST", body: form }
  )
  const id = json.post_id || json.id
  return {
    externalId: id,
    url: json.permalink_url || (id ? `https://www.facebook.com/${id}` : undefined),
    scheduled: Boolean(native),
  }
}

/* ───────────────────────── Instagram ───────────────────────── */

async function waitForInstagramContainer(containerId: string, token: string) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const status = await fetchGraph<{ status_code?: string }>(
      `${graphBase()}/${containerId}?fields=status_code&access_token=${encodeURIComponent(token)}`
    )
    const code = String(status.status_code || "").toUpperCase()
    if (code === "FINISHED") return
    if (code === "ERROR" || code === "EXPIRED") {
      throw new Error(`Instagram rejected the media while processing (${code}). Use a JPEG photo or an MP4 (H.264) video.`)
    }
    await delay(attempt < 5 ? 2000 : 5000)
  }
  throw new Error("Instagram is still processing the media after several minutes. Try again shortly.")
}

async function publishInstagram(account: AccountCredentials, post: PublishPost): Promise<PublishOutcome> {
  if (post.mediaType === "text" || !post.mediaFile) {
    throw new Error("Instagram posts need a photo or a video")
  }
  const mediaUrl = requirePublicUrl(post, "Instagram")
  const token = account.accessToken
  const igId = account.externalId

  const params = new URLSearchParams({ caption: buildText(post), access_token: token })
  if (post.mediaType === "video") {
    params.set("media_type", "REELS")
    params.set("video_url", mediaUrl)
  } else {
    params.set("image_url", mediaUrl)
  }

  const container = await fetchGraph<{ id?: string }>(`${graphBase()}/${igId}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  })
  if (!container.id) throw new Error("Instagram did not create a media container")
  await waitForInstagramContainer(container.id, token)

  const published = await fetchGraph<{ id?: string }>(`${graphBase()}/${igId}/media_publish`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ creation_id: container.id, access_token: token }).toString(),
  })

  // The post is already live here; a failed permalink lookup must not turn it into a failure.
  let url = account.username ? `https://www.instagram.com/${account.username}/` : undefined
  if (published.id) {
    try {
      const media = await fetchGraph<{ permalink?: string }>(
        `${graphBase()}/${published.id}?fields=permalink&access_token=${encodeURIComponent(token)}`
      )
      if (media.permalink) url = media.permalink
    } catch {
      // keep profile link
    }
  }
  return { externalId: published.id, url }
}

/* ───────────────────────── YouTube ───────────────────────── */

const YT_CHUNK = 8 * 1024 * 1024

async function publishYouTube(account: AccountCredentials, post: PublishPost, when?: Date): Promise<PublishOutcome> {
  if (post.mediaType !== "video" || !post.mediaFile) throw new Error("YouTube only accepts videos")
  const accessToken = await getYouTubeAccessToken(account)
  const file = mediaPath(post.mediaFile)
  const stat = await fs.stat(file)
  const contentType = mimeFromFileName(post.mediaFile)
  const native = when && supportsNativeSchedule("youtube", when)

  const tags = (post.hashtags || []).map((t) => t.replace(/^#/, "")).filter(Boolean).slice(0, 15)
  const title = (post.title || post.caption.split("\n")[0] || "Untitled").slice(0, 100)
  const metadata = {
    snippet: { title, description: buildText(post).slice(0, 5000), tags, categoryId: "22" },
    status: {
      privacyStatus: native ? "private" : post.visibility || "public",
      ...(native && when ? { publishAt: when.toISOString() } : {}),
    },
  }

  const start = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Length": String(stat.size),
      "X-Upload-Content-Type": contentType,
    },
    body: JSON.stringify(metadata),
  })
  if (!start.ok) throw new Error(await extractHttpError(start, "YouTube upload session"))
  const uploadUrl = start.headers.get("location")
  if (!uploadUrl) throw new Error("YouTube did not return an upload URL")

  const handle = await fs.open(file, "r")
  try {
    let offset = 0
    while (offset < stat.size) {
      const length = Math.min(YT_CHUNK, stat.size - offset)
      const chunk = Buffer.alloc(length)
      await handle.read(chunk, 0, length, offset)
      const res = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Length": String(length),
          "Content-Range": `bytes ${offset}-${offset + length - 1}/${stat.size}`,
          "Content-Type": contentType,
        },
        body: new Uint8Array(chunk),
      })
      offset += length
      if (res.status === 200 || res.status === 201) {
        const json = (await res.json()) as { id?: string }
        if (!json.id) throw new Error("YouTube finished the upload but returned no video id")
        return { externalId: json.id, url: `https://www.youtube.com/watch?v=${json.id}`, scheduled: Boolean(native) }
      }
      if (res.status !== 308) throw new Error(await extractHttpError(res, "YouTube upload"))
    }
    throw new Error("YouTube upload ended without confirmation")
  } catch (error) {
    await fetch(uploadUrl, { method: "DELETE" }).catch(() => undefined)
    throw error
  } finally {
    await handle.close()
  }
}

/* ───────────────────────── WhatsApp broadcast ───────────────────────── */

async function publishWhatsApp(account: AccountCredentials, post: PublishPost): Promise<PublishOutcome> {
  const numbers = post.recipients || []
  if (numbers.length === 0) throw new Error("Add at least one WhatsApp number to broadcast to")
  const text = buildText(post)
  const link = post.mediaFile ? requirePublicUrl(post, "WhatsApp") : null

  let sent = 0
  const failures: string[] = []
  let firstId: string | undefined
  for (const raw of numbers) {
    try {
      const to = toWhatsAppNumber(raw)
      const payload =
        post.mediaType === "image" && link
          ? { messaging_product: "whatsapp", to, type: "image", image: { link, caption: text.slice(0, 1024) } }
          : post.mediaType === "video" && link
            ? { messaging_product: "whatsapp", to, type: "video", video: { link, caption: text.slice(0, 1024) } }
            : { messaging_product: "whatsapp", to, type: "text", text: { body: text, preview_url: true } }
      const json = await fetchGraph<{ messages?: { id: string }[] }>(`${whatsappGraphBase(account.waApiUrl)}/${account.externalId}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${account.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      firstId = firstId || json.messages?.[0]?.id
      sent += 1
    } catch (error) {
      failures.push(`${raw}: ${messageFromError(error)}`)
    }
    await delay(120)
  }
  if (sent === 0) throw new Error(failures[0] || "No WhatsApp message could be sent")
  if (failures.length) {
    throw new Error(`Sent to ${sent} of ${numbers.length}. First failure — ${failures[0]}`)
  }
  return { externalId: firstId }
}

/* ───────────────────────── Entry point ───────────────────────── */

export async function publishToAccount(accountId: string, post: PublishPost, when?: Date): Promise<PublishOutcome> {
  const account = await getAccountCredentials(accountId)
  switch (account.platform) {
    case "facebook":
      return publishFacebook(account, post, when)
    case "instagram":
      return publishInstagram(account, post)
    case "youtube":
      return publishYouTube(account, post, when)
    case "whatsapp":
      return publishWhatsApp(account, post)
    case "email":
      throw new Error("Email accounts are for sending messages, not publishing posts")
  }
}
