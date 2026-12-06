"use client"

import { CheckCircle2, ImagePlus, Send, Sparkles, XCircle } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { AccountPicker, useAccounts } from "@/components/AccountPicker"
import { RecipientUpload } from "@/components/RecipientUpload"
import { WhatsAppTemplatePicker, type WaMode } from "@/components/WhatsAppTemplatePicker"
import { Button, Card, Label, Notice, PageHeader, PlatformBadge, SectionTitle } from "@/components/ui"
import { PLATFORMS, type PlatformId } from "@/lib/platforms"
import { parseRecipients, renderTemplate, TEMPLATE_CATEGORIES } from "@/lib/message-templates"
import { api, cn, timeAgo } from "@/lib/utils"

type Result = { contact: string; name: string; ok: boolean; error?: string; platform?: PlatformId; account?: string }

const MESSAGE_PLATFORMS: PlatformId[] = ["instagram", "facebook", "whatsapp", "email"]
type HistoryItem = {
  id: string
  platform: keyof typeof PLATFORMS
  accountName: string
  category: string
  recipientName: string
  recipient: string
  status: string
  error?: string
  createdAt: string
}

export default function MessagesPage() {
  const { accounts } = useAccounts()
  const [accountIds, setAccountIds] = useState<string[]>([])
  const [categoryId, setCategoryId] = useState(TEMPLATE_CATEGORIES[0].id)
  const category = TEMPLATE_CATEGORIES.find((c) => c.id === categoryId)!
  const [templateId, setTemplateId] = useState(category.templates[0].id)
  const [body, setBody] = useState(category.templates[0].body)
  const [values, setValues] = useState<Record<string, string>>({})
  const [recipientMap, setRecipientMap] = useState<Record<string, string>>({})
  const [imageUrl, setImageUrl] = useState("")
  const [subject, setSubject] = useState("")
  const [waMode, setWaMode] = useState<WaMode>("choose")
  const [waTemplate, setWaTemplate] = useState({ name: "", language: "en", params: "{name}" })
  const [sending, setSending] = useState(false)
  const [results, setResults] = useState<Result[] | null>(null)
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [aiTone, setAiTone] = useState("warm")
  const [aiLang, setAiLang] = useState("English")
  const [aiBusy, setAiBusy] = useState(false)

  const chosen = useMemo(() => accounts?.filter((a) => accountIds.includes(a.id)) ?? [], [accounts, accountIds])
  const chosenPlatforms = useMemo(() => [...new Set(chosen.map((a) => a.platform))], [chosen])
  const hasWhatsApp = chosenPlatforms.includes("whatsapp")
  const waAccount = chosen.find((a) => a.platform === "whatsapp")
  // each account gets the recipient list typed for its platform
  const recipientsFor = (platformId: string) => parseRecipients(recipientMap[platformId] || "")
  const totalMessages = chosen.reduce((n, a) => n + recipientsFor(a.platform).length, 0)
  const firstRecipient = chosenPlatforms.map((p) => recipientsFor(p)[0]).find(Boolean)

  const loadHistory = () =>
    api<{ items: HistoryItem[] }>("/api/messages/history")
      .then((r) => setHistory(r.items))
      .catch(() => undefined)
  useEffect(() => {
    loadHistory()
  }, [])

  const pickCategory = (id: string) => {
    const c = TEMPLATE_CATEGORIES.find((x) => x.id === id)!
    setCategoryId(id)
    setTemplateId(c.templates[0].id)
    setBody(c.templates[0].body)
  }
  const pickTemplate = (id: string) => {
    setTemplateId(id)
    setBody(category.templates.find((t) => t.id === id)!.body)
  }

  const preview = renderTemplate(body, { ...values, name: firstRecipient?.name || "Priya" })

  const generate = async () => {
    setAiBusy(true)
    try {
      const details = category.fields
        .map((f) => (values[f.key] ? `${f.label}: ${values[f.key]}` : ""))
        .filter(Boolean)
        .join("; ")
      const r = await api<{ text: string }>("/api/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "wish", category: category.label, tone: aiTone, language: aiLang, details }),
      })
      setBody(r.text)
      toast.success("AI wrote a new message — edit it if you like")
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setAiBusy(false)
    }
  }

  const attach = async (file: File | undefined) => {
    if (!file) return
    const form = new FormData()
    form.set("file", file)
    try {
      const r = await api<{ publicUrl: string | null }>("/api/upload", { method: "POST", body: form })
      if (!r.publicUrl) {
        toast.error("Images need a public https link, so attach them from the deployed app (not localhost)")
        return
      }
      setImageUrl(r.publicUrl)
      toast.success("Image attached")
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const send = async () => {
    if (chosen.length === 0) return toast.error("Choose at least one social media to send from")
    setSending(true)
    setResults(null)
    const all: Result[] = []
    try {
      for (const account of chosen) {
        const recipients = recipientsFor(account.platform)
        if (recipients.length === 0) continue
        try {
          const r = await api<{ results: Result[] }>("/api/messages/send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              accountId: account.id,
              category: category.id,
              body,
              values,
              recipients,
              imageUrl: imageUrl || undefined,
              subject: account.platform === "email" ? subject : undefined,
              template:
                waMode === "choose" && account.platform === "whatsapp"
                  ? { name: waTemplate.name, language: waTemplate.language, params: waTemplate.params.split("\n").filter(Boolean) }
                  : undefined,
            }),
          })
          all.push(...r.results.map((x) => ({ ...x, platform: account.platform, account: account.name })))
        } catch (e) {
          all.push({ contact: account.name, name: account.name, ok: false, error: (e as Error).message, platform: account.platform, account: account.name })
        }
      }
      setResults(all)
      const failed = all.filter((x) => !x.ok).length
      if (failed === 0) toast.success(`Sent ${all.length} ${all.length === 1 ? "message" : "messages"}`)
      else toast.warning(`${all.length - failed} sent, ${failed} failed — see details below`)
      loadHistory()
    } finally {
      setSending(false)
    }
  }

  const ready =
    chosen.length > 0 &&
    chosen.every((a) => recipientsFor(a.platform).length > 0) &&
    body.trim() &&
    (!hasWhatsApp || (waMode === "choose" && Boolean(waTemplate.name)))

  return (
    <>
      <PageHeader
        title="Send wishes & invitations"
        subtitle="Pick the social media, choose a message — birthday, event invite, party welcome — add people, and send. Each person gets their own name filled in."
      />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card>
            <SectionTitle>1 · Send through</SectionTitle>
            <AccountPicker accounts={accounts} selected={accountIds} onChange={setAccountIds} multiple allow={MESSAGE_PLATFORMS} />
            <p className="mt-3 text-xs text-muted">You can pick more than one — the same wish goes out on each.</p>
            {chosenPlatforms.map((id) => (
              <p key={id} className="mt-1 text-xs text-muted">
                <b>{PLATFORMS[id].name}:</b> {PLATFORMS[id].messageNote}
              </p>
            ))}
          </Card>

          <Card>
            <SectionTitle>2 · Message</SectionTitle>
            <div className="mb-4 flex flex-wrap gap-2">
              {TEMPLATE_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  onClick={() => pickCategory(c.id)}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-sm font-semibold transition",
                    categoryId === c.id ? "border-brand bg-brand-50 text-brand-600" : "border-line hover:bg-brand-50"
                  )}
                >
                  <span className="mr-1.5">{c.emoji}</span>
                  {c.label}
                </button>
              ))}
            </div>

            {category.fields.length > 0 && (
              <div className="mb-4 grid gap-3 sm:grid-cols-2">
                {category.fields.map((f) => (
                  <div key={f.key}>
                    <Label>{f.label}</Label>
                    <input
                      className="field"
                      placeholder={f.placeholder}
                      value={values[f.key] || ""}
                      onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
                    />
                  </div>
                ))}
              </div>
            )}

            {chosenPlatforms.includes("email") && (
              <div>
                <Label hint="Email only">Subject</Label>
                <input className="field" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Happy Birthday, {name}!" />
              </div>
            )}

            <div className="mb-2 flex flex-wrap gap-1.5">
              {category.templates.map((t) => (
                <button
                  key={t.id}
                  onClick={() => pickTemplate(t.id)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-semibold",
                    templateId === t.id ? "bg-ink text-white" : "bg-canvas text-muted hover:text-ink"
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <textarea className="field min-h-36" value={body} onChange={(e) => setBody(e.target.value)} />
            <p className="mt-1 text-xs text-muted">
              <b>{"{name}"}</b> is replaced with each person's name.
            </p>

            <div className="mt-4 flex flex-wrap items-end gap-2 rounded-xl bg-brand-50/60 p-3">
              <div>
                <Label>Tone</Label>
                <select className="field !py-2" value={aiTone} onChange={(e) => setAiTone(e.target.value)}>
                  {["warm", "formal", "funny", "emotional", "short & crisp"].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Language</Label>
                <select className="field !py-2" value={aiLang} onChange={(e) => setAiLang(e.target.value)}>
                  {["English", "Telugu", "Hindi", "Tamil", "Kannada", "Malayalam", "Tenglish (Telugu + English)"].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
              <Button variant="secondary" onClick={generate} loading={aiBusy}>
                <Sparkles className="size-4 text-brand" /> Write with AI
              </Button>
              {(
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold hover:bg-brand-50">
                  <ImagePlus className="size-4" /> {imageUrl ? "Image attached" : "Attach image"}
                  <input type="file" accept="image/*" hidden onChange={(e) => attach(e.target.files?.[0])} />
                </label>
              )}
            </div>
          </Card>

          <Card>
            <SectionTitle>3 · Who gets it</SectionTitle>
            {chosen.length === 0 ? (
              <p className="text-sm text-muted">Choose a social media above, then add the people for each one.</p>
            ) : (
              <div className="space-y-4">
                {chosenPlatforms.map((id) => {
                  const pl = PLATFORMS[id]
                  const count = recipientsFor(id).length
                  return (
                    <div key={id}>
                      <Label hint={`— ${pl.recipientLabel}`}>
                        <span style={{ color: pl.color }}>{pl.name}</span> recipients
                      </Label>
                      <RecipientUpload
                        platform={id}
                        onLines={(lines) => setRecipientMap({ ...recipientMap, [id]: [recipientMap[id]?.trim(), ...lines].filter(Boolean).join("\n") })}
                      />
                      <textarea
                        className="field min-h-28 font-mono text-[13px]"
                        value={recipientMap[id] || ""}
                        onChange={(e) => setRecipientMap({ ...recipientMap, [id]: e.target.value })}
                        placeholder={id === "whatsapp" ? "Priya, +91 98765 43210\nRavi, +91 91234 56789" : id === "email" ? "Priya, priya@example.com\nRavi, ravi@example.com" : "Priya, 1234567890123"}
                      />
                      <p className="mt-1 text-xs text-muted">
                        {pl.recipientHint} <b className="text-ink">{count}</b> {count === 1 ? "person" : "people"} found.
                      </p>
                    </div>
                  )
                })}
              </div>
            )}

            {hasWhatsApp && waAccount && (
              <WhatsAppTemplatePicker accountId={waAccount.id} mode={waMode} setMode={setWaMode} value={waTemplate} onChange={setWaTemplate} />
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="lg:sticky lg:top-6">
            <SectionTitle>Preview</SectionTitle>
            <div className="rounded-2xl bg-gradient-to-b from-[#efeaff] to-[#e9f7f1] p-4">
              <div className="ml-auto max-w-[92%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-white p-3.5 text-sm leading-relaxed shadow-sm">
                {preview}
              </div>
              <p className="mt-2 text-right text-[11px] text-muted">
                to {firstRecipient?.name || "first recipient"}
                {chosenPlatforms.length ? ` · ${chosenPlatforms.map((p) => PLATFORMS[p].name).join(", ")}` : ""}
              </p>
            </div>
            <Button onClick={send} loading={sending} disabled={!ready} className="mt-4 w-full">
              <Send className="size-4" /> Send {totalMessages || "…"} {totalMessages === 1 ? "message" : "messages"}
            </Button>
            {chosen.length === 0 && <p className="mt-2 text-center text-xs text-muted">Choose at least one social media account.</p>}

            {results && (
              <div className="mt-4 max-h-64 space-y-1.5 overflow-auto">
                {results.map((r, i) => (
                  <div key={i} className="flex items-start gap-2 rounded-lg bg-canvas px-3 py-2 text-xs">
                    {r.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-mint" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-red-500" />}
                    <div className="min-w-0">
                      <p className="font-semibold">
                        {r.name || r.contact}
                        {r.platform && <span className="ml-1.5 font-normal text-muted">· {PLATFORMS[r.platform].name}</span>}
                      </p>
                      {r.error && <p className="break-words text-red-600">{r.error}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <div className="mt-8">
        <SectionTitle>Recently sent</SectionTitle>
        {history.length === 0 ? (
          <Notice>Nothing sent yet. Delivery and read status appear here once your WhatsApp webhook is connected.</Notice>
        ) : (
          <Card className="divide-y divide-line !p-0">
            {history.slice(0, 12).map((h) => (
              <div key={h.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="flex min-w-0 items-center gap-3">
                  <PlatformBadge platform={h.platform} />
                  <span className="truncate font-medium">{h.recipientName || h.recipient}</span>
                  <span className="hidden text-xs capitalize text-muted sm:inline">{h.category}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize",
                      h.status === "failed" ? "bg-red-50 text-red-600" : h.status === "read" ? "bg-emerald-50 text-emerald-700" : "bg-brand-50 text-brand-600"
                    )}
                    title={h.error}
                  >
                    {h.status}
                  </span>
                  <span className="w-16 text-right text-xs text-muted">{timeAgo(h.createdAt)}</span>
                </div>
              </div>
            ))}
          </Card>
        )}
      </div>
    </>
  )
}
