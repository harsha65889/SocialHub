"use client"

import { BarChart3, Eye, ExternalLink, Heart, MessageCircle, RefreshCw, Share2, Users, Wallet } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Button, Card, EmptyState, Notice, PageHeader, PlatformBadge, PlatformIcon, SectionTitle } from "@/components/ui"
import { INSIGHT_PLATFORMS, INSIGHTS_WINDOW, insightsRange, type InsightsData } from "@/lib/insights-client"
import { PLATFORM_LIST, PLATFORMS, type PlatformId } from "@/lib/platforms"
import { api, cn, compactNumber, money, timeAgo } from "@/lib/utils"

type SyncResponse = { results: { accountName: string; count: number; error?: string }[] }

function Kpi({ icon: Icon, label, value, tone }: { icon: typeof Eye; label: string; value: string; tone: string }) {
  return (
    <Card className="!p-4">
      <div className="mb-2 grid size-9 place-items-center rounded-xl" style={{ background: `${tone}1a`, color: tone }}>
        <Icon className="size-[18px]" />
      </div>
      <p className="text-2xl font-bold tracking-tight">{value}</p>
      <p className="text-xs font-medium text-muted">{label}</p>
    </Card>
  )
}

function DailyChart({ data }: { data: InsightsData["daily"] }) {
  if (data.length === 0) return <p className="py-10 text-center text-sm text-muted">No posts in this period.</p>
  const W = 640
  const H = 180
  const pad = { l: 8, r: 8, t: 12, b: 22 }
  const max = Math.max(...data.map((d) => d.views), 1)
  const slot = (W - pad.l - pad.r) / data.length
  const bar = Math.min(28, slot * 0.7)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Views by publish date">
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <line key={f} x1={pad.l} x2={W - pad.r} y1={H - pad.b - (H - pad.t - pad.b) * f} y2={H - pad.b - (H - pad.t - pad.b) * f} stroke="#e5e3f2" strokeDasharray="3 4" />
      ))}
      {data.map((d, i) => {
        const h = ((H - pad.t - pad.b) * d.views) / max
        const x = pad.l + slot * i + (slot - bar) / 2
        return (
          <g key={d.date}>
            <rect x={x} y={H - pad.b - h} width={bar} height={Math.max(h, 1)} rx={5} fill="#6d4aff">
              <title>{`${d.date}: ${d.views.toLocaleString()} views`}</title>
            </rect>
            {(data.length <= 10 || i % Math.ceil(data.length / 8) === 0) && (
              <text x={x + bar / 2} y={H - 6} textAnchor="middle" fontSize="10" fill="#6b6889">
                {d.date.slice(5)}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

export default function InsightsPage() {
  const [platforms, setPlatforms] = useState<PlatformId[]>(INSIGHT_PLATFORMS)
  const range = insightsRange()
  const fmt = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })
  const [sort, setSort] = useState("views")
  const [data, setData] = useState<InsightsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setData(await api<InsightsData>(`/api/insights?sort=${sort}&platforms=${platforms.join(",")}`))
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [sort, platforms])

  useEffect(() => {
    load()
  }, [load])

  const sync = async () => {
    setSyncing(true)
    try {
      const r = await api<SyncResponse>("/api/insights", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })
      const failed = r.results.filter((x) => x.error)
      if (r.results.length === 0) toast.info("Connect an account first")
      else if (failed.length === 0) toast.success(`Synced ${r.results.reduce((n, x) => n + x.count, 0)} posts`)
      else toast.warning(`${failed[0].accountName}: ${failed[0].error}`)
      await load()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSyncing(false)
    }
  }

  const t = data?.totals
  const revenueEstimated = data?.items.some((i) => i.revenueSource === "estimated")

  return (
    <>
      <PageHeader
        title="Insights"
        subtitle="Views, likes, reach and revenue for everything you've published across your social media."
        actions={
          <Button onClick={sync} loading={syncing}>
            <RefreshCw className="size-4" /> Sync from platforms
          </Button>
        }
      />

      <p className="mb-3 text-sm font-semibold text-muted">
        {fmt(range.from)} – {fmt(range.to)} · last {INSIGHTS_WINDOW.daysBack} days
      </p>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {PLATFORM_LIST.filter((p) => INSIGHT_PLATFORMS.includes(p.id)).map((p) => {
          const on = platforms.includes(p.id)
          return (
            <button
              key={p.id}
              aria-pressed={on}
              onClick={() => setPlatforms(on ? (platforms.length > 1 ? platforms.filter((x) => x !== p.id) : platforms) : [...platforms, p.id])}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold",
                on ? "border-transparent text-white" : "border-line bg-white hover:bg-brand-50"
              )}
              style={on ? { background: p.color } : undefined}
            >
              <PlatformIcon platform={p.id} className={cn("size-4", on && "!text-white")} />
              {p.name}
            </button>
          )
        })}
        <select className="field !w-auto" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="views">Top by views</option>
          <option value="likes">Top by likes</option>
          <option value="reach">Top by reach</option>
          <option value="revenue">Top by revenue</option>
          <option value="recent">Most recent</option>
        </select>
      </div>

      {data && !data.databaseOnline && (
        <div className="mb-4">
          <Notice tone="error">The database is not reachable. Set MONGODB_URI in .env.local and restart.</Notice>
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton h-28" />
          ))}
        </div>
      ) : t && t.posts === 0 ? (
        <EmptyState icon={BarChart3} title="No content synced yet">
          Connect an account, then press <b>Sync from platforms</b> to bring in your posts, videos and their numbers.
        </EmptyState>
      ) : (
        t &&
        data && (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
              <Kpi icon={Eye} label="Views" value={compactNumber(t.views)} tone="#6d4aff" />
              <Kpi icon={Users} label="Reach" value={compactNumber(t.reach)} tone="#0ea5e9" />
              <Kpi icon={Heart} label="Likes" value={compactNumber(t.likes)} tone="#e1306c" />
              <Kpi icon={MessageCircle} label="Comments" value={compactNumber(t.comments)} tone="#f59e0b" />
              <Kpi icon={Share2} label="Shares + saves" value={compactNumber(t.shares + t.saves)} tone="#12b886" />
              <Kpi icon={Wallet} label={revenueEstimated ? "Revenue (est.)" : "Revenue"} value={money(t.revenue)} tone="#16132b" />
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
              <Card>
                <SectionTitle hint="Total views of content published on each day">Views by publish date</SectionTitle>
                <DailyChart data={data.daily} />
              </Card>
              <Card>
                <SectionTitle>By platform</SectionTitle>
                <div className="space-y-3">
                  {Object.entries(data.byPlatform).map(([id, v]) => {
                    const pct = t.views ? Math.round((v.views / t.views) * 100) : 0
                    return (
                      <div key={id}>
                        <div className="mb-1 flex items-center justify-between text-sm">
                          <PlatformBadge platform={id as PlatformId} />
                          <span className="font-semibold">{compactNumber(v.views)}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-canvas">
                          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: PLATFORMS[id as PlatformId].color }} />
                        </div>
                        <p className="mt-1 text-[11px] text-muted">
                          {v.posts} posts · {compactNumber(v.likes)} likes · {money(v.revenue)}
                        </p>
                      </div>
                    )
                  })}
                </div>
              </Card>
            </div>

            <div className="mt-6">
              <SectionTitle hint={data.lastSyncedAt ? `Last synced ${timeAgo(data.lastSyncedAt)}` : undefined}>Your content</SectionTitle>
              <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-sm">
                    <thead className="bg-canvas text-left text-xs uppercase tracking-wide text-muted">
                      <tr>
                        <th className="px-4 py-3">Content</th>
                        <th className="px-3 py-3 text-right">Views</th>
                        <th className="px-3 py-3 text-right">Reach</th>
                        <th className="px-3 py-3 text-right">Likes</th>
                        <th className="px-3 py-3 text-right">Comments</th>
                        <th className="px-3 py-3 text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {data.items.map((i) => (
                        <tr key={i.id} className="hover:bg-brand-50/40">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              {i.thumbnailUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={i.thumbnailUrl} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
                              ) : (
                                <div className="size-12 shrink-0 rounded-lg bg-canvas" />
                              )}
                              <div className="min-w-0">
                                <p className="line-clamp-1 max-w-xs font-semibold">{i.title}</p>
                                <div className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                                  <PlatformBadge platform={i.platform} className="!px-2 !py-0.5 !text-[10px]" />
                                  <span>{timeAgo(i.publishedAt)}</span>
                                  {i.permalink && (
                                    <a href={i.permalink} target="_blank" rel="noreferrer" aria-label="Open">
                                      <ExternalLink className="size-3 hover:text-brand" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right font-semibold">{compactNumber(i.views)}</td>
                          <td className="px-3 py-3 text-right">{compactNumber(i.reach)}</td>
                          <td className="px-3 py-3 text-right">{compactNumber(i.likes)}</td>
                          <td className="px-3 py-3 text-right">{compactNumber(i.comments)}</td>
                          <td className="px-3 py-3 text-right" title={i.revenueSource}>
                            {i.revenueSource === "unavailable" ? <span className="text-muted">—</span> : money(i.revenue)}
                            {i.revenueSource === "estimated" && <span className="ml-1 text-[10px] text-muted">est.</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <p className="mt-2 text-xs text-muted">
                Revenue is only available for YouTube (reported by YouTube Analytics, or estimated from views when the monetary scope is missing). Instagram and
                Facebook do not expose revenue through their APIs.
              </p>
            </div>
          </>
        )
      )}
    </>
  )
}
