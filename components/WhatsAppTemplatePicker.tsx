"use client"

import { CheckCircle2, Clock, Plus, RefreshCw, XCircle } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Button, Label, Notice } from "@/components/ui"
import type { WaTemplate } from "@/lib/wa-templates"
import { api, cn } from "@/lib/utils"

export type WaMode = "choose" | "create"
export type WaTemplateValue = { name: string; language: string; params: string }

const fill = (text: string, params: string[]) => text.replace(/\{\{\s*(\d+)\s*\}\}/g, (_, n) => params[Number(n) - 1] || `{{${n}}}`)

const BLANK = { name: "", language: "en", category: "MARKETING" as "MARKETING" | "UTILITY", body: "", samples: "", footer: "" }

/**
 * How a WhatsApp message is sent: an approved template chosen from the WhatsApp Business Account,
 * or a new template created and sent to Meta for approval.
 */
export function WhatsAppTemplatePicker({
  accountId,
  mode,
  setMode,
  value,
  onChange,
}: {
  accountId: string
  mode: WaMode
  setMode: (m: WaMode) => void
  value: WaTemplateValue
  onChange: (v: WaTemplateValue) => void
}) {
  const [templates, setTemplates] = useState<WaTemplate[] | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState(BLANK)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const r = await api<{ templates: WaTemplate[] }>(`/api/whatsapp/templates?accountId=${encodeURIComponent(accountId)}`)
      setTemplates(r.templates)
    } catch (e) {
      setError((e as Error).message)
      setTemplates([])
    } finally {
      setLoading(false)
    }
  }, [accountId])

  useEffect(() => {
    if (templates === null) load()
  }, [mode, templates, load])

  const chosen = templates?.find((t) => t.name === value.name && t.language === value.language)
  const params = value.params.split("\n")

  const pick = (t: WaTemplate) => {
    // {{1}} defaults to the person's name; other blanks start empty for the user to fill
    const defaults = Array.from({ length: t.variableCount }, (_, i) => (i === 0 ? "{name}" : ""))
    onChange({ name: t.name, language: t.language, params: defaults.join("\n") })
  }

  const setParam = (i: number, v: string) => {
    const next = [...params]
    while (next.length <= i) next.push("")
    next[i] = v
    onChange({ ...value, params: next.join("\n") })
  }

  const samples = form.samples.split("\n")
  const blanks = [...new Set([...form.body.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((m) => Number(m[1])))].sort((a, b) => a - b)

  const create = async () => {
    setSaving(true)
    try {
      await api("/api/whatsapp/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId,
          name: form.name,
          language: form.language,
          category: form.category,
          body: form.body,
          samples: blanks.map((_, i) => samples[i] || ""),
          footer: form.footer,
        }),
      })
      toast.success("Template sent to WhatsApp for approval. It becomes usable once approved.")
      setForm(BLANK)
      setTemplates(null)
      setMode("choose")
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const tabs: [WaMode, string][] = [
    ["choose", "Choose a template"],
    ["create", "Create new template"],
  ]

  return (
    <div className="mt-4 rounded-xl border border-line p-3">
      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">WhatsApp template</p>
      <div className="flex flex-wrap gap-1.5">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setMode(id)}
            className={cn("rounded-full px-3.5 py-1.5 text-xs font-semibold", mode === id ? "bg-ink text-white" : "bg-canvas text-muted hover:text-ink")}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}

      {mode === "choose" && (
        <div className="mt-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs text-muted">Templates from your WhatsApp Business Account. Only approved ones can be sent.</p>
            <button type="button" onClick={load} className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline">
              <RefreshCw className={cn("size-3", loading && "animate-spin")} /> Refresh
            </button>
          </div>
          {templates === null || loading ? (
            <div className="skeleton h-16" />
          ) : templates.length === 0 && !error ? (
            <p className="text-sm text-muted">
              No templates yet.{" "}
              <button type="button" className="font-semibold text-brand underline" onClick={() => setMode("create")}>
                Create one
              </button>
            </p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-auto pr-1">
              {templates.map((t) => {
                const on = chosen?.id === t.id && chosen?.name === t.name
                return (
                  <button
                    key={`${t.id}-${t.name}-${t.language}`}
                    type="button"
                    disabled={!t.usable}
                    onClick={() => pick(t)}
                    className={cn(
                      "w-full rounded-xl border p-3 text-left transition",
                      on ? "border-brand bg-brand-50" : "border-line bg-white",
                      t.usable ? "hover:border-brand/50" : "cursor-not-allowed opacity-60"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold">
                        {t.name} <span className="font-normal text-muted">· {t.language}</span>
                      </p>
                      <span
                        className={cn(
                          "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                          t.status === "APPROVED" ? "bg-emerald-50 text-emerald-700" : t.status === "PENDING" ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-600"
                        )}
                      >
                        {t.status === "APPROVED" ? <CheckCircle2 className="size-3" /> : t.status === "PENDING" ? <Clock className="size-3" /> : <XCircle className="size-3" />}
                        {t.status.toLowerCase()}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-muted">{t.body}</p>
                    {t.unusableReason && <p className="mt-1 text-[11px] font-medium text-amber-700">{t.unusableReason}</p>}
                    {t.rejectedReason && <p className="mt-1 text-[11px] text-red-600">Rejected: {t.rejectedReason}</p>}
                  </button>
                )
              })}
            </div>
          )}

          {chosen && chosen.variableCount > 0 && (
            <div className="mt-3 space-y-2 rounded-xl bg-canvas p-3">
              <p className="text-xs font-semibold">Fill the blanks</p>
              {Array.from({ length: chosen.variableCount }, (_, i) => (
                <div key={i}>
                  <Label hint={i === 0 ? "— {name} = each person's name" : undefined}>{`{{${i + 1}}}`}</Label>
                  <input className="field !py-2" value={params[i] || ""} onChange={(e) => setParam(i, e.target.value)} placeholder="{name}" />
                </div>
              ))}
            </div>
          )}
          {chosen && (
            <div className="mt-3 rounded-xl bg-gradient-to-b from-[#efeaff] to-[#e9f7f1] p-3">
              <p className="mb-1 text-[11px] font-semibold text-muted">What they will receive</p>
              <p className="whitespace-pre-wrap rounded-xl rounded-tr-sm bg-white p-3 text-sm">
                {fill(chosen.body, params.map((p) => p.replace(/\{name\}/g, "Priya")))}
              </p>
            </div>
          )}
        </div>
      )}

      {mode === "create" && (
        <div className="mt-3 space-y-3">
          <Notice tone="info">
            WhatsApp reviews every new template (minutes to 24 hours). Use <b>{"{{1}}"}</b>, <b>{"{{2}}"}</b> for blanks — e.g. “Hi {"{{1}}"}, happy birthday!
            🎂 Have a great day.”
          </Notice>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label>Name</Label>
              <input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") })} placeholder="birthday_wish" />
            </div>
            <div>
              <Label>Language</Label>
              <select className="field" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
                {[["en", "English"], ["en_US", "English (US)"], ["hi", "Hindi"], ["te", "Telugu"], ["ta", "Tamil"], ["kn", "Kannada"], ["ml", "Malayalam"]].map(([c, l]) => (
                  <option key={c} value={c}>
                    {l} ({c})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Category</Label>
              <select className="field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as typeof form.category })}>
                <option value="MARKETING">Marketing (wishes, invites, offers)</option>
                <option value="UTILITY">Utility (confirmations, updates)</option>
              </select>
            </div>
          </div>
          <div>
            <Label>Message</Label>
            <textarea className="field min-h-28" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder={"Hi {{1}}, wishing you a very happy birthday! 🎂 Have a wonderful year ahead."} />
            <p className="mt-1 text-xs text-muted">Cannot start or end with a blank. {form.body.length}/1024</p>
          </div>
          {blanks.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {blanks.map((n, i) => (
                <div key={n}>
                  <Label hint="— example for approval">{`Sample for {{${n}}}`}</Label>
                  <input
                    className="field"
                    value={samples[i] || ""}
                    onChange={(e) => {
                      const next = [...samples]
                      while (next.length <= i) next.push("")
                      next[i] = e.target.value
                      setForm({ ...form, samples: next.join("\n") })
                    }}
                    placeholder={n === 1 ? "Priya" : "example"}
                  />
                </div>
              ))}
            </div>
          )}
          <div>
            <Label hint="optional">Footer</Label>
            <input className="field" value={form.footer} onChange={(e) => setForm({ ...form, footer: e.target.value })} maxLength={60} placeholder="Reply STOP to opt out" />
          </div>
          <Button onClick={create} loading={saving} disabled={!form.name || !form.body.trim()}>
            <Plus className="size-4" /> Submit for approval
          </Button>
        </div>
      )}
    </div>
  )
}
