import { requireSession, scopeFilter } from "@/lib/auth"
import { NextRequest, NextResponse } from "next/server"
import { messageFromError } from "@/lib/http"
import { connectMongoDB } from "@/lib/mongodb"
import {
  createWaTemplate,
  deleteWaTemplate,
  editWaTemplate,
  listWaTemplates,
  variablesIn,
  type WaTemplate,
  type WaTemplateInput,
} from "@/lib/wa-templates"
import { WaTemplateDraftModel } from "@/models"

function inputOf(body: Record<string, unknown>): WaTemplateInput {
  return {
    name: String(body.name || "").trim(),
    language: String(body.language || "en").trim(),
    category: body.category === "UTILITY" ? "UTILITY" : "MARKETING",
    headerText: body.headerText ? String(body.headerText) : undefined,
    body: String(body.body || ""),
    samples: Array.isArray(body.samples) ? body.samples.map(String) : [],
    footer: body.footer ? String(body.footer) : undefined,
    buttons: Array.isArray(body.buttons) ? (body.buttons as WaTemplateInput["buttons"]) : [],
  }
}

function draftToTemplate(d: {
  _id: unknown
  name: string
  language: string
  category: "MARKETING" | "UTILITY"
  headerText?: string
  body: string
  samples: string[]
  footer?: string
  buttons: { type: string; text: string; url?: string; phone?: string }[]
}): WaTemplate {
  return {
    name: d.name,
    language: d.language,
    category: d.category,
    status: "DRAFT",
    headerType: d.headerText ? "TEXT" : "NONE",
    headerText: d.headerText,
    body: d.body,
    footer: d.footer,
    buttons: d.buttons as WaTemplate["buttons"],
    samples: d.samples,
    variableCount: variablesIn(d.body).length,
    usable: false,
    unusableReason: "Draft — submit it to WhatsApp first",
    draftId: String(d._id),
  }
}

/** GET ?accountId=… — templates in WhatsApp plus drafts saved in SocialHub. Metadata errors do not hide the drafts. */
export async function GET(req: NextRequest) {
  const accountId = req.nextUrl.searchParams.get("accountId") || ""
  if (!accountId) return NextResponse.json({ error: "Choose a WhatsApp account" }, { status: 400 })
  let templates: WaTemplate[] = []
  let error: string | undefined
  try {
    templates = await listWaTemplates(accountId)
  } catch (e) {
    error = messageFromError(e)
  }
  let drafts: WaTemplate[] = []
  if (await connectMongoDB()) {
    const rows = await WaTemplateDraftModel.find({ ...(await scopeFilter()), accountId }).sort({ updatedAt: -1 }).lean()
    drafts = rows.map(draftToTemplate)
  }
  if (error && drafts.length === 0) return NextResponse.json({ error }, { status: 400 })
  return NextResponse.json({ templates, drafts, warning: error })
}

/**
 * POST — action "draft": save a draft (create or update with draftId).
 *        action "submit" (default): send to WhatsApp for approval; a draftId is removed once accepted.
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>
    const accountId = String(body.accountId || "")
    if (!accountId) return NextResponse.json({ error: "Choose a WhatsApp account" }, { status: 400 })
    const input = inputOf(body)
    const draftId = body.draftId ? String(body.draftId) : ""

    if (body.action === "draft") {
      if (!(await connectMongoDB())) throw new Error("Database is not reachable. Check MONGODB_URI.")
      const { workspaceId } = await requireSession()
      const data = { workspaceId, accountId, ...input }
      const doc = draftId
        ? await WaTemplateDraftModel.findOneAndUpdate({ _id: draftId, ...(await scopeFilter()) }, data, { new: true })
        : await WaTemplateDraftModel.create(data)
      return NextResponse.json({ draftId: doc ? String(doc._id) : undefined })
    }

    const result = await createWaTemplate(accountId, input)
    if (draftId && (await connectMongoDB())) await WaTemplateDraftModel.findOneAndDelete({ _id: draftId, ...(await scopeFilter()) })
    return NextResponse.json(result)
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 400 })
  }
}

/** PUT — edit a template that is already in WhatsApp (sent for review again). */
export async function PUT(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>
    if (!body.accountId || !body.metaId) return NextResponse.json({ error: "Missing template" }, { status: 400 })
    await editWaTemplate(String(body.accountId), String(body.metaId), inputOf(body))
    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 400 })
  }
}

/** DELETE ?accountId&name&metaId — from WhatsApp, or ?draftId — a draft saved here. */
export async function DELETE(req: NextRequest) {
  try {
    const p = req.nextUrl.searchParams
    const draftId = p.get("draftId")
    if (draftId) {
      if (!(await connectMongoDB())) throw new Error("Database is not reachable. Check MONGODB_URI.")
      await WaTemplateDraftModel.findOneAndDelete({ _id: draftId, ...(await scopeFilter()) })
      return NextResponse.json({ ok: true })
    }
    const accountId = p.get("accountId")
    const name = p.get("name")
    const metaId = p.get("metaId")
    if (!accountId || !name || !metaId) return NextResponse.json({ error: "Missing template" }, { status: 400 })
    await deleteWaTemplate(accountId, name, metaId)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 400 })
  }
}
