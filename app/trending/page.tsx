"use client"

import { ArrowRight, ExternalLink, Flame, RefreshCw, Sparkles, TrendingUp, Wand2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Button, Card, EmptyState, Label, Notice, PageHeader, SectionTitle } from "@/components/ui"
import { AccountPicker, useAccounts } from "@/components/AccountPicker"
import { INDIA_STATES, findState } from "@/lib/india-locations"
import { PERIODS, REGIONS, SOURCE_LABELS, type GeneratedContent, type TrendItem, type TrendResult } from "@/lib/trending-client"
import { api, cn } from "@/lib/utils"

export default function TrendingPage() {
  const router = useRouter()
  const { accounts } = useAccounts()
  const [accountIds, setAccountIds] = useState<string[]>([])
  const [region, setRegion] = useState("IN")
  const [days, setDays] = useState(7)
  const [source, setSource] = useState<"all" | TrendItem["source"]>("all")
  const [stateCode, setStateCode] = useState("")
  const [city, setCity] = useState("")
  const [customCity, setCustomCity] = useState(false)
  const [data, setData] = useState<TrendResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [selected, setSelected] = useState<TrendItem | null>(null)

  const [tone, setTone] = useState("engaging")
  const [language, setLanguage] = useState("English")
  const [format, setFormat] = useState<"video" | "image" | "text">("video")
  const [brand, setBrand] = useState("")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [content, setContent] = useState<GeneratedContent | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    setSelected(null)
    setContent(null)
    try {
      setData(await api<TrendResult>(`/api/trending?region=${region}&days=${days}${stateCode ? `&state=${stateCode}` : ""}${city ? `&city=${encodeURIComponent(city)}` : ""}`))
    } catch (e) {
      setError((e as Error).message)
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [region, days, stateCode, city])

  useEffect(() => {
    load()
  }, [load])

  const shownItems = (data?.items ?? []).filter((i) => source === "all" || i.source === source)
  const sourceCounts = (data?.items ?? []).reduce<Record<string, number>>((m, i) => ({ ...m, [i.source]: (m[i.source] || 0) + 1 }), {})

  const generate = async () => {
    if (!selected) return
    setBusy(true)
    try {
      const r = await api<{ content: GeneratedContent }>("/api/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platforms: accounts?.filter((a) => accountIds.includes(a.id)).map((a) => a.platform) ?? [],
          trend: selected.title,
          context: [data?.place ? `Location: ${data.place}` : "", selected.subtitle, selected.tags?.join(" ")].filter(Boolean).join(" — "),
          tone,
          language,
          brand,
          note,
          format,
        }),
      })
      setContent(r.content)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const useInPost = () => {
    if (!content) return
    sessionStorage.setItem(
      "socialhub:draft",
      JSON.stringify({ title: content.title, caption: [content.hook, content.caption].filter(Boolean).join("\n\n"), hashtags: content.hashtags, accountIds })
    )
    router.push("/publish")
  }

  return (
    <>
      <PageHeader
        title="Trending now"
        subtitle="See what is trending, pick a topic, and let AI turn it into a caption, hashtags and a script you can publish."
        actions={
          <Button variant="secondary" onClick={load} loading={loading}>
            <RefreshCw className="size-4" /> Refresh
          </Button>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <select
          className="field !w-auto"
          value={region}
          onChange={(e) => {
            setRegion(e.target.value)
            setStateCode("")
            setCity("")
            setCustomCity(false)
          }}
          aria-label="Country"
        >
          {REGIONS.map((r) => (
            <option key={r.code} value={r.code}>
              {r.label}
            </option>
          ))}
        </select>
        <select className="field !w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period">
          {PERIODS.map((p) => (
            <option key={p.days} value={p.days}>
              {p.label}
            </option>
          ))}
        </select>
        {region === "IN" && (
          <>
            <select
              className="field !w-auto"
              value={stateCode}
              onChange={(e) => {
                setStateCode(e.target.value)
                setCity("")
                setCustomCity(false)
              }}
              aria-label="State"
            >
              <option value="">All India</option>
              {INDIA_STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </select>
            {stateCode && !customCity && (
              <select
                className="field !w-auto"
                value={city}
                onChange={(e) => {
                  if (e.target.value === "__other") {
                    setCustomCity(true)
                    setCity("")
                  } else setCity(e.target.value)
                }}
                aria-label="City"
              >
                <option value="">Whole state</option>
                {findState(stateCode)?.cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value="__other">Other city…</option>
              </select>
            )}
            {stateCode && customCity && (
              <input
                className="field !w-44"
                placeholder="Type a city, press Enter"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter") setCity((e.target as HTMLInputElement).value.trim())
                }}
                aria-label="City name"
              />
            )}
          </>
        )}
      </div>
      {data?.place && (
        <p className="mb-3 text-sm font-semibold text-muted">
          Showing trends for {data.place} · {PERIODS.find((p) => p.days === data.days)?.label.toLowerCase() ?? `${data.days} days`}
        </p>
      )}
      {data && Object.keys(sourceCounts).length > 1 && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {(["all", ...Object.keys(sourceCounts)] as const).map((k) => (
            <button
              key={k}
              onClick={() => setSource(k as typeof source)}
              className={cn("rounded-full px-3 py-1 text-xs font-semibold", source === k ? "bg-ink text-white" : "bg-white text-muted hover:text-ink")}
            >
              {k === "all" ? `All sources ${data.items.length}` : `${SOURCE_LABELS[k as TrendItem["source"]]} ${sourceCounts[k]}`}
            </button>
          ))}
        </div>
      )}

      {data?.notes.map((n) => (
        <div key={n} className="mb-2">
          <Notice tone="info">{n}</Notice>
        </div>
      ))}
      {error && <Notice tone="error">{error}</Notice>}

      <div className="mt-4 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div>
          {loading ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="skeleton h-28" />
              ))}
            </div>
          ) : !data || shownItems.length === 0 ? (
            <EmptyState icon={Flame} title="No trends loaded">
              Try another region or refresh.
            </EmptyState>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {shownItems.map((item, i) => {
                const on = selected?.id === item.id
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setSelected(item)
                      setContent(null)
                    }}
                    className={cn(
                      "flex gap-3 rounded-2xl border bg-white p-3 text-left shadow-card transition hover:-translate-y-0.5",
                      on ? "border-brand ring-2 ring-brand/20" : "border-line"
                    )}
                  >
                    {item.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.thumbnail} alt="" className="size-20 shrink-0 rounded-xl object-cover" />
                    ) : (
                      <div className="grid size-20 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand">
                        <TrendingUp className="size-7" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold text-brand">#{i + 1}</p>
                      <p className="line-clamp-2 text-sm font-semibold leading-snug">{item.title}</p>
                      {item.subtitle && <p className="mt-0.5 line-clamp-1 text-xs text-muted">{item.subtitle}</p>}
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
                        {item.metric && <span className="font-semibold text-ink">{item.metric}</span>}
                        <span className="rounded bg-canvas px-1.5 py-0.5">
                          {SOURCE_LABELS[item.source]}
                        </span>
                      </div>
                      {item.tags && item.tags.length > 0 && (
                        <p className="mt-1 line-clamp-1 text-[11px] text-brand-600">{item.tags.join(" ")}</p>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <Card className="h-fit space-y-4 lg:sticky lg:top-6">
          <SectionTitle>Create from a trend</SectionTitle>
          {!selected ? (
            <p className="text-sm text-muted">Pick a trend on the left. AI will write a caption, hashtags and a script around it — then you choose where to publish.</p>
          ) : (
            <>
              <div className="rounded-xl bg-brand-50 p-3">
                <p className="text-xs font-semibold text-brand-600">Selected trend</p>
                <p className="mt-0.5 font-semibold leading-snug">{selected.title}</p>
                {selected.url && (
                  <a href={selected.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-brand underline">
                    Source <ExternalLink className="size-3" />
                  </a>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Format</Label>
                  <select className="field" value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
                    <option value="video">Video / Reel</option>
                    <option value="image">Photo post</option>
                    <option value="text">Text post</option>
                  </select>
                </div>
                <div>
                  <Label>Tone</Label>
                  <select className="field" value={tone} onChange={(e) => setTone(e.target.value)}>
                    {["engaging", "funny", "informative", "inspiring", "professional"].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <Label>Language</Label>
                  <select className="field" value={language} onChange={(e) => setLanguage(e.target.value)}>
                    {["English", "Telugu", "Hindi", "Tamil", "Kannada", "Malayalam", "Tenglish (Telugu + English)"].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <Label hint="optional">Your page / brand</Label>
                  <input className="field" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="e.g. Sunrise Bakery" />
                </div>
                <div className="col-span-2">
                  <Label hint="optional">Extra note for the AI</Label>
                  <textarea
                    className="field min-h-24"
                    maxLength={600}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={"e.g. Keep it under 50 words, mention our 20% offer, end with a question, avoid politics…"}
                  />
                  <p className="mt-1 text-xs text-muted">The AI follows this on top of the format, tone and language. {note.length}/600</p>
                </div>
              </div>
              <div>
                <Label hint="— choose one or more">Publish to</Label>
                <AccountPicker accounts={accounts} selected={accountIds} onChange={setAccountIds} multiple />
                <p className="mt-1.5 text-xs text-muted">The AI writes for the ones you pick. You add the photo or video on the next step.</p>
              </div>
              <Button onClick={generate} loading={busy} className="w-full">
                <Wand2 className="size-4" /> Generate with AI
              </Button>
            </>
          )}

          {content && (
            <div className="space-y-3 border-t border-line pt-4 text-sm">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-muted">Title</p>
                <p className="font-semibold">{content.title}</p>
              </div>
              {content.hook && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-muted">Hook</p>
                  <p>{content.hook}</p>
                </div>
              )}
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-muted">Caption</p>
                <p className="whitespace-pre-wrap">{content.caption}</p>
              </div>
              <p className="text-brand-600">{content.hashtags.join(" ")}</p>
              {content.script && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-muted">{format === "video" ? "Script" : "Visual idea"}</p>
                  <p className="whitespace-pre-wrap text-muted">{content.script}</p>
                </div>
              )}
              {content.ideas.length > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-muted">Other angles</p>
                  <ul className="list-disc pl-4 text-muted">
                    {content.ideas.map((i) => (
                      <li key={i}>{i}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex gap-2">
                <Button onClick={useInPost} className="flex-1">
                  Use in a post <ArrowRight className="size-4" />
                </Button>
                <Button variant="secondary" onClick={generate} loading={busy} aria-label="Regenerate">
                  <Sparkles className="size-4" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
