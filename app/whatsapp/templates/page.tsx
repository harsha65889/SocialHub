"use client"

import { Copy, Eye, FileText, Pencil, Plus, RefreshCw, Search, Send, Trash2, X } from "lucide-react"
import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { useAccounts } from "@/components/AccountPicker"
import { Button, Card, EmptyState, Notice, PageHeader } from "@/components/ui"
import { WaPreview, fillBlanks } from "@/components/WaPreview"
import { WaTemplateEditor } from "@/components/WaTemplateEditor"
import type { WaTemplate } from "@/lib/wa-templates"
import { api, cn } from "@/lib/utils"

const GROUPS = [
  { key: "approved", label: "Approved", statuses: ["APPROVED"], note: "Ready to send." },
  { key: "waiting", label: "Waiting", statuses: ["PENDING", "IN_APPEAL"], note: "Submitted. WhatsApp usually answers within minutes to a day — press Sync to check." },
  { key: "drafts", label: "Drafts", statuses: ["DRAFT"], note: "Saved here only. Submit one to WhatsApp for approval." },
  { key: "rejected", label: "Rejected", statuses: ["REJECTED", "PAUSED", "DISABLED", "LIMIT_EXCEEDED"], note: "Edit a rejected one and submit it again." },
]

const rowKey = (t: WaTemplate) => t.draftId || `${t.id}-${t.name}-${t.language}`

export default function WhatsAppTemplatesPage() {
  const { accounts } = useAccounts()
  const waAccounts = useMemo(() => accounts?.filter((a) => a.platform === "whatsapp") ?? [], [accounts])
  const [accountId, setAccountId] = useState("")
  const [rows, setRows] = useState<WaTemplate[] | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState("approved")
  const [q, setQ] = useState("")
  const [editing, setEditing] = useState<{ t?: WaTemplate; copy?: boolean } | null>(null)
  const [preview, setPreview] = useState<WaTemplate | null>(null)
  const [del, setDel] = useState<WaTemplate | null>(null)
  const [busy, setBusy] = useState("")

  useEffect(() => {
    if (!accountId && waAccounts.length) setAccountId(waAccounts[0].id)
  }, [waAccounts, accountId])

  const load = useCallback(
    async (announce = false) => {
      if (!accountId) return
      setLoading(true)
      setError("")
      try {
        const r = await api<{ templates: WaTemplate[]; drafts: WaTemplate[]; warning?: string }>(`/api/whatsapp/templates?accountId=${encodeURIComponent(accountId)}`)
        setRows([...r.templates, ...r.drafts])
        if (r.warning) setError(r.warning)
        else if (announce) toast.success("Synced with WhatsApp")
      } catch (e) {
        setError((e as Error).message)
        setRows([])
      } finally {
        setLoading(false)
      }
    },
    [accountId]
  )

  useEffect(() => {
    setRows(null)
    load()
  }, [load])

  const groups = GROUPS.map((g) => ({ ...g, rows: (rows ?? []).filter((t) => g.statuses.includes(t.status)) }))
  const current = groups.find((g) => g.key === tab)!
  const shown = current.rows.filter((t) => !q.trim() || t.name.toLowerCase().includes(q.trim().toLowerCase()) || t.body.toLowerCase().includes(q.trim().toLowerCase()))

  const submitDraft = async (t: WaTemplate) => {
    setBusy(`sub-${rowKey(t)}`)
    try {
      await api("/api/whatsapp/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId, action: "submit", draftId: t.draftId, name: t.name, language: t.language, category: t.category, headerText: t.headerText, body: t.body, samples: t.samples, footer: t.footer, buttons: t.buttons }),
      })
      toast.success("Submitted to WhatsApp for approval")
      setTab("waiting")
      await load()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy("")
    }
  }

  const remove = async () => {
    if (!del) return
    setBusy("del")
    try {
      const url = del.draftId
        ? `/api/whatsapp/templates?draftId=${del.draftId}`
        : `/api/whatsapp/templates?accountId=${encodeURIComponent(accountId)}&name=${encodeURIComponent(del.name)}&metaId=${encodeURIComponent(del.id || "")}`
      await api(url, { method: "DELETE" })
      toast.success(del.draftId ? "Draft deleted" : "Deleted from WhatsApp")
      setDel(null)
      await load()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy("")
    }
  }

  const iconBtn = "grid size-9 place-items-center rounded-lg text-muted hover:bg-brand-50 hover:text-ink disabled:opacity-40"
  const mediaHeader = (t: WaTemplate) => t.headerType !== "NONE" && t.headerType !== "TEXT"

  return (
    <>
      <PageHeader
        title="WhatsApp templates"
        subtitle="Create, edit, copy and delete the message templates WhatsApp needs for first-contact messages."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => load(true)} loading={loading} disabled={!accountId}>
              <RefreshCw className="size-4" /> Sync with WhatsApp
            </Button>
            <Button onClick={() => setEditing({})} disabled={!accountId}>
              <Plus className="size-4" /> New template
            </Button>
          </div>
        }
      />

      {accounts && waAccounts.length === 0 ? (
        <EmptyState icon={FileText} title="No WhatsApp account connected">
          Add one on the Accounts page (include the WhatsApp Business Account ID) to manage templates.
        </EmptyState>
      ) : (
        <>
          {waAccounts.length > 1 && (
            <select className="field mb-4 !w-auto" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {waAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          )}
          {error && (
            <div className="mb-4">
              <Notice tone="error">{error}</Notice>
            </div>
          )}

          <div className="mb-3 flex flex-wrap items-end justify-between gap-2 border-b border-line">
            <div role="tablist" className="flex gap-1 overflow-x-auto">
              {groups.map((g) => (
                <button
                  key={g.key}
                  role="tab"
                  aria-selected={tab === g.key}
                  onClick={() => setTab(g.key)}
                  className={cn("whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold", tab === g.key ? "border-brand text-brand-600" : "border-transparent text-muted hover:text-ink")}
                >
                  {g.label}
                  <span className={cn("ml-1.5 rounded-full px-1.5 py-0.5 text-xs", tab === g.key ? "bg-brand-50" : "bg-white")}>{g.rows.length}</span>
                </button>
              ))}
            </div>
            <div className="relative mb-2">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input className="field !w-56 !pl-9" placeholder="Search templates" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
          <p className="mb-3 text-xs text-muted">{current.note}</p>

          {rows === null ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton h-24" />
              ))}
            </div>
          ) : shown.length === 0 ? (
            <EmptyState icon={FileText} title={q ? "No template matches" : `No ${current.label.toLowerCase()} templates`}>
              {!q && (
                <Button className="mt-3" onClick={() => setEditing({})}>
                  <Plus className="size-4" /> New template
                </Button>
              )}
            </EmptyState>
          ) : (
            <div className="space-y-3">
              {shown.map((t) => (
                <Card key={rowKey(t)} className="flex items-start gap-3 !p-4">
                  <button className="min-w-0 flex-1 text-left" onClick={() => setPreview(t)} title="Preview">
                    <p className="truncate font-semibold">
                      {t.name || "(unnamed draft)"} <span className="font-normal text-muted">· {t.language} · {t.category.toLowerCase()}</span>
                    </p>
                    <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-sm text-muted">{t.body}</p>
                    {t.rejectedReason && <p className="mt-1 text-xs font-medium text-red-600">Rejected: {t.rejectedReason}</p>}
                    {mediaHeader(t) && <p className="mt-1 text-xs text-amber-700">Has a {t.headerType.toLowerCase()} header — edit it in WhatsApp Manager.</p>}
                  </button>
                  <div className="flex shrink-0 items-center">
                    {t.draftId && (
                      <Button className="mr-1 !px-3 !py-2" loading={busy === `sub-${rowKey(t)}`} onClick={() => submitDraft(t)}>
                        <Send className="size-4" /> Submit
                      </Button>
                    )}
                    <button className={iconBtn} title="Preview" aria-label="Preview" onClick={() => setPreview(t)}>
                      <Eye className="size-4" />
                    </button>
                    <button className={iconBtn} title="Edit" aria-label="Edit" disabled={mediaHeader(t) || t.status === "PENDING"} onClick={() => setEditing({ t })}>
                      <Pencil className="size-4" />
                    </button>
                    <button className={iconBtn} title="Copy as a new draft" aria-label="Copy" onClick={() => setEditing({ t, copy: true })}>
                      <Copy className="size-4" />
                    </button>
                    <button className={cn(iconBtn, "hover:!text-red-600")} title="Delete" aria-label="Delete" onClick={() => setDel(t)}>
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {editing && accountId && (
        <WaTemplateEditor
          accountId={accountId}
          template={editing.t}
          copy={editing.copy}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            const wasDraftSave = editing.t?.draftId && !editing.copy
            setEditing(null)
            await load()
            setTab(wasDraftSave ? "drafts" : "waiting")
          }}
        />
      )}

      {preview && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={() => setPreview(null)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <p className="truncate font-semibold">{preview.name}</p>
              <button onClick={() => setPreview(null)} aria-label="Close" className="rounded-lg p-1 hover:bg-canvas">
                <X className="size-5" />
              </button>
            </div>
            <WaPreview headerText={preview.headerText} body={fillBlanks(preview.body, preview.samples)} footer={preview.footer} buttons={preview.buttons} />
          </div>
        </div>
      )}

      {del && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={() => setDel(null)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
            <p className="text-lg font-bold">Delete “{del.name}”?</p>
            <p className="mt-2 text-sm text-muted">
              {del.draftId
                ? "This draft is only saved in SocialHub."
                : "It is deleted from WhatsApp too. WhatsApp will not let you reuse this name for 30 days, and any send using it will stop working."}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setDel(null)}>
                Keep it
              </Button>
              <Button variant="danger" loading={busy === "del"} onClick={remove}>
                {del.draftId ? "Delete draft" : "Delete from WhatsApp too"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
