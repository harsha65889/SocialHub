"use client"

import { ArrowRight, BarChart3, Eye, Flame, Heart, Link2, MessageSquareHeart, Send } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"
import { useAccounts } from "@/components/AccountPicker"
import { Card, Notice, PlatformBadge, SectionTitle } from "@/components/ui"
import type { InsightsData } from "@/lib/insights-client"
import { PLATFORM_LIST } from "@/lib/platforms"
import { api, compactNumber, money } from "@/lib/utils"

const ACTIONS = [
  { href: "/messages", icon: MessageSquareHeart, title: "Send wishes", text: "Birthday wishes, event invites and party welcomes to many people at once.", color: "#e1306c" },
  { href: "/publish", icon: Send, title: "Create a post", text: "Upload a photo or video and publish it to Instagram, Facebook, WhatsApp and YouTube.", color: "#6d4aff" },
  { href: "/trending", icon: Flame, title: "Ride a trend", text: "See what's trending and let AI write a post around it.", color: "#ff6b4a" },
  { href: "/insights", icon: BarChart3, title: "Check results", text: "Views, likes, reach and revenue for everything you've published.", color: "#12b886" },
]

export default function HomePage() {
  const { accounts, database } = useAccounts()
  const [insights, setInsights] = useState<InsightsData | null>(null)

  useEffect(() => {
    api<InsightsData>("/api/insights").then(setInsights).catch(() => undefined)
  }, [])

  return (
    <>
      <section className="relative mb-8 overflow-hidden rounded-3xl bg-gradient-to-br from-ink via-ink-2 to-[#3b2a9a] p-7 text-white sm:p-10">
        <div className="absolute -right-10 -top-10 size-56 rounded-full bg-brand/40 blur-3xl" />
        <div className="absolute -bottom-16 right-24 size-48 rounded-full bg-coral/30 blur-3xl" />
        <div className="relative max-w-2xl">
          <p className="mb-2 text-sm font-semibold text-[#b9a6ff]">Your social media, in your hands</p>
          <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Post, greet and grow — without an agency.</h1>
          <p className="mt-3 text-white/70">
            One place to wish your people, publish content, follow trends and see what's working on Instagram, Facebook, WhatsApp and YouTube.
          </p>
        </div>
      </section>

      {!database && (
        <div className="mb-6">
          <Notice tone="error">
            Database not connected. Copy <b>.env.example</b> to <b>.env.local</b>, set <b>MONGODB_URI</b>, and restart the server.
          </Notice>
        </div>
      )}
      {accounts && accounts.length === 0 && (
        <div className="mb-6">
          <Notice tone="info">
            <span className="inline-flex flex-wrap items-center gap-2">
              <Link2 className="size-4" /> Start by connecting an account.
              <Link href="/accounts" className="font-semibold underline">
                Go to Accounts
              </Link>
            </span>
          </Notice>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {ACTIONS.map(({ href, icon: Icon, title, text, color }) => (
          <Link key={href} href={href} className="group">
            <Card className="h-full transition group-hover:-translate-y-1 group-hover:shadow-lg">
              <div className="mb-4 grid size-11 place-items-center rounded-xl text-white" style={{ background: color }}>
                <Icon className="size-5" />
              </div>
              <p className="font-bold">{title}</p>
              <p className="mt-1 text-sm text-muted">{text}</p>
              <p className="mt-4 inline-flex items-center gap-1 text-sm font-semibold" style={{ color }}>
                Open <ArrowRight className="size-4 transition group-hover:translate-x-1" />
              </p>
            </Card>
          </Link>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <SectionTitle>Last 33 days</SectionTitle>
          {insights && insights.totals.posts > 0 ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                { icon: Eye, label: "Views", value: compactNumber(insights.totals.views) },
                { icon: Heart, label: "Likes", value: compactNumber(insights.totals.likes) },
                { icon: BarChart3, label: "Posts", value: String(insights.totals.posts) },
                { icon: Send, label: "Revenue", value: money(insights.totals.revenue) },
              ].map(({ icon: Icon, label, value }) => (
                <div key={label}>
                  <Icon className="mb-1 size-4 text-brand" />
                  <p className="text-2xl font-bold">{value}</p>
                  <p className="text-xs text-muted">{label}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">
              No synced content yet. Open{" "}
              <Link href="/insights" className="font-semibold text-brand underline">
                Insights
              </Link>{" "}
              and press <b>Sync from platforms</b>.
            </p>
          )}
        </Card>

        <Card>
          <SectionTitle>Connected</SectionTitle>
          <div className="space-y-2">
            {PLATFORM_LIST.map((p) => {
              const n = accounts?.filter((a) => a.platform === p.id).length ?? 0
              return (
                <div key={p.id} className="flex items-center justify-between">
                  <PlatformBadge platform={p.id} />
                  <span className={n ? "text-sm font-semibold text-mint" : "text-sm text-muted"}>{n ? `${n} connected` : "not connected"}</span>
                </div>
              )
            })}
          </div>
        </Card>
      </div>
    </>
  )
}
