/** lib/trending-client.ts — trend types and regions shared by the server (lib/trending.ts) and the Trending page. */
import type { PlatformId } from "@/lib/platforms"

export type TrendItem = {
  id: string
  platform: PlatformId
  kind: "video" | "search" | "hashtag" | "news" | "topic" | "event"
  title: string
  subtitle?: string
  metric?: string
  thumbnail?: string
  url?: string
  tags?: string[]
  source: "youtube" | "google-trends" | "google-news" | "wikipedia" | "festivals" | "ai"
}

export type TrendResult = {
  platform: PlatformId
  region: string
  /** Human-readable place the trends are for, e.g. "Hyderabad, Telangana, India". */
  place: string
  /** Number of days of data requested. */
  days: number
  items: TrendItem[]
  notes: string[]
  fetchedAt: string
}

export type GeneratedContent = {
  caption: string
  hashtags: string[]
  hook: string
  title: string
  script: string
  ideas: string[]
}

export const REGIONS: { code: string; label: string }[] = [
  { code: "IN", label: "India" },
  { code: "US", label: "United States" },
  { code: "GB", label: "United Kingdom" },
  { code: "AE", label: "UAE" },
  { code: "SG", label: "Singapore" },
  { code: "AU", label: "Australia" },
  { code: "CA", label: "Canada" },
  { code: "AR", label: "Argentina" },
  { code: "AT", label: "Austria" },
  { code: "BD", label: "Bangladesh" },
  { code: "BE", label: "Belgium" },
  { code: "BR", label: "Brazil" },
  { code: "CH", label: "Switzerland" },
  { code: "CL", label: "Chile" },
  { code: "CO", label: "Colombia" },
  { code: "CZ", label: "Czechia" },
  { code: "DE", label: "Germany" },
  { code: "DK", label: "Denmark" },
  { code: "EG", label: "Egypt" },
  { code: "ES", label: "Spain" },
  { code: "FI", label: "Finland" },
  { code: "FR", label: "France" },
  { code: "GR", label: "Greece" },
  { code: "HK", label: "Hong Kong" },
  { code: "HU", label: "Hungary" },
  { code: "ID", label: "Indonesia" },
  { code: "IE", label: "Ireland" },
  { code: "IL", label: "Israel" },
  { code: "IT", label: "Italy" },
  { code: "JP", label: "Japan" },
  { code: "KE", label: "Kenya" },
  { code: "KR", label: "South Korea" },
  { code: "LK", label: "Sri Lanka" },
  { code: "MX", label: "Mexico" },
  { code: "MY", label: "Malaysia" },
  { code: "NG", label: "Nigeria" },
  { code: "NL", label: "Netherlands" },
  { code: "NO", label: "Norway" },
  { code: "NP", label: "Nepal" },
  { code: "NZ", label: "New Zealand" },
  { code: "PE", label: "Peru" },
  { code: "PH", label: "Philippines" },
  { code: "PK", label: "Pakistan" },
  { code: "PL", label: "Poland" },
  { code: "PT", label: "Portugal" },
  { code: "QA", label: "Qatar" },
  { code: "RO", label: "Romania" },
  { code: "RU", label: "Russia" },
  { code: "SA", label: "Saudi Arabia" },
  { code: "SE", label: "Sweden" },
  { code: "TH", label: "Thailand" },
  { code: "TR", label: "Turkey" },
  { code: "TW", label: "Taiwan" },
  { code: "UA", label: "Ukraine" },
  { code: "VN", label: "Vietnam" },
  { code: "ZA", label: "South Africa" },
]

export const SOURCE_LABELS: Record<TrendItem["source"], string> = {
  youtube: "YouTube chart",
  "google-trends": "Google Trends",
  "google-news": "Google News",
  wikipedia: "Wikipedia",
  festivals: "Festivals",
  ai: "AI suggestion",
}

export const PERIODS = [
  { days: 1, label: "Today" },
  { days: 7, label: "Last 7 days" },
  { days: 14, label: "Last 14 days" },
  { days: 30, label: "Last 30 days" },
]
