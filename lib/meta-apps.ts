/**
 * lib/meta-apps.ts — a Meta app holds one or more access tokens. The Facebook Pages and Instagram business
 * accounts behind those tokens are discovered automatically (on save, on demand, and by /api/cron/meta-sync),
 * so channels never have to be typed in. Same idea as the original project's Meta bundles.
 */
import { requireSession, scopeFilter, scopeWorkspace } from "@/lib/auth"
import { connectMongoDB } from "@/lib/mongodb"
import { decryptText, encryptText } from "@/lib/encryption"
import { extractHttpError, messageFromError } from "@/lib/http"
import { AccountModel, MetaAppModel } from "@/models"

export type MetaAppDTO = {
  id: string
  name: string
  description: string
  tokenCount: number
  graphVersion: string
  lastSyncAt: string | null
  lastError: string | null
  facebookCount: number
  instagramCount: number
}

export type MetaAppInput = {
  id?: string
  name: string
  description?: string
  /** One token per line or comma-separated. Blank when editing = keep the saved tokens. */
  tokens?: string
  graphVersion?: string
}

export const splitTokens = (raw: string) =>
  [...new Set(String(raw || "").split(/[\s,]+/).map((t) => t.trim()).filter((t) => t.length > 20))]

async function db() {
  if (!(await connectMongoDB())) throw new Error("Database is not reachable. Check MONGODB_URI.")
}

export async function listMetaApps(): Promise<MetaAppDTO[]> {
  if (!(await connectMongoDB())) return []
  const ws = await scopeWorkspace()
  const rows = await MetaAppModel.find(ws ? { workspaceId: ws } : {}).sort({ createdAt: -1 }).lean()
  return rows.map((r) => ({
    id: String(r._id),
    name: r.name,
    description: r.description || "",
    tokenCount: r.tokens.length,
    graphVersion: r.graphVersion,
    lastSyncAt: r.lastSyncAt ? new Date(r.lastSyncAt).toISOString() : null,
    lastError: r.lastError || null,
    facebookCount: r.facebookCount,
    instagramCount: r.instagramCount,
  }))
}

type Page = {
  id: string
  name?: string
  username?: string
  access_token?: string
  instagram_business_account?: { id: string; username?: string; name?: string }
}

async function fetchPages(token: string, version: string): Promise<Page[]> {
  const pages: Page[] = []
  let url: string | undefined =
    `https://graph.facebook.com/${version}/me/accounts?limit=100&fields=id,name,username,access_token,instagram_business_account{id,username,name}`
  for (let i = 0; url && i < 20; i++) {
    const res: Response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
    if (!res.ok) throw new Error(await extractHttpError(res, "Meta"))
    const json = (await res.json()) as { data?: Page[]; paging?: { next?: string } }
    pages.push(...(json.data || []))
    url = json.paging?.next
  }
  return pages
}

/** Finds every Facebook Page and linked Instagram account behind the app's tokens and saves them as channels. */
export async function syncMetaApp(id: string): Promise<{ facebook: number; instagram: number; error?: string }> {
  await db()
  const ws = await scopeWorkspace()
  const app = await MetaAppModel.findById(id)
  if (!app || (ws && app.workspaceId !== ws)) throw new Error("Meta app not found")
  const tokens = app.tokens.map((t) => decryptText(t)).filter(Boolean)
  const seen = new Set<string>()
  let facebook = 0
  let instagram = 0
  const errors: string[] = []

  for (const token of tokens) {
    try {
      for (const page of await fetchPages(token, app.graphVersion)) {
        if (!page.access_token) continue
        const common = { workspaceId: app.workspaceId, accessToken: encryptText(page.access_token), pageId: page.id, source: "meta" as const, metaAppId: String(app._id), active: true }
        if (!seen.has(`facebook:${page.id}`)) {
          seen.add(`facebook:${page.id}`)
          await AccountModel.findOneAndUpdate(
            { workspaceId: app.workspaceId, platform: "facebook", externalId: page.id },
            { $set: { ...common, name: page.name || page.id, username: page.username || undefined } },
            { upsert: true }
          )
          facebook += 1
        }
        const ig = page.instagram_business_account
        if (ig && !seen.has(`instagram:${ig.id}`)) {
          seen.add(`instagram:${ig.id}`)
          await AccountModel.findOneAndUpdate(
            { workspaceId: app.workspaceId, platform: "instagram", externalId: ig.id },
            { $set: { ...common, name: ig.name || ig.username || ig.id, username: ig.username || undefined } },
            { upsert: true }
          )
          instagram += 1
        }
      }
    } catch (error) {
      errors.push(messageFromError(error))
    }
  }

  // channels this app used to have but no longer returns are switched off (their history stays)
  const keep = [...seen].map((k) => k.split(":")[1])
  if (errors.length === 0) {
    await AccountModel.updateMany({ metaAppId: String(app._id), externalId: { $nin: keep } }, { $set: { active: false } })
  }

  app.lastSyncAt = new Date()
  app.lastError = errors[0]
  app.facebookCount = facebook
  app.instagramCount = instagram
  await app.save()
  return { facebook, instagram, error: errors[0] }
}

export async function syncAllMetaApps() {
  await db()
  const ws = await scopeWorkspace()
  const apps = await MetaAppModel.find(ws ? { workspaceId: ws } : {}).select("_id name").lean()
  const results: { name: string; facebook: number; instagram: number; error?: string }[] = []
  for (const app of apps) {
    try {
      results.push({ name: app.name, ...(await syncMetaApp(String(app._id))) })
    } catch (error) {
      results.push({ name: app.name, facebook: 0, instagram: 0, error: messageFromError(error) })
    }
  }
  return results
}

export async function saveMetaApp(input: MetaAppInput) {
  await db()
  const { workspaceId } = await requireSession()
  const name = input.name.trim()
  if (!name) throw new Error("Meta app name is required")
  const tokens = splitTokens(input.tokens || "")
  const version = (input.graphVersion || "v25.0").trim()
  if (!/^v\d+\.\d+$/.test(version)) throw new Error("Graph API version looks like v25.0")

  let id = input.id
  if (id) {
    const existing = await MetaAppModel.findOne({ _id: id, ...(await scopeFilter()) })
    if (!existing) throw new Error("Meta app not found")
    existing.name = name
    existing.description = input.description?.trim() || undefined
    existing.graphVersion = version
    if (tokens.length) existing.tokens = tokens.map((t) => encryptText(t))
    await existing.save()
  } else {
    if (tokens.length === 0) throw new Error("Paste at least one META_ACCESS_TOKEN")
    const doc = await MetaAppModel.create({ workspaceId, name, description: input.description?.trim() || undefined, tokens: tokens.map((t) => encryptText(t)), graphVersion: version })
    id = String(doc._id)
  }
  return { id, sync: await syncMetaApp(id) }
}

export async function deleteMetaApp(id: string) {
  await db()
  const owned = await MetaAppModel.findOneAndDelete({ _id: id, ...(await scopeFilter()) })
  if (owned) await AccountModel.updateMany({ workspaceId: owned.workspaceId, metaAppId: id }, { $set: { active: false } })
}
