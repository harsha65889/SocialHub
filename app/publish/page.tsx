"use client"

import { CalendarClock, CheckCircle2, Clock, ExternalLink, Film, Rocket, UploadCloud, X, XCircle } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { AccountPicker, useAccounts } from "@/components/AccountPicker"
import { RecipientUpload } from "@/components/RecipientUpload"
import { Button, Card, Label, Notice, PageHeader, PlatformBadge, SectionTitle } from "@/components/ui"
import type { PlatformId } from "@/lib/platforms"
import { api, cn, timeAgo } from "@/lib/utils"

type Uploaded = { name: string; type: "image" | "video"; previewUrl: string; publicUrl: string | null; size: number }
type Target = { platform: PlatformId; accountName: string; status: string; url?: string; error?: string }
type PostRow = { id: string; title: string; caption: string; mediaType: string; scheduledFor: string | null; createdAt: string; targets: Target[] }

const toTags = (text: string) =>
  text
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => (t.startsWith("#") ? t : `#${t}`))

export default function PublishPage() {
  const { accounts } = useAccounts()
  const [accountIds, setAccountIds] = useState<string[]>([])
  const [media, setMedia] = useState<Uploaded | null>(null)
  const [uploading, setUploading] = useState(false)
  const [title, setTitle] = useState("")
  const [caption, setCaption] = useState("")
  const [tags, setTags] = useState("")
  const [visibility, setVisibility] = useState<"public" | "private" | "unlisted">("public")
  const [when, setWhen] = useState<"now" | "later">("now")
  const [scheduledFor, setScheduledFor] = useState("")
  const [recipients, setRecipients] = useState("")
  const [publishing, setPublishing] = useState(false)
  const [results, setResults] = useState<Target[] | null>(null)
  const [posts, setPosts] = useState<PostRow[]>([])
  const fileRef = useRef<HTMLInputElement>(null)

  // A draft handed over from the Trending page.
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("socialhub:draft")
      if (!raw) return
      const draft = JSON.parse(raw) as { title?: string; caption?: string; hashtags?: string[]; accountIds?: string[] }
      setTitle(draft.title || "")
      setCaption(draft.caption || "")
      setTags((draft.hashtags || []).join(" "))
      if (draft.accountIds?.length) setAccountIds(draft.accountIds)
      sessionStorage.removeItem("socialhub:draft")
      toast.success("Draft loaded from Trending — add your photo or video")
    } catch {
      // ignore a corrupt draft
    }
  }, [])

  const loadPosts = () =>
    api<{ items: PostRow[] }>("/api/posts")
      .then((r) => setPosts(r.items))
      .catch(() => undefined)
  useEffect(() => {
    loadPosts()
  }, [])

  const chosen = useMemo(() => accounts?.filter((a) => accountIds.includes(a.id)) ?? [], [accounts, accountIds])
  const has = (p: PlatformId) => chosen.some((a) => a.platform === p)

  const upload = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    try {
      const form = new FormData()
      form.set("file", file)
      const r = await api<Uploaded>("/api/upload", { method: "POST", body: form })
      setMedia(r)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setUploading(false)
    }
  }

  const problems: string[] = []
  if (has("youtube") && media?.type !== "video") problems.push("YouTube needs a video.")
  if (has("instagram") && !media) problems.push("Instagram needs a photo or video.")
  if ((has("instagram") || (has("whatsapp") && media)) && media && !media.publicUrl)
    problems.push("Instagram and WhatsApp download media from a public link — this works from the deployed app, not from localhost.")
  if (has("whatsapp") && !recipients.trim()) problems.push("Add the WhatsApp numbers to broadcast to.")
  if (when === "later" && !scheduledFor) problems.push("Pick the date and time to publish.")
  if (!media && !caption.trim()) problems.push("Add media or write a caption.")

  const publish = async () => {
    setPublishing(true)
    setResults(null)
    try {
      const r = await api<{ targets: Target[] }>("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          caption,
          hashtags: toTags(tags),
          mediaType: media?.type || "text",
          mediaFile: media?.name,
          visibility,
          accountIds,
          recipients: recipients
            .split(/\r?\n/)
            .map((l) => l.split(",").pop()?.trim() || "")
            .filter(Boolean),
          scheduledFor: when === "later" ? new Date(scheduledFor).toISOString() : undefined,
        }),
      })
      setResults(r.targets)
      const failed = r.targets.filter((t) => t.status === "failed").length
      if (failed === 0) toast.success(when === "later" ? "Scheduled" : "Published everywhere")
      else toast.warning(`${r.targets.length - failed} done, ${failed} failed`)
      loadPosts()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setPublishing(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Create a post"
        subtitle="Upload a photo or video once, write the caption, choose the social media, and publish now or schedule it."
      />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card>
            <SectionTitle>1 · Photo or video</SectionTitle>
            {media ? (
              <div className="relative overflow-hidden rounded-xl bg-ink">
                {media.type === "image" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={media.previewUrl} alt="" className="mx-auto max-h-80 object-contain" />
                ) : (
                  <video src={media.previewUrl} controls className="mx-auto max-h-80" />
                )}
                <button
                  onClick={() => setMedia(null)}
                  className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-black/60 text-white hover:bg-black"
                  aria-label="Remove media"
                >
                  <X className="size-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  upload(e.dataTransfer.files?.[0])
                }}
                className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line bg-canvas/60 px-6 py-10 text-center transition hover:border-brand hover:bg-brand-50/50"
              >
                <UploadCloud className="size-8 text-brand" />
                <span className="font-semibold">{uploading ? "Uploading…" : "Drop a file here or click to browse"}</span>
                <span className="text-xs text-muted">JPG, PNG, WEBP · MP4, MOV, WEBM</span>
              </button>
            )}
            <input ref={fileRef} type="file" hidden accept="image/*,video/*" onChange={(e) => upload(e.target.files?.[0])} />
            {media && <p className="mt-2 text-xs text-muted">{(media.size / 1048576).toFixed(1)} MB {media.type}</p>}
          </Card>

          <Card>
            <SectionTitle>2 · Details</SectionTitle>
            <div className="space-y-4">
              <div>
                <Label hint="— used for YouTube and Facebook videos">Title</Label>
                <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} />
              </div>
              <div>
                <Label>Caption</Label>
                <textarea className="field min-h-32" value={caption} onChange={(e) => setCaption(e.target.value)} />
              </div>
              <div>
                <Label hint="— separated by spaces or commas">Hashtags</Label>
                <input className="field" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="#trending #reels" />
              </div>
              {has("youtube") && (
                <div>
                  <Label>YouTube visibility</Label>
                  <select className="field" value={visibility} onChange={(e) => setVisibility(e.target.value as typeof visibility)}>
                    <option value="public">Public</option>
                    <option value="unlisted">Unlisted</option>
                    <option value="private">Private</option>
                  </select>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <SectionTitle>3 · Where to post</SectionTitle>
            <AccountPicker accounts={accounts} selected={accountIds} onChange={setAccountIds} multiple />
            {has("whatsapp") && (
              <div className="mt-4">
                <Label hint="— WhatsApp has no public feed, so the post is sent to these numbers">WhatsApp broadcast numbers</Label>
                <RecipientUpload platform="whatsapp" onLines={(lines) => setRecipients([recipients.trim(), ...lines].filter(Boolean).join("\n"))} />
                <textarea
                  className="field min-h-24 font-mono text-[13px]"
                  value={recipients}
                  onChange={(e) => setRecipients(e.target.value)}
                  placeholder={"+91 98765 43210\nRavi, +91 91234 56789"}
                />
              </div>
            )}
          </Card>
        </div>

        <div>
          <Card className="space-y-4 lg:sticky lg:top-6">
            <SectionTitle>4 · When</SectionTitle>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["now", "Publish now", Rocket],
                  ["later", "Schedule", CalendarClock],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  onClick={() => setWhen(id)}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold",
                    when === id ? "border-brand bg-brand-50 text-brand-600" : "border-line hover:bg-brand-50"
                  )}
                >
                  <Icon className="size-4" /> {label}
                </button>
              ))}
            </div>
            {when === "later" && (
              <div>
                <input type="datetime-local" className="field" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} />
                <p className="mt-1.5 text-xs text-muted">
                  Facebook and YouTube hold the schedule themselves. Instagram and WhatsApp are published by SocialHub's scheduler
                  (<code>/api/cron/publish-due</code> must run every minute).
                </p>
              </div>
            )}

            {problems.length > 0 && accountIds.length > 0 && (
              <Notice tone="warn">
                <ul className="list-disc space-y-1 pl-4">
                  {problems.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </Notice>
            )}

            <Button onClick={publish} loading={publishing} disabled={accountIds.length === 0 || problems.length > 0} className="w-full">
              {when === "later" ? <Clock className="size-4" /> : <Rocket className="size-4" />}
              {when === "later" ? "Schedule" : "Publish"} to {accountIds.length || "…"} {accountIds.length === 1 ? "account" : "accounts"}
            </Button>
            {accountIds.length === 0 && <p className="text-center text-xs text-muted">Choose at least one account.</p>}

            {results && (
              <div className="space-y-1.5">
                {results.map((t, i) => (
                  <div key={i} className="flex items-start gap-2 rounded-lg bg-canvas px-3 py-2 text-xs">
                    {t.status === "failed" ? (
                      <XCircle className="mt-0.5 size-4 shrink-0 text-red-500" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-mint" />
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold">
                        {t.accountName} · <span className="capitalize">{t.status}</span>
                      </p>
                      {t.error && <p className="break-words text-red-600">{t.error}</p>}
                      {t.url && (
                        <a href={t.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand underline">
                          Open <ExternalLink className="size-3" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <div className="mt-8">
        <SectionTitle>Recent posts</SectionTitle>
        {posts.length === 0 ? (
          <Notice>Nothing published from SocialHub yet.</Notice>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {posts.slice(0, 8).map((p) => (
              <Card key={p.id} className="!p-4">
                <div className="flex items-start gap-3">
                  <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand">
                    <Film className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{p.title || p.caption || "(no text)"}</p>
                    <p className="text-xs text-muted">
                      {p.scheduledFor ? `Scheduled ${new Date(p.scheduledFor).toLocaleString("en-IN")}` : timeAgo(p.createdAt)}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {p.targets.map((t, i) => (
                        <span key={i} title={t.error || t.status} className="inline-flex items-center gap-1">
                          <PlatformBadge platform={t.platform} />
                          <span className={cn("text-[11px] font-semibold capitalize", t.status === "failed" ? "text-red-600" : "text-muted")}>
                            {t.status}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
