/**
 * lib/youtube-projects.ts — a YouTube project holds one Google client (client ID, secret, API key) and any
 * number of channels, each with its own refresh token. Every channel becomes a connected account.
 * Same shape as the original project's "Add YouTube Project" form.
 */
import { requireSession, scopeFilter, scopeWorkspace } from "@/lib/auth"
import { connectMongoDB } from "@/lib/mongodb"
import { decryptText, encryptText } from "@/lib/encryption"
import { AccountModel, YouTubeProjectModel } from "@/models"

export type YouTubeChannelDTO = { channelId: string; handle: string; active: boolean; hasToken: boolean }
export type YouTubeProjectDTO = {
  id: string
  name: string
  description: string
  hasClient: boolean
  hasApiKey: boolean
  channels: YouTubeChannelDTO[]
}

export type YouTubeProjectInput = {
  id?: string
  name: string
  description?: string
  clientId?: string
  clientSecret?: string
  apiKey?: string
  channels: { channelId: string; handle: string; refreshToken?: string; active: boolean }[]
}

async function db() {
  if (!(await connectMongoDB())) throw new Error("Database is not reachable. Check MONGODB_URI.")
}

export async function listYouTubeProjects(): Promise<YouTubeProjectDTO[]> {
  if (!(await connectMongoDB())) return []
  const ws = await scopeWorkspace()
  const rows = await YouTubeProjectModel.find(ws ? { workspaceId: ws } : {}).sort({ createdAt: -1 }).lean()
  return rows.map((r) => ({
    id: String(r._id),
    name: r.name,
    description: r.description || "",
    hasClient: Boolean(r.clientId && r.clientSecret),
    hasApiKey: Boolean(r.apiKey),
    channels: r.channels.map((c) => ({ channelId: c.channelId, handle: c.handle, active: c.active !== false, hasToken: Boolean(c.refreshToken) })),
  }))
}

/** The YouTube Data API key saved on a project (used for the trending chart); falls back to .env. */
export async function getYouTubeApiKey(): Promise<string> {
  if (await connectMongoDB()) {
    const ws = await scopeWorkspace()
    const rows = await YouTubeProjectModel.find({ apiKey: { $ne: "" }, ...(ws ? { workspaceId: ws } : {}) }).select("apiKey").limit(1).lean()
    const key = rows[0]?.apiKey ? decryptText(rows[0].apiKey) : ""
    if (key) return key
  }
  return process.env.YOUTUBE_API_KEY || ""
}

/** Channel title from the public API (needs only the API key). Best effort. */
async function channelTitle(channelId: string, apiKey: string): Promise<string> {
  if (!apiKey) return ""
  try {
    const res = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=snippet&id=${encodeURIComponent(channelId)}&key=${encodeURIComponent(apiKey)}`, { cache: "no-store" })
    if (!res.ok) return ""
    const json = (await res.json()) as { items?: { snippet?: { title?: string } }[] }
    return json.items?.[0]?.snippet?.title || ""
  } catch {
    return ""
  }
}

export async function saveYouTubeProject(input: YouTubeProjectInput) {
  await db()
  const session = await requireSession()
  const name = input.name.trim()
  if (!name) throw new Error("Project name is required")
  const channels = input.channels.map((c) => ({ ...c, channelId: c.channelId.trim(), handle: c.handle.trim().replace(/^@?/, "@") }))
  for (const c of channels) {
    if (!/^UC[\w-]{20,}$/.test(c.channelId)) throw new Error(`"${c.channelId || "(empty)"}" is not a channel ID — it starts with UC…`)
  }
  if (new Set(channels.map((c) => c.channelId)).size !== channels.length) throw new Error("The same channel is listed twice")

  const existing = input.id ? await YouTubeProjectModel.findOne({ _id: input.id, ...(await scopeFilter()) }) : null
  if (input.id && !existing) throw new Error("YouTube project not found")

  const workspaceId = existing?.workspaceId || session.workspaceId
  const clientId = input.clientId?.trim() ? encryptText(input.clientId.trim()) : existing?.clientId || ""
  const clientSecret = input.clientSecret?.trim() ? encryptText(input.clientSecret.trim()) : existing?.clientSecret || ""
  const apiKey = input.apiKey?.trim() ? encryptText(input.apiKey.trim()) : existing?.apiKey || ""
  if (!clientId || !clientSecret) throw new Error("Client ID and client secret are required")

  const stored = channels.map((c) => {
    const old = existing?.channels.find((x) => x.channelId === c.channelId)
    const refreshToken = c.refreshToken?.trim() ? encryptText(c.refreshToken.trim()) : old?.refreshToken || ""
    if (!refreshToken) throw new Error(`Add the refresh token for ${c.handle}`)
    return { channelId: c.channelId, handle: c.handle, refreshToken, active: c.active }
  })

  const data = { workspaceId, name, description: input.description?.trim() || undefined, clientId, clientSecret, apiKey, channels: stored }
  const doc = existing ? Object.assign(existing, data) : new YouTubeProjectModel(data)
  await doc.save()
  const projectId = String(doc._id)
  const publicKey = apiKey ? decryptText(apiKey) : ""

  for (const c of stored) {
    const title = await channelTitle(c.channelId, publicKey)
    await AccountModel.findOneAndUpdate(
      { workspaceId, platform: "youtube", externalId: c.channelId },
      {
        $set: {
          workspaceId,
          name: title || c.handle,
          username: c.handle.replace(/^@/, ""),
          refreshToken: c.refreshToken,
          clientId,
          clientSecret,
          source: "youtube",
          youtubeProjectId: projectId,
          active: c.active,
        },
      },
      { upsert: true }
    )
  }
  // channels removed from the project are switched off (their history stays)
  await AccountModel.updateMany({ workspaceId, youtubeProjectId: projectId, externalId: { $nin: stored.map((c) => c.channelId) } }, { $set: { active: false } })
  return { id: projectId }
}

export async function deleteYouTubeProject(id: string) {
  await db()
  const owned = await YouTubeProjectModel.findOneAndDelete({ _id: id, ...(await scopeFilter()) })
  if (owned) await AccountModel.updateMany({ workspaceId: owned.workspaceId, youtubeProjectId: id }, { $set: { active: false } })
}
