/**
 * lib/trending.ts — what is trending, per platform.
 *
 *  YouTube   → real "most popular" chart (YouTube Data API, needs YOUTUBE_API_KEY)
 *  Others    → Google Trends daily trending searches (public feed, no key) — Instagram, Facebook and
 *              WhatsApp have no public trending API — plus AI-suggested hashtags/formats for that platform.
 * Every item says where it came from, so nothing AI-written is passed off as live platform data.
 */
import { aiConfigured, callAI, parseAIJson } from "@/lib/ai"
import type { PlatformId } from "@/lib/platforms"
import { findState } from "@/lib/india-locations"
import { getYouTubeApiKey } from "@/lib/youtube-projects"
import { fetchFestivals, fetchLocalNews, fetchWikipediaTop, saveSnapshot, trendsFromSnapshots } from "@/lib/trend-sources"
import { REGIONS, type GeneratedContent, type TrendItem, type TrendResult } from "@/lib/trending-client"

function compact(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim()
}

function pick(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))
  return m ? decodeXml(m[1]) : ""
}

async function fetchYouTubeTrending(region: string, platform: PlatformId): Promise<TrendItem[]> {
  const key = await getYouTubeApiKey()
  if (!key) throw new Error("YOUTUBE_API_KEY is not set")
  const url =
    "https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics" +
    `&chart=mostPopular&maxResults=24&regionCode=${encodeURIComponent(region)}&key=${encodeURIComponent(key)}`
  const res = await fetch(url, { cache: "no-store" })
  if (!res.ok) throw new Error(`YouTube API ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const json = (await res.json()) as {
    items?: {
      id: string
      snippet: { title: string; channelTitle: string; tags?: string[]; thumbnails?: Record<string, { url: string }> }
      statistics?: { viewCount?: string }
    }[]
  }
  return (json.items || []).map((v) => ({
    id: `yt-${v.id}`,
    platform,
    kind: "video" as const,
    title: v.snippet.title,
    subtitle: v.snippet.channelTitle,
    metric: v.statistics?.viewCount ? `${compact(Number(v.statistics.viewCount))} views` : undefined,
    thumbnail: v.snippet.thumbnails?.medium?.url || v.snippet.thumbnails?.default?.url,
    url: `https://www.youtube.com/watch?v=${v.id}`,
    tags: (v.snippet.tags || []).slice(0, 6),
    source: "youtube" as const,
  }))
}

/**
 * Free fallback when there is no (valid) YouTube API key: public Piped instances serve YouTube's
 * trending list without a key. Public instances come and go, so several are tried in turn;
 * set PIPED_API_URLS (comma-separated) to use your own.
 */
const DEFAULT_PIPED = ["https://api.piped.private.coffee", "https://pipedapi.kavin.rocks"]

async function fetchYouTubeTrendingFree(region: string, platform: PlatformId): Promise<TrendItem[]> {
  const bases = (process.env.PIPED_API_URLS || "").split(",").map((u) => u.trim().replace(/\/+$/, "")).filter(Boolean)
  let lastError = "no free YouTube feed answered"
  for (const base of bases.length ? bases : DEFAULT_PIPED) {
    try {
      const res = await fetch(`${base}/trending?region=${encodeURIComponent(region)}`, {
        cache: "no-store",
        headers: { "User-Agent": "Mozilla/5.0 (compatible; SocialHub/1.0)" },
        signal: AbortSignal.timeout(12_000),
      })
      if (!res.ok) throw new Error(`${res.status}`)
      const list = (await res.json()) as {
        url?: string
        type?: string
        title?: string
        thumbnail?: string
        uploaderName?: string
        views?: number
      }[]
      const items = list
        .filter((v) => (!v.type || v.type === "stream") && v.url?.includes("v="))
        .map((v, i) => {
          const id = v.url!.split("v=")[1].split("&")[0]
          return {
            id: `ytf-${id}`,
            platform,
            kind: "video" as const,
            title: v.title || "",
            subtitle: v.uploaderName,
            metric: v.views && v.views > 0 ? `${compact(v.views)} views` : undefined,
            thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
            url: `https://www.youtube.com/watch?v=${id}`,
            tags: [],
            source: "youtube" as const,
          }
        })
      if (items.length) return items
      lastError = `${base} returned no videos`
    } catch (error) {
      lastError = `${base}: ${(error as Error).message}`
    }
  }
  throw new Error(lastError)
}

/** Official YouTube Data API when a key works; otherwise the free public feed. */
async function fetchYouTubeChart(region: string, platform: PlatformId): Promise<{ items: TrendItem[]; note?: string }> {
  let reason = ""
  if (await getYouTubeApiKey()) {
    try {
      return { items: await fetchYouTubeTrending(region, platform) }
    } catch (error) {
      reason = /API key not valid|keyInvalid/i.test((error as Error).message) ? "The saved YouTube API key is not valid" : (error as Error).message.slice(0, 120)
    }
  } else reason = "No YouTube API key is saved"
  const items = await fetchYouTubeTrendingFree(region, platform)
  return { items, note: `${reason}, so the free public YouTube trending feed is used (it may be less reliable). Add a valid API key to a YouTube project on the Accounts page for the official chart.` }
}

/** Google Trends "Trending now" through the SerpAPI Google Trends API (needs SERPAPI_API_KEY). */
async function fetchGoogleTrendsApi(region: string, platform: PlatformId, days = 1): Promise<TrendItem[]> {
  const key = process.env.SERPAPI_API_KEY
  if (!key) throw new Error("SERPAPI_API_KEY is not set")
  // SerpAPI offers 4, 24, 48 or 168 (7 days) hours
  const hours = String(days >= 7 ? 168 : days >= 2 ? 48 : Number(process.env.GOOGLE_TRENDS_HOURS) || 24)
  const res = await fetch(
    `https://serpapi.com/search.json?engine=google_trends_trending_now&geo=${encodeURIComponent(region)}&hours=${hours}&api_key=${encodeURIComponent(key)}`,
    { cache: "no-store" }
  )
  if (!res.ok) throw new Error(`Google Trends API ${res.status}: ${(await res.text()).slice(0, 160)}`)
  const json = (await res.json()) as {
    error?: string
    trending_searches?: {
      query: string
      search_volume?: number
      increase_percentage?: number
      categories?: { name: string }[]
      trend_breakdown?: string[]
    }[]
  }
  if (json.error) throw new Error(`Google Trends API: ${json.error}`)
  return (json.trending_searches || []).slice(0, 25).map((t, index) => ({
    id: `gt-${region}-${index}-${t.query.toLowerCase().replace(/\W+/g, "-").slice(0, 40)}`,
    platform,
    kind: "search" as const,
    title: t.query,
    subtitle: t.categories?.map((c) => c.name).slice(0, 2).join(" · ") || undefined,
    metric: t.search_volume
      ? `${compact(t.search_volume)}+ searches${t.increase_percentage ? ` · +${compact(t.increase_percentage)}%` : ""}`
      : undefined,
    url: `https://trends.google.com/trends/explore?q=${encodeURIComponent(t.query)}&geo=${region}`,
    tags: (t.trend_breakdown || []).slice(0, 5),
    source: "google-trends" as const,
  }))
}

async function fetchGoogleTrends(region: string, platform: PlatformId, days = 1): Promise<TrendItem[]> {
  if (process.env.SERPAPI_API_KEY) {
    try {
      return await fetchGoogleTrendsApi(region, platform, days)
    } catch (error) {
      console.warn("[trending] Google Trends API failed, using the public feed:", (error as Error).message)
    }
  }
  return fetchGoogleTrendsFeed(region, platform)
}

export async function fetchGoogleTrendsFeed(region: string, platform: PlatformId): Promise<TrendItem[]> {
  const res = await fetch(`https://trends.google.com/trending/rss?geo=${encodeURIComponent(region)}`, {
    cache: "no-store",
    headers: { "User-Agent": "Mozilla/5.0 (compatible; SocialHub/1.0)" },
  })
  if (!res.ok) throw new Error(`Google Trends ${res.status}`)
  const xml = await res.text()
  const blocks = xml.split("<item>").slice(1)
  return blocks.slice(0, 25).map((block, index) => {
    const title = pick(block, "title")
    const news = [...block.matchAll(/<ht:news_item>([\s\S]*?)<\/ht:news_item>/g)].map((m) => ({
      title: pick(m[1], "ht:news_item_title"),
      url: pick(m[1], "ht:news_item_url"),
    }))
    const traffic = pick(block, "ht:approx_traffic")
    return {
      id: `gt-${region}-${index}-${title.toLowerCase().replace(/\W+/g, "-").slice(0, 40)}`,
      platform,
      kind: "search" as const,
      title,
      subtitle: news[0]?.title || undefined,
      metric: traffic ? `${traffic} searches` : undefined,
      thumbnail: pick(block, "ht:picture") || undefined,
      url: news[0]?.url || undefined,
      tags: [],
      source: "google-trends" as const,
    }
  })
}

async function aiHashtagIdeas(region: string, regionLabel: string): Promise<TrendItem[]> {
  const platform: PlatformId = "instagram"
  const platformName = "Instagram, Facebook, WhatsApp and YouTube"
  const raw = await callAI(
    `You are a social media trend analyst. List 10 content themes or hashtags that are commonly popular on ${platformName} for audiences in ${regionLabel} (${region}) right now. ` +
      `Mix evergreen formats and seasonal topics (today is ${new Date().toDateString()}). ` +
      `Return JSON: {"items":[{"title":"short theme name","hashtags":["#a","#b","#c"],"why":"one sentence on why it works"}]}`,
    { json: true, maxTokens: 1200, temperature: 0.7 }
  )
  const parsed = parseAIJson<{ items?: { title?: string; hashtags?: string[]; why?: string }[] }>(raw)
  return (parsed.items || []).slice(0, 10).map((item, index) => ({
    id: `ai-${platform}-${region}-${index}`,
    platform,
    kind: "hashtag" as const,
    title: String(item.title || "").slice(0, 120),
    subtitle: item.why,
    tags: (item.hashtags || []).slice(0, 6),
    source: "ai" as const,
  }))
}

export async function getTrending(
  region: string,
  where: { stateCode?: string; city?: string; days?: number } = {}
): Promise<TrendResult> {
  // Trends are not tied to one social media. `platform` on each item is only a label for the shared item type.
  const platform: PlatformId = "instagram"
  const days = Math.min(Math.max(Math.round(where.days || 7), 1), 30)
  const countryLabel = REGIONS.find((r) => r.code === region)?.label || region
  const state = region === "IN" ? findState(where.stateCode) : undefined
  const city = where.city?.trim() || ""
  const place = [city, state?.name, countryLabel].filter(Boolean).join(", ")
  // Google Trends has trending searches per country and (in India) per state; a city has no list of its own.
  const geo = state?.code || region
  const newsQuery = city ? `${city} ${state?.name || ""}`.trim() : state?.name || countryLabel
  const notes: string[] = []
  const items: TrendItem[] = []

  // every source runs at the same time; one failing never hides the others
  const [yt, gt, news, wiki, fest, ai] = await Promise.allSettled([
    fetchYouTubeChart(region, platform),
    fetchGoogleTrends(geo, platform, days),
    fetchLocalNews(newsQuery, platform, days, region),
    fetchWikipediaTop(state?.code, platform, days),
    region === "IN" ? fetchFestivals(platform, days) : Promise.resolve([] as TrendItem[]),
    aiConfigured() ? aiHashtagIdeas(region, place) : Promise.resolve([] as TrendItem[]),
  ])
  const take = (r: PromiseSettledResult<TrendItem[]>, label: string) => {
    if (r.status === "fulfilled") return r.value
    notes.push(`${label} is unavailable right now (${(r.reason as Error).message}).`)
    return [] as TrendItem[]
  }

  if (yt.status === "fulfilled") {
    items.push(...yt.value.items)
    if (yt.value.note) notes.push(yt.value.note)
    if (state || city) notes.push("The YouTube chart is available per country only. Local searches and news for your place are listed with it.")
  } else notes.push(`YouTube chart is unavailable (${(yt.reason as Error).message}). Showing other sources.`)

  // Google Trends: today's list, plus the saved daily snapshots for a multi-day view
  const todayTrends = take(gt, "Google Trends")
  if (todayTrends.length) await saveSnapshot(geo, todayTrends)
  if (days > 1 && !process.env.SERPAPI_API_KEY) {
    const history = await trendsFromSnapshots(geo, platform, days)
    items.push(...(history.items.length ? history.items : todayTrends))
    if (history.daysCovered < days) {
      notes.push(
        `Google Trends only publishes the current day, so SocialHub saves it daily. ${history.daysCovered} of ${days} days saved so far for ${state?.name || countryLabel} — run /api/cron/trends-snapshot daily (or add SERPAPI_API_KEY) for a full week. News and Wikipedia below already cover ${days} days.`
      )
    }
  } else items.push(...todayTrends)

  items.push(...take(news, "Google News"))
  items.push(...take(wiki, "Wikipedia"))
  items.push(...take(fest, "Festival calendar"))
  items.push(...take(ai, "AI hashtag ideas"))
  if (!aiConfigured()) notes.push("Add OPENAI_API_KEY to also get AI-suggested hashtags.")
  if (city) notes.push(`Google has no trending list for a single city, so ${city} shows ${state?.name || "state"}-level searches plus ${city} headlines.`)

  return { platform, region, place, days, items, notes, fetchedAt: new Date().toISOString() }
}

/* ───────────── AI: turn a chosen trend into ready-to-post content ───────────── */

export async function generateFromTrend(input: {
  /** The social media the post is for. Empty = a general post. */
  platforms: PlatformId[]
  trend: string
  context?: string
  tone: string
  language: string
  brand?: string
  /** Extra instructions typed by the user. */
  note?: string
  format: "image" | "video" | "text"
}): Promise<GeneratedContent> {
  const raw = await callAI(
    `You are a social media content creator. Create a ${input.format} post for ${input.platforms.length ? input.platforms.join(", ") : "social media"}${input.platforms.length > 1 ? " (one caption that works on all of them)" : ""} that rides this trend: "${input.trend}".\n` +
      (input.context ? `Context about the trend: ${input.context}\n` : "") +
      (input.brand ? `Brand / page: ${input.brand}\n` : "") +
      (input.note ? `Extra instructions from the user (follow them unless they ask for something harmful or untrue): ${input.note}\n` : "") +
      `Tone: ${input.tone}. Language: ${input.language}.\n` +
      `Rules: the post must be original, relevant to the trend, and must not invent facts about the trend. Caption under 220 words for Instagram/Facebook/WhatsApp; YouTube titles under 70 characters. ` +
      `Return JSON: {"title":"…","hook":"first line that stops the scroll","caption":"full caption without hashtags","hashtags":["#tag1","#tag2"],` +
      `"script":"${input.format === "video" ? "short scene-by-scene script (30-60 seconds)" : "visual description of the image or empty string"}","ideas":["2-3 alternative angles"]}`,
    { json: true, maxTokens: 1800, temperature: 0.85 }
  )
  const parsed = parseAIJson<Partial<GeneratedContent>>(raw)
  return {
    title: String(parsed.title || input.trend).slice(0, 100),
    hook: String(parsed.hook || ""),
    caption: String(parsed.caption || ""),
    hashtags: (parsed.hashtags || []).map((h) => String(h)).slice(0, 15),
    script: String(parsed.script || ""),
    ideas: (parsed.ideas || []).map((i) => String(i)).slice(0, 4),
  }
}

export async function generateWish(input: {
  category: string
  tone: string
  language: string
  details: string
}): Promise<string> {
  return (
    await callAI(
      `Write one short, warm ${input.category} message for a messaging app (WhatsApp/Instagram/Facebook). Tone: ${input.tone}. Language: ${input.language}.\n` +
        `Use the literal placeholder {name} where the recipient's name goes, and sign off with {sender}. ` +
        `Details: ${input.details || "none"}.\nReturn only the message text, max 70 words.`,
      { maxTokens: 400, temperature: 0.9 }
    )
  ).trim()
}
