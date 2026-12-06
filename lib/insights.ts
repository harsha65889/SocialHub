/**
 * lib/insights.ts — pulls published content + metrics from each platform into MongoDB (ContentItem)
 * and aggregates them for the Insights page (views, likes, reach, revenue …).
 */
import { connectMongoDB } from "@/lib/mongodb"
import { scopeFilter } from "@/lib/auth"
import { getAccountCredentials, getYouTubeAccessToken, listAccounts, type AccountCredentials } from "@/lib/accounts"
import { extractHttpError, fetchGraph, graphBase, messageFromError } from "@/lib/http"
import { ContentItemModel, MessageLogModel, type IContentItem } from "@/models"
import type { PlatformId } from "@/lib/platforms"
import { insightsRange, type InsightsData, type InsightsQuery } from "@/lib/insights-client"

type Item = Omit<IContentItem, "syncedAt" | "accountId" | "accountName" | "platform">

/* ───────────────────────── YouTube ───────────────────────── */

async function syncYouTube(account: AccountCredentials): Promise<Item[]> {
  const token = await getYouTubeAccessToken(account)
  const headers = { Authorization: `Bearer ${token}` }
  const yt = async <T,>(url: string): Promise<T> => {
    const res = await fetch(url, { headers, cache: "no-store" })
    if (!res.ok) throw new Error(await extractHttpError(res, "YouTube"))
    return (await res.json()) as T
  }

  const channel = await yt<{ items?: { contentDetails?: { relatedPlaylists?: { uploads?: string } } }[] }>(
    `https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${encodeURIComponent(account.externalId)}`
  )
  const uploads = channel.items?.[0]?.contentDetails?.relatedPlaylists?.uploads
  if (!uploads) throw new Error("Could not find this channel's uploads. Check the channel ID and token scopes.")

  const playlist = await yt<{ items?: { contentDetails?: { videoId?: string } }[] }>(
    `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=50&playlistId=${uploads}`
  )
  const ids = (playlist.items || []).map((i) => i.contentDetails?.videoId).filter(Boolean) as string[]
  if (ids.length === 0) return []

  const videos = await yt<{
    items?: {
      id: string
      snippet: { title: string; publishedAt: string; thumbnails?: Record<string, { url: string }> }
      statistics?: { viewCount?: string; likeCount?: string; commentCount?: string }
    }[]
  }>(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${ids.join(",")}`)

  // Reported revenue needs the YouTube Analytics monetary scope. Without it, revenue is estimated from views.
  const revenueById = new Map<string, number>()
  try {
    const report = await yt<{ rows?: [string, number][] }>(
      "https://youtubeanalytics.googleapis.com/v2/reports?ids=channel==MINE&startDate=2015-01-01" +
        `&endDate=${new Date().toISOString().slice(0, 10)}&metrics=estimatedRevenue&dimensions=video&sort=-estimatedRevenue&maxResults=200`
    )
    for (const [id, revenue] of report.rows || []) revenueById.set(id, Number(revenue) || 0)
  } catch {
    // no monetary scope or channel is not monetised
  }
  const rpm = account.revenueRpm

  return (videos.items || []).map((v) => {
    const views = Number(v.statistics?.viewCount || 0)
    const reported = revenueById.has(v.id)
    const revenue = reported ? revenueById.get(v.id)! : rpm > 0 ? (views / 1000) * rpm : 0
    return {
      externalId: v.id,
      title: v.snippet.title,
      type: "video",
      thumbnailUrl: v.snippet.thumbnails?.medium?.url || v.snippet.thumbnails?.default?.url,
      permalink: `https://www.youtube.com/watch?v=${v.id}`,
      publishedAt: new Date(v.snippet.publishedAt),
      views,
      likes: Number(v.statistics?.likeCount || 0),
      comments: Number(v.statistics?.commentCount || 0),
      shares: 0,
      saves: 0,
      reach: views,
      revenue,
      revenueSource: reported ? "reported" : rpm > 0 ? "estimated" : "unavailable",
    }
  })
}

/* ───────────────────────── Instagram ───────────────────────── */

async function syncInstagram(account: AccountCredentials): Promise<Item[]> {
  const token = encodeURIComponent(account.accessToken)
  const list = await fetchGraph<{
    data?: {
      id: string
      caption?: string
      media_type?: string
      media_product_type?: string
      permalink?: string
      timestamp?: string
      thumbnail_url?: string
      media_url?: string
      like_count?: number
      comments_count?: number
    }[]
  }>(
    `${graphBase()}/${account.externalId}/media?limit=50&access_token=${token}` +
      "&fields=id,caption,media_type,media_product_type,permalink,timestamp,thumbnail_url,media_url,like_count,comments_count"
  )

  const out: Item[] = []
  for (const media of list.data || []) {
    const metrics: Record<string, number> = {}
    for (const set of ["reach,views,saved,shares", "reach,saved"]) {
      try {
        const insights = await fetchGraph<{ data?: { name: string; values?: { value?: number }[] }[] }>(
          `${graphBase()}/${media.id}/insights?metric=${set}&access_token=${token}`
        )
        for (const row of insights.data || []) metrics[row.name] = Number(row.values?.[0]?.value || 0)
        break
      } catch {
        // some media types reject some metrics — try the smaller set
      }
    }
    out.push({
      externalId: media.id,
      title: (media.caption || "").split("\n")[0].slice(0, 140) || "(no caption)",
      type: (media.media_product_type || media.media_type || "post").toLowerCase(),
      thumbnailUrl: media.thumbnail_url || media.media_url,
      permalink: media.permalink,
      publishedAt: media.timestamp ? new Date(media.timestamp) : undefined,
      views: metrics.views ?? metrics.reach ?? 0,
      likes: Number(media.like_count || 0),
      comments: Number(media.comments_count || 0),
      shares: metrics.shares ?? 0,
      saves: metrics.saved ?? 0,
      reach: metrics.reach ?? 0,
      revenue: 0,
      revenueSource: "unavailable",
    })
  }
  return out
}

/* ───────────────────────── Facebook ───────────────────────── */

async function syncFacebook(account: AccountCredentials): Promise<Item[]> {
  const token = encodeURIComponent(account.accessToken)
  const list = await fetchGraph<{
    data?: {
      id: string
      message?: string
      created_time?: string
      permalink_url?: string
      full_picture?: string
      shares?: { count?: number }
      reactions?: { summary?: { total_count?: number } }
      comments?: { summary?: { total_count?: number } }
    }[]
  }>(
    `${graphBase()}/${account.externalId}/posts?limit=50&access_token=${token}` +
      "&fields=id,message,created_time,permalink_url,full_picture,shares,reactions.limit(0).summary(true),comments.limit(0).summary(true)"
  )

  const out: Item[] = []
  for (const post of list.data || []) {
    let reach = 0
    let views = 0
    try {
      const insights = await fetchGraph<{ data?: { name: string; values?: { value?: number }[] }[] }>(
        `${graphBase()}/${post.id}/insights?metric=post_impressions_unique,post_impressions&access_token=${token}`
      )
      for (const row of insights.data || []) {
        const value = Number(row.values?.[0]?.value || 0)
        if (row.name === "post_impressions_unique") reach = value
        if (row.name === "post_impressions") views = value
      }
    } catch {
      try {
        const insights = await fetchGraph<{ data?: { name: string; values?: { value?: number }[] }[] }>(
          `${graphBase()}/${post.id}/insights?metric=post_media_view&access_token=${token}`
        )
        views = Number(insights.data?.[0]?.values?.[0]?.value || 0)
      } catch {
        // Meta retires post metrics regularly; counts from the post itself are still shown
      }
    }
    out.push({
      externalId: post.id,
      title: (post.message || "").split("\n")[0].slice(0, 140) || "(photo / video post)",
      type: "post",
      thumbnailUrl: post.full_picture,
      permalink: post.permalink_url,
      publishedAt: post.created_time ? new Date(post.created_time) : undefined,
      views: views || reach,
      likes: Number(post.reactions?.summary?.total_count || 0),
      comments: Number(post.comments?.summary?.total_count || 0),
      shares: Number(post.shares?.count || 0),
      saves: 0,
      reach,
      revenue: 0,
      revenueSource: "unavailable",
    })
  }
  return out
}

/* ───────────────────────── Sync entry point ───────────────────────── */

export type SyncResult = { accountId: string; accountName: string; platform: PlatformId; count: number; error?: string }

export async function syncAccount(accountId: string): Promise<SyncResult> {
  const account = await getAccountCredentials(accountId)
  const base = { accountId, accountName: account.name, platform: account.platform }
  try {
    if (account.platform === "whatsapp") return { ...base, count: 0 }
    const items =
      account.platform === "youtube"
        ? await syncYouTube(account)
        : account.platform === "instagram"
          ? await syncInstagram(account)
          : await syncFacebook(account)

    const conn = await connectMongoDB()
    if (!conn) throw new Error("Database is not reachable")
    if (items.length) {
      await ContentItemModel.bulkWrite(
        items.map((item) => ({
          updateOne: {
            filter: { workspaceId: account.workspaceId, platform: account.platform, externalId: item.externalId },
            update: { $set: { ...item, workspaceId: account.workspaceId, platform: account.platform, accountId, accountName: account.name, syncedAt: new Date() } },
            upsert: true,
          },
        }))
      )
    }
    return { ...base, count: items.length }
  } catch (error) {
    return { ...base, count: 0, error: messageFromError(error) }
  }
}

export async function syncAll(): Promise<SyncResult[]> {
  const accounts = await listAccounts()
  const results: SyncResult[] = []
  for (const account of accounts) {
    if (account.platform === "whatsapp") continue
    results.push(await syncAccount(account.id))
  }
  return results
}

/* ───────────────────────── Aggregation ───────────────────────── */

const empty = (): InsightsData["totals"] => ({ views: 0, likes: 0, comments: 0, shares: 0, saves: 0, reach: 0, revenue: 0, posts: 0 })

export async function getInsights(query: InsightsQuery): Promise<InsightsData> {
  const result: InsightsData = {
    totals: empty(),
    byPlatform: {},
    daily: [],
    items: [],
    messages: { sent: 0, delivered: 0, read: 0, failed: 0, byPlatform: {} },
    databaseOnline: false,
  }
  const scope = await scopeFilter()
  const conn = await connectMongoDB()
  if (!conn) return result
  result.databaseOnline = true

  const { from, to } = insightsRange()
  const filter: Record<string, unknown> = { ...scope, publishedAt: { $gte: from, $lte: to } }
  if (query.platforms?.length) filter.platform = { $in: query.platforms }

  const rows = await ContentItemModel.find(filter).lean()
  const daily = new Map<string, { views: number; likes: number }>()

  for (const row of rows) {
    const t = result.totals
    t.views += row.views
    t.likes += row.likes
    t.comments += row.comments
    t.shares += row.shares
    t.saves += row.saves
    t.reach += row.reach
    t.revenue += row.revenue
    t.posts += 1
    const p = (result.byPlatform[row.platform] ||= { views: 0, likes: 0, comments: 0, reach: 0, revenue: 0, posts: 0 })
    p.views += row.views
    p.likes += row.likes
    p.comments += row.comments
    p.reach += row.reach
    p.revenue += row.revenue
    p.posts += 1
    if (row.publishedAt) {
      const day = new Date(row.publishedAt).toISOString().slice(0, 10)
      const d = daily.get(day) || { views: 0, likes: 0 }
      d.views += row.views
      d.likes += row.likes
      daily.set(day, d)
    }
    if (!result.lastSyncedAt || (row.syncedAt && row.syncedAt.toISOString() > result.lastSyncedAt)) {
      result.lastSyncedAt = row.syncedAt?.toISOString()
    }
  }

  result.daily = [...daily.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, v]) => ({ date, ...v }))

  const sorted = rows.sort((a, b) => {
    if (query.sort === "recent") return +new Date(b.publishedAt || 0) - +new Date(a.publishedAt || 0)
    return (b[query.sort] as number) - (a[query.sort] as number)
  })
  result.items = sorted.slice(0, 60).map((row) => ({
    id: String(row._id),
    platform: row.platform,
    accountId: row.accountId,
    accountName: row.accountName,
    externalId: row.externalId,
    title: row.title,
    type: row.type,
    thumbnailUrl: row.thumbnailUrl,
    permalink: row.permalink,
    publishedAt: row.publishedAt ? new Date(row.publishedAt).toISOString() : undefined,
    views: row.views,
    likes: row.likes,
    comments: row.comments,
    shares: row.shares,
    saves: row.saves,
    reach: row.reach,
    revenue: row.revenue,
    revenueSource: row.revenueSource,
  }))

  const messageFilter: Record<string, unknown> = { ...scope, createdAt: { $gte: from, $lte: to } }
  const grouped = await MessageLogModel.aggregate<{ _id: { platform: string; status: string }; n: number }>([
    { $match: messageFilter },
    { $group: { _id: { platform: "$platform", status: "$status" }, n: { $sum: 1 } } },
  ])
  for (const g of grouped) {
    const m = result.messages
    // delivered/read messages were also "sent", so every non-failed status counts toward sent
    if (g._id.status === "failed") m.failed += g.n
    else m.sent += g.n
    if (g._id.status === "delivered") m.delivered += g.n
    if (g._id.status === "read") {
      m.read += g.n
      m.delivered += g.n
    }
    if (g._id.status !== "failed") m.byPlatform[g._id.platform] = (m.byPlatform[g._id.platform] || 0) + g.n
  }
  return result
}
