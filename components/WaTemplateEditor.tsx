"use client"

import { Plus, Save, Send, Trash2, X } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { Button, Card, Label, Notice } from "@/components/ui"
import { WaPreview, fillBlanks } from "@/components/WaPreview"
import type { WaTemplate, WaTemplateButton } from "@/lib/wa-templates"
import { api } from "@/lib/utils"

const LANGUAGES: [string, string][] = [
  ["en", "English"], ["en_US", "English (US)"], ["hi", "Hindi"], ["te", "Telugu"], ["ta", "Tamil"], ["kn", "Kannada"], ["ml", "Malayalam"], ["mr", "Marathi"], ["bn", "Bengali"],
]

type Form = {
  name: string
  language: string
  category: "MARKETING" | "UTILITY"
  headerText: string
  body: string
  samples: string[]
  footer: string
  buttons: WaTemplateButton[]
}

const EMPTY: Form = { name: "", language: "en", category: "MARKETING", headerText: "", body: "", samples: [], footer: "", buttons: [] }

const fromTemplate = (t: WaTemplate): Form => ({
  name: t.name,
  language: t.language,
  category: t.category,
  headerText: t.headerText || "",
  body: t.body,
  samples: t.samples || [],
  footer: t.footer || "",
  buttons: t.buttons || [],
})

/** Create a template, edit a draft, or edit a template that is already in WhatsApp (sent for review again). */
export function WaTemplateEditor({
  accountId,
  template,
  onClose,
  onSaved,
  copy,
}: {
  accountId: string
  /** The template being edited, if any. */
  template?: WaTemplate
  onClose: () => void
  onSaved: () => void
  /** Open a copy of `template` as a new draft instead of editing it. */
  copy?: boolean
}) {
  const live = Boolean(template && !copy && template.id && !template.draftId)
  const [f, setF] = useState<Form>(template ? fromTemplate(template) : EMPTY)
  const [busy, setBusy] = useState<"" | "draft" | "submit">("")
  const bodyRef = useRef<HTMLTextAreaElement>(null)

  const blanks = [...new Set([...f.body.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((m) => Number(m[1])))].sort((a, b) => a - b)
  const payload = { accountId, ...f, samples: blanks.map((_, i) => f.samples[i] || "") }

  const mark = (ch: string) => {
    const el = bodyRef.current
    if (!el) return
    const { selectionStart: a, selectionEnd: b } = el
    setF({ ...f, body: `${f.body.slice(0, a)}${ch}${f.body.slice(a, b)}${ch}${f.body.slice(b)}` })
  }

  const addBlank = () => setF({ ...f, body: `${f.body}{{${blanks.length + 1}}}` })

  const save = async (action: "draft" | "submit") => {
    setBusy(action)
    try {
      if (live) {
        await api("/api/whatsapp/templates", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, metaId: template!.id }),
        })
        toast.success("Sent to WhatsApp for review again")
      } else {
        await api("/api/whatsapp/templates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, action, draftId: copy ? undefined : template?.draftId }),
        })
        toast.success(action === "draft" ? "Draft saved" : "Submitted to WhatsApp for approval")
      }
      onSaved()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy("")
    }
  }

  const setButton = (i: number, patch: Partial<WaTemplateButton>) => setF({ ...f, buttons: f.buttons.map((b, j) => (j === i ? { ...b, ...patch } : b)) })

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/40 p-4" onClick={onClose}>
      <div className="my-6 w-full max-w-5xl rounded-3xl bg-canvas p-5 shadow-2xl sm:p-7" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">{live ? `Edit “${template!.name}”` : template && !copy ? `Edit draft “${template.name}”` : copy ? "Copy as new draft" : "New template"}</h2>
            <p className="mt-1 text-sm text-muted">
              {live ? "Edits go back to WhatsApp for approval. Name, language and category cannot change." : "Save as a draft, or submit it to WhatsApp for approval."}
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-white" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-4">
            <Card className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <Label hint="a-z 0-9 _">Name</Label>
                  <input
                    className="field"
                    disabled={live}
                    value={f.name}
                    onChange={(e) => setF({ ...f, name: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") })}
                    placeholder="birthday_wish"
                  />
                </div>
                <div>
                  <Label>Language</Label>
                  <select className="field" disabled={live} value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })}>
                    {LANGUAGES.map(([c, l]) => (
                      <option key={c} value={c}>
                        {l} ({c})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Category</Label>
                  <select className="field" disabled={live && template?.status === "APPROVED"} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as Form["category"] })}>
                    <option value="MARKETING">Marketing (wishes, invites, offers)</option>
                    <option value="UTILITY">Utility (updates, confirmations)</option>
                  </select>
                </div>
              </div>

              <div>
                <Label hint="optional, bold first line, up to 60">Title</Label>
                <input className="field" maxLength={60} value={f.headerText} onChange={(e) => setF({ ...f, headerText: e.target.value })} />
              </div>

              <div>
                <Label>Message text</Label>
                <div className="mb-1 flex flex-wrap gap-1">
                  <button type="button" onClick={() => mark("*")} className="rounded-lg border border-line bg-white px-2.5 py-1 text-sm font-black" title="Bold">B</button>
                  <button type="button" onClick={() => mark("_")} className="rounded-lg border border-line bg-white px-2.5 py-1 text-sm italic" title="Italic">I</button>
                  <button type="button" onClick={() => mark("~")} className="rounded-lg border border-line bg-white px-2.5 py-1 text-sm line-through" title="Strikethrough">S</button>
                  <button type="button" onClick={addBlank} className="rounded-lg border border-line bg-white px-2.5 py-1 text-sm font-semibold text-brand">
                    + Blank {`{{${blanks.length + 1}}}`}
                  </button>
                </div>
                <textarea
                  ref={bodyRef}
                  className="field min-h-36"
                  value={f.body}
                  onChange={(e) => setF({ ...f, body: e.target.value })}
                  placeholder={"Hi {{1}}, wishing you a very happy birthday! 🎂"}
                />
                <p className="mt-1 text-xs text-muted">Blanks are numbered {"{{1}}, {{2}}"}… and cannot start or end the message. {f.body.length}/1024</p>
              </div>

              {blanks.length > 0 && (
                <div>
                  <Label hint="WhatsApp needs an example for each blank">Examples for the blanks</Label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {blanks.map((n, i) => (
                      <input
                        key={n}
                        className="field"
                        aria-label={`Example for {{${n}}}`}
                        placeholder={`{{${n}}} e.g. ${n === 1 ? "Priya" : "example"}`}
                        value={f.samples[i] || ""}
                        onChange={(e) => {
                          const next = [...f.samples]
                          while (next.length <= i) next.push("")
                          next[i] = e.target.value
                          setF({ ...f, samples: next })
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}

              <details className="rounded-xl border border-line p-3" open={Boolean(f.footer || f.buttons.length)}>
                <summary className="cursor-pointer text-sm font-semibold">Footer and buttons (optional)</summary>
                <div className="mt-3 space-y-3">
                  <div>
                    <Label>Footer (small grey line, up to 60)</Label>
                    <input className="field" maxLength={60} value={f.footer} onChange={(e) => setF({ ...f, footer: e.target.value })} />
                  </div>
                  {f.buttons.map((b, i) => (
                    <div key={i} className="grid gap-2 sm:grid-cols-[130px_1fr_1fr_auto]">
                      <select className="field" value={b.type} onChange={(e) => setButton(i, { type: e.target.value as WaTemplateButton["type"] })}>
                        <option value="QUICK_REPLY">Quick reply</option>
                        <option value="URL">Website link</option>
                        <option value="PHONE_NUMBER">Call</option>
                      </select>
                      <input className="field" maxLength={25} placeholder="Button text" value={b.text} onChange={(e) => setButton(i, { text: e.target.value })} />
                      {b.type === "URL" ? (
                        <input className="field" placeholder="https://…" value={b.url || ""} onChange={(e) => setButton(i, { url: e.target.value })} />
                      ) : b.type === "PHONE_NUMBER" ? (
                        <input className="field" placeholder="+91…" value={b.phone || ""} onChange={(e) => setButton(i, { phone: e.target.value })} />
                      ) : (
                        <span />
                      )}
                      <button type="button" onClick={() => setF({ ...f, buttons: f.buttons.filter((_, j) => j !== i) })} className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-600" aria-label="Remove button">
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  ))}
                  <Button variant="secondary" disabled={f.buttons.length >= 10} onClick={() => setF({ ...f, buttons: [...f.buttons, { type: "QUICK_REPLY", text: "" }] })}>
                    <Plus className="size-4" /> Add button
                  </Button>
                </div>
              </details>
            </Card>

            <div className="flex flex-wrap gap-2">
              <Button onClick={() => save("submit")} loading={busy === "submit"} disabled={!f.name || !f.body.trim()}>
                <Send className="size-4" /> {live ? "Save & resubmit" : "Submit to WhatsApp"}
              </Button>
              {!live && (
                <Button variant="secondary" onClick={() => save("draft")} loading={busy === "draft"} disabled={!f.name}>
                  <Save className="size-4" /> Save draft
                </Button>
              )}
              <Button variant="ghost" onClick={onClose}>
                Cancel
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-wide text-muted">Preview</p>
            <WaPreview headerText={f.headerText} body={fillBlanks(f.body, f.samples)} footer={f.footer} buttons={f.buttons} />
            <Notice tone="info">WhatsApp usually answers within minutes, sometimes up to a day. Use Sync on the Templates page to check.</Notice>
          </div>
        </div>
      </div>
    </div>
  )
}
