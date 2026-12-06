/**
 * lib/wa-templates.ts — WhatsApp message templates: list from Meta, validate and create (submit for approval).
 * Ported from the original project's lib/wa-campaigns (meta.ts listTemplates/createTemplate, rules.ts
 * templateProblems/templateForMeta/templateFromMeta), trimmed to text templates with an optional
 * text header, footer and quick-reply / link buttons.
 */
import { getAccountCredentials } from "@/lib/accounts"
import { extractHttpError, whatsappGraphBase } from "@/lib/http"

export type WaTemplateButton = { type: "QUICK_REPLY" | "URL" | "PHONE_NUMBER"; text: string; url?: string; phone?: string }

export type WaTemplate = {
  id?: string
  name: string
  language: string
  category: "MARKETING" | "UTILITY"
  status: string
  rejectedReason?: string
  headerType: string
  headerText?: string
  body: string
  footer?: string
  buttons: WaTemplateButton[]
  /** Example value for each {{n}} (index 0 = {{1}}). */
  samples: string[]
  /** Number of {{n}} blanks in the body. */
  variableCount: number
  /** Set for a draft saved in SocialHub (not yet in WhatsApp). */
  draftId?: string
  /** True when this app can send it (approved, no media header, no dynamic button links). */
  usable: boolean
  unusableReason?: string
}

export type WaTemplateInput = {
  name: string
  language: string
  category: "MARKETING" | "UTILITY"
  headerText?: string
  body: string
  /** Sample value for each {{n}} (index 0 = {{1}}). Meta requires them for approval. */
  samples: string[]
  footer?: string
  buttons?: WaTemplateButton[]
}

export const TEMPLATE_NAME = /^[a-z0-9_]{1,512}$/
export const variablesIn = (text: string) =>
  [...new Set([...String(text || "").matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((m) => Number(m[1])))]

export function templateProblems(t: WaTemplateInput): string[] {
  const p: string[] = []
  if (!TEMPLATE_NAME.test(t.name)) p.push("Name: lowercase letters, numbers and _ only (e.g. birthday_wish)")
  if (!/^[a-z]{2,3}(_[A-Z]{2})?$/.test(t.language)) p.push("Language: a WhatsApp language code such as en, en_US, hi or te")
  if (!["MARKETING", "UTILITY"].includes(t.category)) p.push("Category: Marketing or Utility")
  const body = String(t.body || "")
  if (!body.trim()) p.push("The message body is empty")
  if (body.length > 1024) p.push("The body is longer than 1,024 characters")
  const vars = variablesIn(body).sort((a, b) => a - b)
  if (vars.some((v, i) => v !== i + 1)) p.push("Variables must be numbered {{1}}, {{2}}, {{3}}… without gaps")
  vars.forEach((v) => {
    if (!String(t.samples?.[v - 1] || "").trim()) p.push(`Give a sample value for {{${v}}}`)
  })
  if (/^\s*\{\{\d+\}\}|\{\{\d+\}\}\s*$/.test(body)) p.push("The body may not start or end with a variable")
  if ((t.headerText || "").length > 60) p.push("Header text is longer than 60 characters")
  if ((t.footer || "").length > 60) p.push("Footer is longer than 60 characters")
  const buttons = t.buttons || []
  if (buttons.length > 10) p.push("At most 10 buttons")
  for (const b of buttons) {
    if (!b.text?.trim() || b.text.length > 25) p.push("Each button needs a text of up to 25 characters")
    if (b.type === "URL" && !/^https:\/\//.test(b.url || "")) p.push(`Button "${b.text}": the link must start with https://`)
    if (b.type === "PHONE_NUMBER" && !/^\+?\d{8,15}$/.test((b.phone || "").replace(/[\s-]/g, "")))
      p.push(`Button "${b.text}": enter a phone number with country code`)
  }
  return p
}

export function templateForMeta(t: WaTemplateInput) {
  const components: Record<string, unknown>[] = []
  if (t.headerText?.trim()) components.push({ type: "HEADER", format: "TEXT", text: t.headerText.trim() })
  const vars = variablesIn(t.body)
  components.push({
    type: "BODY",
    text: t.body,
    ...(vars.length ? { example: { body_text: [vars.map((v) => t.samples[v - 1] || "")] } } : {}),
  })
  if (t.footer?.trim()) components.push({ type: "FOOTER", text: t.footer.trim() })
  if (t.buttons?.length) {
    components.push({
      type: "BUTTONS",
      buttons: t.buttons.map((b) =>
        b.type === "URL"
          ? { type: "URL", text: b.text, url: b.url }
          : b.type === "PHONE_NUMBER"
            ? { type: "PHONE_NUMBER", text: b.text, phone_number: `+${(b.phone || "").replace(/\D/g, "")}` }
            : { type: "QUICK_REPLY", text: b.text }
      ),
    })
  }
  return { name: t.name, language: t.language, category: t.category, components }
}

type MetaTemplate = {
  id?: string
  name?: string
  language?: string
  category?: string
  status?: string
  rejected_reason?: string
  components?: { type: string; format?: string; text?: string; example?: { body_text?: string[][] }; buttons?: { type: string; text: string; url?: string; phone_number?: string }[] }[]
}

function fromMeta(m: MetaTemplate): WaTemplate {
  const comps = m.components || []
  const head = comps.find((c) => c.type === "HEADER")
  const body = comps.find((c) => c.type === "BODY")
  const foot = comps.find((c) => c.type === "FOOTER")
  const btns = comps.find((c) => c.type === "BUTTONS")
  const status = String(m.status || "PENDING").toUpperCase()
  const headerType = head ? String(head.format || "TEXT").toUpperCase() : "NONE"
  const buttons: WaTemplateButton[] = (btns?.buttons || []).map((b) => ({
    type: b.type as WaTemplateButton["type"],
    text: b.text,
    url: b.url,
    phone: b.phone_number,
  }))
  const bodyText = String(body?.text || "")

  let unusableReason: string | undefined
  if (status !== "APPROVED") unusableReason = status === "PENDING" ? "Waiting for WhatsApp approval" : `Status: ${status.toLowerCase()}`
  else if (headerType !== "NONE" && headerType !== "TEXT") unusableReason = "Has an image/video/document header"
  else if (headerType === "TEXT" && /\{\{\d+\}\}/.test(head?.text || "")) unusableReason = "Header contains a variable"
  else if (buttons.some((b) => b.type === "URL" && /\{\{1\}\}/.test(b.url || ""))) unusableReason = "Has a dynamic link button"

  return {
    id: m.id,
    name: String(m.name || ""),
    language: String(m.language || ""),
    category: (String(m.category || "MARKETING").toUpperCase() === "UTILITY" ? "UTILITY" : "MARKETING") as WaTemplate["category"],
    status,
    rejectedReason: m.rejected_reason && m.rejected_reason !== "NONE" ? m.rejected_reason : undefined,
    headerType,
    headerText: head?.text,
    body: bodyText,
    footer: foot?.text,
    buttons,
    samples: body?.example?.body_text?.[0] || [],
    variableCount: variablesIn(bodyText).length,
    usable: !unusableReason,
    unusableReason,
  }
}

async function wabaOf(accountId: string) {
  const account = await getAccountCredentials(accountId)
  if (account.platform !== "whatsapp") throw new Error("Choose a WhatsApp account")
  if (!account.wabaId) {
    throw new Error("This WhatsApp account has no Business Account ID. Add it on the Accounts page.")
  }
  return { token: account.accessToken, wabaId: account.wabaId, api: whatsappGraphBase(account.waApiUrl) }
}

/** Every template in the WhatsApp Business Account, newest first. */
export async function listWaTemplates(accountId: string): Promise<WaTemplate[]> {
  const { token, wabaId, api } = await wabaOf(accountId)
  const all: MetaTemplate[] = []
  let url: string | undefined =
    `${api}/${wabaId}/message_templates?fields=id,name,language,status,category,components,rejected_reason&limit=100`
  for (let page = 0; url && page < 20; page++) {
    const res: Response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
    if (!res.ok) throw new Error(await extractHttpError(res, "WhatsApp templates"))
    const json = (await res.json()) as { data?: MetaTemplate[]; paging?: { next?: string } }
    all.push(...(json.data || []))
    url = json.paging?.next
  }
  return all.map(fromMeta).sort((a, b) => Number(b.status === "APPROVED") - Number(a.status === "APPROVED") || a.name.localeCompare(b.name))
}

/** Submits a new template to WhatsApp for approval (usually reviewed within minutes to 24 hours). */
export async function createWaTemplate(accountId: string, input: WaTemplateInput): Promise<{ id?: string; status: string }> {
  const problems = templateProblems(input)
  if (problems.length) throw new Error(problems.join(" · "))
  const { token, wabaId, api } = await wabaOf(accountId)
  const res = await fetch(`${api}/${wabaId}/message_templates`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(templateForMeta(input)),
  })
  if (!res.ok) throw new Error(await extractHttpError(res, "WhatsApp template"))
  const json = (await res.json()) as { id?: string; status?: string }
  return { id: json.id, status: String(json.status || "PENDING").toUpperCase() }
}

/**
 * Edits a template that is already in WhatsApp and sends it for review again. WhatsApp allows an approved
 * template to be edited about once a day (10 times a month) and never changes its name, language or
 * (once approved) category.
 */
export async function editWaTemplate(accountId: string, metaId: string, input: WaTemplateInput) {
  const problems = templateProblems(input)
  if (problems.length) throw new Error(problems.join(" · "))
  const { token, api } = await wabaOf(accountId)
  const { components } = templateForMeta(input)
  const res = await fetch(`${api}/${metaId}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ components }),
  })
  if (!res.ok) throw new Error(await extractHttpError(res, "WhatsApp template edit"))
}

/** Deletes a template from the WhatsApp Business Account. Its name cannot be reused for 30 days. */
export async function deleteWaTemplate(accountId: string, name: string, metaId: string) {
  const { token, wabaId, api } = await wabaOf(accountId)
  const res = await fetch(
    `${api}/${wabaId}/message_templates?name=${encodeURIComponent(name)}&hsm_id=${encodeURIComponent(metaId)}`,
    { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }
  )
  if (!res.ok) throw new Error(await extractHttpError(res, "WhatsApp template delete"))
}
