/** lib/insights-client.ts — insight types shared by the server and the Insights page. */
import type { PlatformId } from "@/lib/platforms"
import type { IContentItem } from "@/models"

export type InsightsQuery = { platforms?: PlatformId[]; sort: "views" | "likes" | "reach" | "revenue" | "recent" }

export type InsightsData = {
  totals: { views: number; likes: number; comments: number; shares: number; saves: number; reach: number; revenue: number; posts: number }
  byPlatform: Record<string, { views: number; likes: number; comments: number; reach: number; revenue: number; posts: number }>
  daily: { date: string; views: number; likes: number }[]
  items: (Omit<IContentItem, "publishedAt" | "syncedAt"> & { id: string; publishedAt?: string })[]
  messages: { sent: number; delivered: number; read: number; failed: number; byPlatform: Record<string, number> }
  lastSyncedAt?: string
  databaseOnline: boolean
}


/** Platforms shown on the Insights page (WhatsApp has no public posts). */
export const INSIGHT_PLATFORMS: PlatformId[] = ["instagram", "facebook", "youtube"]

/**
 * The reporting window: from 33 days ago up to today. On 5 Dec this is 2 Nov – 5 Dec. Older content is left out.
 */
export const INSIGHTS_WINDOW = { daysBack: 33 }

export function insightsRange(now = new Date()): { from: Date; to: Date } {
  const to = new Date(now)
  to.setHours(23, 59, 59, 999)
  const from = new Date(now)
  from.setDate(from.getDate() - INSIGHTS_WINDOW.daysBack)
  from.setHours(0, 0, 0, 0)
  return { from, to }
}
