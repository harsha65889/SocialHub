"use client"

import { Download, FileSpreadsheet } from "lucide-react"
import readXlsxFile from "read-excel-file"
import { useRef } from "react"
import { toast } from "sonner"
import type { PlatformId } from "@/lib/platforms"

/** 10-digit WhatsApp numbers without a country code get this prefix. */
const DEFAULT_COUNTRY_CODE = "91"

type Cell = string | number | boolean | Date | null | undefined

const cellText = (c: Cell): string => (c === null || c === undefined ? "" : String(c).trim())

function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ""
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"'
        i++
      } else quoted = !quoted
    } else if ((ch === "," || ch === ";" || ch === "\t") && !quoted) {
      out.push(cur.trim())
      cur = ""
    } else cur += ch
  }
  out.push(cur.trim())
  return out
}

async function readRows(file: File): Promise<string[][]> {
  const name = file.name.toLowerCase()
  if (name.endsWith(".xlsx")) {
    const rows = await readXlsxFile(file)
    return rows.map((r) => r.map((c) => cellText(c as Cell)))
  }
  if (name.endsWith(".csv") || name.endsWith(".txt")) {
    const text = await file.text()
    return text
      .split(/\r?\n/)
      .filter((l) => l.trim())
      .map(splitCsvLine)
  }
  throw new Error("Upload an .xlsx, .csv or .txt file")
}

function normalizeContact(raw: string, platform: PlatformId): string {
  if (platform !== "whatsapp") return raw
  const digits = raw.replace(/[^\d+]/g, "")
  if (digits.startsWith("+")) return digits
  if (digits.length === 10) return `+${DEFAULT_COUNTRY_CODE}${digits}`
  return `+${digits}`
}

/** Turns spreadsheet rows into "Name, contact" lines. Understands a header row (Name / Phone / ID …). */
export function rowsToLines(rows: string[][], platform: PlatformId): string[] {
  if (rows.length === 0) return []
  const header = rows[0].map((h) => h.toLowerCase())
  const isContactHeader = (h: string) => /phone|mobile|number|whatsapp|contact|email|mail|id|igsid|psid/.test(h) && !/name/.test(h)
  const nameIdx = header.findIndex((h) => /name/.test(h))
  const contactIdx = header.findIndex(isContactHeader)
  const hasHeader = nameIdx >= 0 || contactIdx >= 0

  const body = hasHeader ? rows.slice(1) : rows
  const lines: string[] = []
  for (const row of body) {
    let name = ""
    let contact = ""
    if (hasHeader) {
      name = nameIdx >= 0 ? row[nameIdx] || "" : ""
      contact = contactIdx >= 0 ? row[contactIdx] || "" : row.find((c, i) => i !== nameIdx && c) || ""
    } else if (row.length >= 2) {
      name = row[0]
      contact = row[1]
    } else {
      contact = row[0] || ""
    }
    if (!contact) continue
    lines.push(`${name.replace(/,/g, " ")}, ${normalizeContact(contact, platform)}`)
  }
  return lines
}

export function RecipientUpload({ platform, onLines }: { platform: PlatformId; onLines: (lines: string[]) => void }) {
  const ref = useRef<HTMLInputElement>(null)

  const handle = async (file: File | undefined) => {
    if (!file) return
    try {
      const lines = rowsToLines(await readRows(file), platform)
      if (lines.length === 0) {
        toast.error("No contacts found. Use columns Name and Phone (or ID).")
        return
      }
      onLines(lines)
      toast.success(`Added ${lines.length} ${lines.length === 1 ? "contact" : "contacts"} from ${file.name}`)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      if (ref.current) ref.current.value = ""
    }
  }

  const sample = () => {
    const contactHeader = platform === "whatsapp" ? "Phone" : platform === "email" ? "Email" : "ID"
    const example = platform === "whatsapp" ? "+91 98765 43210" : platform === "email" ? "priya@example.com" : "1234567890123"
    const blob = new Blob([`Name,${contactHeader}\nPriya,${example}\nRavi,${example}\n`], { type: "text/csv" })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = `recipients-sample-${platform}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className="mb-2 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => ref.current?.click()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold hover:bg-brand-50"
      >
        <FileSpreadsheet className="size-3.5 text-mint" /> Upload Excel / CSV
      </button>
      <button type="button" onClick={sample} className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline">
        <Download className="size-3.5" /> Sample file
      </button>
      {platform === "whatsapp" && <span className="text-[11px] text-muted">10-digit numbers get +{DEFAULT_COUNTRY_CODE} added.</span>}
      <input ref={ref} type="file" hidden accept=".xlsx,.csv,.txt" onChange={(e) => handle(e.target.files?.[0])} />
    </div>
  )
}
