"use client"

import { Download, Upload, X } from "lucide-react"
import { useMemo, useRef, useState } from "react"
import readXlsxFile from "read-excel-file"
import { toast } from "sonner"
import { Button } from "@/components/ui"
import { api } from "@/lib/utils"

/** Each row = one YouTube project with its one channel (same as the manual form). Columns match the original sheet. */
const HEADER = ["sno", "name", "client id", "client secret", "api key", "channel id", "handler", "refresh token"]
const ALIASES: Record<string, string> = {
  sno: "sno", name: "name", projectname: "name", clientid: "clientId", clientsecret: "clientSecret", clientsecrect: "clientSecret",
  apikey: "apiKey", channelid: "channelId", handler: "handle", handle: "handle", refreshtoken: "refreshToken",
}
const keyOf = (c: unknown) => ALIASES[String(c ?? "").toLowerCase().replace(/[^a-z0-9]/g, "")] || ""
const text = (c: unknown) => String(c ?? "").trim()

type Row = { line: number; name: string; clientId: string; clientSecret: string; apiKey: string; channelId: string; handle: string; refreshToken: string; error: string }
type Result = { ok: boolean; message?: string }

function parseCsv(raw: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], cell = "", quoted = false
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]
    if (quoted) {
      if (ch === '"' && raw[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ",") { row.push(cell); cell = "" }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && raw[i + 1] === "\n") i++
      row.push(cell); rows.push(row); row = []; cell = ""
    } else cell += ch
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows
}

function check(r: Omit<Row, "error">) {
  const missing = [!r.name && "name", !r.clientId && "client id", !r.clientSecret && "client secret", !r.apiKey && "api key", !r.channelId && "channel id", !r.handle && "handler", !r.refreshToken && "refresh token"].filter(Boolean)
  if (missing.length) return `Missing ${missing.join(", ")}`
  return /^UC[\w-]{20,}$/.test(r.channelId) ? "" : "Channel ID must start with UC…"
}

export function YouTubeExcelModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState("")
  const [rows, setRows] = useState<Row[]>([])
  const [results, setResults] = useState<Record<number, Result>>({})
  const [saving, setSaving] = useState(false)
  const pending = useMemo(() => rows.filter((r) => !r.error && !results[r.line]?.ok), [rows, results])

  const template = () => {
    const sample = ["1", "Health YouTube Project 1", "client_id_here", "client_secret_here", "api_key_here", "UC1234567890EXAMPLE12345", "@doctorhealthtalks", "refresh_token_here"]
    const a = document.createElement("a")
    a.href = URL.createObjectURL(new Blob([`${HEADER.join(",")}\n${sample.join(",")}\n`], { type: "text/csv" }))
    a.download = "youtube_projects_template.csv"
    a.click()
  }

  const read = async (f?: File) => {
    if (!f) return
    try {
      const n = f.name.toLowerCase()
      const sheet: unknown[][] = n.endsWith(".xlsx") ? await readXlsxFile(f) : n.endsWith(".csv") ? parseCsv(await f.text()) : (() => { throw new Error("Upload an .xlsx or .csv file") })()
      const cols = new Map<string, number>()
      ;(sheet[0] || []).forEach((c, i) => { const k = keyOf(c); if (k && !cols.has(k)) cols.set(k, i) })
      if (["name", "clientId", "clientSecret", "apiKey", "channelId", "handle", "refreshToken"].some((k) => !cols.has(k))) throw new Error("Invalid format. Download the sample and use the same columns.")
      const at = (r: unknown[], k: string) => text(r[cols.get(k)!])
      const parsed: Row[] = []
      sheet.slice(1).forEach((r, i) => {
        const base = { line: i + 2, name: at(r, "name"), clientId: at(r, "clientId"), clientSecret: at(r, "clientSecret"), apiKey: at(r, "apiKey"), channelId: at(r, "channelId"), handle: at(r, "handle"), refreshToken: at(r, "refreshToken") }
        if (!Object.values(base).slice(1).some(Boolean)) return
        parsed.push({ ...base, error: check(base) })
      })
      const seen = new Set<string>()
      parsed.forEach((r) => { if (!r.error) { if (seen.has(r.channelId)) r.error = "Same channel appears again in this file"; seen.add(r.channelId) } })
      if (!parsed.length) throw new Error("No rows found in the file")
      setFile(f.name); setRows(parsed); setResults({})
    } catch (e) {
      toast.error((e as Error).message || "Could not read the file")
    }
  }

  const saveAll = async () => {
    setSaving(true)
    let saved = 0
    for (const r of pending) {
      try {
        await api("/api/youtube-projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: r.name, clientId: r.clientId, clientSecret: r.clientSecret, apiKey: r.apiKey, channels: [{ channelId: r.channelId, handle: r.handle, refreshToken: r.refreshToken, active: true }] }),
        })
        saved++
        setResults((c) => ({ ...c, [r.line]: { ok: true } }))
      } catch (e) {
        setResults((c) => ({ ...c, [r.line]: { ok: false, message: (e as Error).message } }))
      }
    }
    setSaving(false)
    if (saved) onSaved()
    if (saved === pending.length) { toast.success(`${saved} YouTube project${saved === 1 ? "" : "s"} saved`); onClose() }
    else toast.error(`${saved} saved, ${pending.length - saved} failed. Fix those rows and upload again.`)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => !saving && onClose()}>
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between border-b border-line px-6 py-4">
          <div>
            <h2 className="text-lg font-bold">Upload YouTube Excel</h2>
            <p className="text-sm text-muted">Each row becomes one project with its one channel.</p>
          </div>
          <button onClick={onClose} disabled={saving} className="rounded-lg p-1.5 text-muted hover:bg-canvas" aria-label="Close"><X className="size-5" /></button>
        </div>
        <div className="space-y-4 overflow-y-auto px-6 py-5">
          <div className="rounded-2xl bg-canvas/60 p-4">
            <p className="text-sm font-semibold">Columns (in this order)</p>
            <p className="mt-1 text-xs text-muted">{HEADER.join(" · ")}. Every column except <b>sno</b> is required.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="secondary" onClick={template}><Download className="size-4" /> Download format</Button>
              <Button onClick={() => input.current?.click()} disabled={saving}><Upload className="size-4" /> {rows.length ? "Choose another file" : "Upload Excel"}</Button>
              <input ref={input} type="file" hidden accept=".xlsx,.csv" onChange={(e) => { read(e.target.files?.[0]); e.target.value = "" }} />
            </div>
            {file && <p className="mt-2 text-xs text-muted">{file}: {rows.length} row{rows.length === 1 ? "" : "s"}, {rows.filter((r) => !r.error).length} ready</p>}
          </div>
          {rows.length > 0 && (
            <div className="overflow-x-auto rounded-2xl border border-line">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-canvas text-xs font-bold uppercase text-muted">
                  <tr><th className="px-3 py-2">Row</th><th className="px-3 py-2">Project</th><th className="px-3 py-2">Channel ID</th><th className="px-3 py-2">Handler</th><th className="px-3 py-2">Status</th></tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const res = results[r.line]
                    const status = res?.ok ? "Saved" : res?.message || r.error || "Ready"
                    const bad = Boolean(r.error || (res && !res.ok))
                    return (
                      <tr key={r.line} className="border-t border-line">
                        <td className="px-3 py-2">{r.line}</td><td className="px-3 py-2">{r.name}</td>
                        <td className="px-3 py-2 font-mono text-xs">{r.channelId}</td><td className="px-3 py-2">{r.handle}</td>
                        <td className={`px-3 py-2 ${bad ? "text-red-600" : res?.ok ? "text-emerald-600" : "text-muted"}`}>{status}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
          <Button variant="ghost" onClick={onClose} disabled={saving}>Close</Button>
          <Button onClick={saveAll} loading={saving} disabled={!pending.length}>Save {pending.length || ""} project{pending.length === 1 ? "" : "s"}</Button>
        </div>
      </div>
    </div>
  )
}
