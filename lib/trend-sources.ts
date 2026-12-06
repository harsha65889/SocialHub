/**
 * lib/trend-sources.ts — free trend sources that cover several days:
 *
 *  Google News      local headlines for the last N days (public RSS, no key)
 *  Wikipedia        most-read pages per day, summed over N days, in the state's language (Wikimedia API, no key)
 *  Festivals        Google's public Indian holiday calendar (iCal, no key)
 *  Snapshots        Google Trends' free feed only shows "today", so each read is saved per day in MongoDB and
 *                   merged to show a week. Run /api/cron/trends-snapshot daily so the history keeps growing.
 */
import { connectMongoDB } from "@/lib/mongodb"
import { INDIA_STATES } from "@/lib/india-locations"
import type { PlatformId } from "@/lib/platforms"
import type { TrendItem } from "@/lib/trending-client"
import { TrendSnapshotModel } from "@/models"

const UA = "Mozilla/5.0 (compatible; SocialHub/1.0)"

function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10)

/* ───────────────────────── Google News ───────────────────────── */

function xmlText(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))
  if (!m) return ""
  return m[1]
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()
}

export async function fetchLocalNews(place: string, platform: PlatformId, days: number, country = "IN"): Promise<TrendItem[]> {
  const res = await fetch(
    `https://news.google.com/rss/search?q=${encodeURIComponent(`${place} when:${days}d`)}&hl=en-${country}&gl=${country}&ceid=${country}:en`,
    { cache: "no-store", headers: { "User-Agent": UA } }
  )
  if (!res.ok) throw new Error(`Google News ${res.status}`)
  const xml = await res.text()
  const limit = days >= 7 ? 40 : 15
  return xml
    .split("<item>")
    .slice(1, limit + 1)
    .map((block, index) => {
      const full = xmlText(block, "title")
      const dash = full.lastIndexOf(" - ")
      const published = xmlText(block, "pubDate")
      return {
        id: `gn-${place}-${days}-${index}`,
        platform,
        kind: "news" as const,
        title: dash > 0 ? full.slice(0, dash) : full,
        subtitle: dash > 0 ? full.slice(dash + 3) : undefined,
        metric: published ? new Date(published).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : undefined,
        url: xmlText(block, "link") || undefined,
        tags: [],
        source: "google-news" as const,
      }
    })
}

/* ───────────────────────── Wikipedia most-read ───────────────────────── */

const HINDI_STATES = ["IN-DL", "IN-UP", "IN-BR", "IN-RJ", "IN-MP", "IN-HR", "IN-CT", "IN-JH", "IN-UT", "IN-HP", "IN-CH"]
const WIKI_LANG: Record<string, string> = {
  "IN-TG": "te", "IN-AP": "te", "IN-TN": "ta", "IN-KA": "kn", "IN-KL": "ml", "IN-MH": "mr", "IN-WB": "bn", "IN-GJ": "gu", "IN-PB": "pa", "IN-OR": "or", "IN-AS": "as",
  ...Object.fromEntries(HINDI_STATES.map((c) => [c, "hi"])),
}
const WIKI_SKIP = /^(Main_Page|Special:|Wikipedia:|Portal:|File:|Help:|Category:|Template:|Talk:|User:|-$)/i

export async function fetchWikipediaTop(stateCode: string | undefined, platform: PlatformId, days: number): Promise<TrendItem[]> {
  const lang = (stateCode && WIKI_LANG[stateCode]) || "en"
  const span = Math.min(Math.max(days, 1), 14)
  const dates = Array.from({ length: span }, (_, i) => new Date(Date.now() - (i + 1) * 86_400_000))
  const totals = new Map<string, number>()
  await Promise.all(
    dates.map(async (d) => {
      const [y, m, dd] = [d.getUTCFullYear(), String(d.getUTCMonth() + 1).padStart(2, "0"), String(d.getUTCDate()).padStart(2, "0")]
      try {
        const res = await fetch(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top/${lang}.wikipedia/all-access/${y}/${m}/${dd}`, {
          cache: "no-store",
          headers: { "User-Agent": UA },
        })
        if (!res.ok) return
        const json = (await res.json()) as { items?: { articles?: { article: string; views: number }[] }[] }
        for (const a of json.items?.[0]?.articles || []) {
          if (WIKI_SKIP.test(a.article)) continue
          totals.set(a.article, (totals.get(a.article) || 0) + a.views)
        }
      } catch {
        // a missing day is skipped
      }
    })
  )
  if (totals.size === 0) throw new Error("Wikipedia returned no data")
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([article, views], index) => ({
      id: `wiki-${lang}-${span}-${index}`,
      platform,
      kind: "topic" as const,
      title: decodeURIComponent(article).replace(/_/g, " "),
      subtitle: `Most-read on ${lang}.wikipedia.org`,
      metric: `${compact(views)} views in ${span}d`,
      url: `https://${lang}.wikipedia.org/wiki/${article}`,
      tags: [],
      source: "wikipedia" as const,
    }))
}

/* ───────────────────────── Festivals ───────────────────────── */

export async function fetchFestivals(platform: PlatformId, days: number): Promise<TrendItem[]> {
  const res = await fetch("https://calendar.google.com/calendar/ical/en.indian%23holiday%40group.v.calendar.google.com/public/basic.ics", {
    cache: "no-store",
    headers: { "User-Agent": UA },
  })
  if (!res.ok) throw new Error(`Holiday calendar ${res.status}`)
  const text = await res.text()
  const from = Date.now() - days * 86_400_000
  const to = Date.now() + 30 * 86_400_000
  const out: TrendItem[] = []
  for (const block of text.split("BEGIN:VEVENT").slice(1)) {
    const start = block.match(/DTSTART(?:;VALUE=DATE)?:(\d{8})/)?.[1]
    const name = block.match(/SUMMARY:(.+)/)?.[1]?.trim()
    if (!start || !name) continue
    const date = new Date(`${start.slice(0, 4)}-${start.slice(4, 6)}-${start.slice(6, 8)}T00:00:00+05:30`)
    if (date.getTime() < from || date.getTime() > to) continue
    const diff = Math.round((date.getTime() - Date.now()) / 86_400_000)
    out.push({
      id: `fest-${start}-${name}`,
      platform,
      kind: "event",
      title: name,
      subtitle: date.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" }),
      metric: diff > 0 ? `in ${diff} day${diff === 1 ? "" : "s"}` : diff === 0 ? "today" : `${-diff} day${diff === -1 ? "" : "s"} ago`,
      tags: [`#${name.replace(/[^A-Za-z0-9]/g, "")}`],
      source: "festivals",
    })
  }
  return out.sort((a, b) => a.subtitle!.localeCompare(b.subtitle!)).sort((a, b) => Number(a.metric!.includes("ago")) - Number(b.metric!.includes("ago")))
}

/* ───────────────────────── Google Trends history (snapshots) ───────────────────────── */

export async function saveSnapshot(geo: string, items: TrendItem[]) {
  if (!items.length || !(await connectMongoDB())) return
  await TrendSnapshotModel.findOneAndUpdate(
    { geo, day: dayKey(new Date()) },
    {
      $set: {
        items: items.map((i) => ({ title: i.title, subtitle: i.subtitle, metric: i.metric, url: i.url, thumbnail: i.thumbnail })),
        fetchedAt: new Date(),
      },
    },
    { upsert: true }
  ).catch(() => undefined)
}

/** Merges the saved daily snapshots: topics that kept trending rank higher. Returns [] when nothing is saved yet. */
export async function trendsFromSnapshots(geo: string, platform: PlatformId, days: number): Promise<{ items: TrendItem[]; daysCovered: number }> {
  if (!(await connectMongoDB())) return { items: [], daysCovered: 0 }
  const since = dayKey(new Date(Date.now() - (days - 1) * 86_400_000))
  const snaps = await TrendSnapshotModel.find({ geo, day: { $gte: since } }).sort({ day: -1 }).lean()
  const merged = new Map<string, { count: number; item: ITrendRow; latest: string }>()
  for (const snap of snaps) {
    for (const item of snap.items) {
      const key = item.title.toLowerCase()
      const cur = merged.get(key)
      if (cur) cur.count += 1
      else merged.set(key, { count: 1, item, latest: snap.day })
    }
  }
  const items = [...merged.values()]
    .sort((a, b) => b.count - a.count || b.latest.localeCompare(a.latest))
    .slice(0, 40)
    .map(({ count, item }, index) => ({
      id: `gt-${geo}-${days}-${index}`,
      platform,
      kind: "search" as const,
      title: item.title,
      subtitle: item.subtitle,
      metric: `trended ${count} of ${snaps.length} day${snaps.length === 1 ? "" : "s"}${item.metric ? ` · ${item.metric}` : ""}`,
      thumbnail: item.thumbnail,
      url: item.url,
      tags: [],
      source: "google-trends" as const,
    }))
  return { items, daysCovered: snaps.length }
}

type ITrendRow = { title: string; subtitle?: string; metric?: string; url?: string; thumbnail?: string }

/** Every geo the daily snapshot job covers: India and each state. */
export const SNAPSHOT_GEOS = ["IN", ...INDIA_STATES.map((s) => s.code)]
