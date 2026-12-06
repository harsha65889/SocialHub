"use client"

import { ExternalLink, Phone, Reply } from "lucide-react"
import type { WaTemplateButton } from "@/lib/wa-templates"

export const fillBlanks = (text: string, samples: string[]) =>
  text.replace(/\{\{\s*(\d+)\s*\}\}/g, (_, n) => samples[Number(n) - 1]?.trim() || `{{${n}}}`)

/** A WhatsApp-style bubble: header, body, footer and buttons, with *bold*, _italic_ and ~strike~ rendered. */
function styled(text: string) {
  const html = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/\*(.+?)\*/g, "<b>$1</b>")
    .replace(/_(.+?)_/g, "<i>$1</i>")
    .replace(/~(.+?)~/g, "<s>$1</s>")
  return <span dangerouslySetInnerHTML={{ __html: html }} />
}

export function WaPreview({
  headerText,
  body,
  footer,
  buttons = [],
}: {
  headerText?: string
  body: string
  footer?: string
  buttons?: WaTemplateButton[]
}) {
  return (
    <div className="rounded-2xl bg-[#e7ddd0] p-4">
      <div className="max-w-[320px] rounded-xl rounded-tl-sm bg-white p-3 text-sm shadow">
        {headerText && <p className="mb-1 font-bold">{headerText}</p>}
        <p className="whitespace-pre-wrap leading-relaxed">{styled(body || "Your message appears here…")}</p>
        {footer && <p className="mt-1.5 text-xs text-gray-500">{footer}</p>}
        <p className="mt-1 text-right text-[10px] text-gray-400">10:30</p>
      </div>
      {buttons.filter((b) => b.text).map((b, i) => (
        <div key={i} className="mt-1 flex max-w-[320px] items-center justify-center gap-1.5 rounded-xl bg-white py-2 text-sm font-semibold text-[#0a7cff] shadow">
          {b.type === "URL" ? <ExternalLink className="size-3.5" /> : b.type === "PHONE_NUMBER" ? <Phone className="size-3.5" /> : <Reply className="size-3.5" />}
          {b.text}
        </div>
      ))}
    </div>
  )
}
