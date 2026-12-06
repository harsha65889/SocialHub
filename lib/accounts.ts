/**
 * lib/accounts.ts — loads connected accounts and their decrypted credentials.
 * Accounts belong to a workspace: signed-in users only see and use their own workspace's; cron jobs (no session) see all.
 */
import { connectMongoDB } from "@/lib/mongodb"
import { decryptText, encryptText } from "@/lib/encryption"
import { AccountModel, WorkspaceModel } from "@/models"
import { requireSession, scopeWorkspace } from "@/lib/auth"
import { extractHttpError } from "@/lib/http"
import type { AccountDTO, PlatformId } from "@/lib/platforms"

export type AccountCredentials = {
  id: string
  workspaceId: string
  platform: PlatformId
  name: string
  externalId: string
  username?: string
  pageId?: string
  accessToken: string
  refreshToken: string
  clientId: string
  clientSecret: string
  revenueRpm: number
  wabaId: string
  waApiUrl: string
  smtpHost: string
  smtpPort: number
}

export async function listAccounts(platform?: PlatformId): Promise<AccountDTO[]> {
  const out: AccountDTO[] = []
  const conn = await connectMongoDB()
  if (conn) {
    const ws = await scopeWorkspace()
    const rows = await AccountModel.find({ active: { $ne: false }, ...(ws ? { workspaceId: ws } : {}), ...(platform ? { platform } : {}) }).sort({ createdAt: -1 }).lean()
    const names = new Map<string, string>()
    if (!ws) {
      for (const w of await WorkspaceModel.find().lean()) names.set(String(w._id), w.name)
    }
    for (const row of rows) {
      out.push({
        workspaceName: !ws && row.workspaceId ? names.get(row.workspaceId) : undefined,
        id: String(row._id),
        platform: row.platform,
        name: row.name,
        externalId: row.externalId,
        username: row.username,
        connected: Boolean(row.accessToken || row.refreshToken),
        createdAt: new Date(row.createdAt).toISOString(),
      })
    }
  }
  return out
}

export async function getAccountCredentials(id: string): Promise<AccountCredentials> {
  const conn = await connectMongoDB()
  if (!conn) throw new Error("Database is not reachable. Check MONGODB_URI.")
  const row = await AccountModel.findById(id).lean()
  const ws = await scopeWorkspace()
  if (!row || (ws && row.workspaceId !== ws)) throw new Error("Account not found. It may have been removed.")
  return {
    id: String(row._id),
    workspaceId: row.workspaceId || "",
    platform: row.platform,
    name: row.name,
    externalId: row.externalId,
    username: row.username,
    pageId: row.pageId,
    accessToken: decryptText(row.accessToken || ""),
    refreshToken: decryptText(row.refreshToken || ""),
    clientId: decryptText(row.clientId || ""),
    clientSecret: decryptText(row.clientSecret || ""),
    revenueRpm: Number(row.revenueRpm || 0),
    wabaId: row.wabaId || "",
    waApiUrl: row.waApiUrl || "",
    smtpHost: row.smtpHost || "",
    smtpPort: row.smtpPort || 587,
  }
}

export async function createAccount(input: {
  platform: PlatformId
  name: string
  externalId: string
  username?: string
  pageId?: string
  accessToken?: string
  refreshToken?: string
  clientId?: string
  clientSecret?: string
  revenueRpm?: number
  wabaId?: string
  waApiUrl?: string
  waAppId?: string
  waVerifyToken?: string
  waAppSecret?: string
  smtpHost?: string
  smtpPort?: number
}) {
  const conn = await connectMongoDB()
  if (!conn) throw new Error("Database is not reachable. Check MONGODB_URI.")
  const { workspaceId } = await requireSession()
  const doc = await AccountModel.findOneAndUpdate(
    { workspaceId, platform: input.platform, externalId: input.externalId },
    {
      $set: {
        workspaceId,
        name: input.name,
        username: input.username || undefined,
        pageId: input.pageId || undefined,
        wabaId: input.wabaId || undefined,
        ...(input.platform === "email" ? { smtpHost: input.smtpHost, smtpPort: input.smtpPort || 587 } : {}),
        ...(input.platform === "whatsapp"
          ? {
              waApiUrl: input.waApiUrl || undefined,
              waAppId: input.waAppId || undefined,
              ...(input.waVerifyToken ? { waVerifyToken: encryptText(input.waVerifyToken) } : {}),
              ...(input.waAppSecret ? { waAppSecret: encryptText(input.waAppSecret) } : {}),
            }
          : {}),
        ...(input.accessToken ? { accessToken: encryptText(input.accessToken) } : {}),
        ...(input.refreshToken ? { refreshToken: encryptText(input.refreshToken) } : {}),
        ...(input.clientId ? { clientId: encryptText(input.clientId) } : {}),
        ...(input.clientSecret ? { clientSecret: encryptText(input.clientSecret) } : {}),
        ...(input.revenueRpm !== undefined && Number.isFinite(input.revenueRpm) ? { revenueRpm: input.revenueRpm } : {}),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  )
  return String(doc._id)
}

export async function deleteAccount(id: string) {
  const conn = await connectMongoDB()
  if (!conn) throw new Error("Database is not reachable. Check MONGODB_URI.")
  const ws = await scopeWorkspace()
  await AccountModel.findOneAndDelete({ _id: id, ...(ws ? { workspaceId: ws } : {}) })
}

/** Returns a usable YouTube access token, refreshing it when a refresh token is stored. */
export async function getYouTubeAccessToken(account: AccountCredentials): Promise<string> {
  if (account.refreshToken) {
    const { clientId, clientSecret } = account
    if (!clientId || !clientSecret) {
      throw new Error(`${account.name}: add the Google client ID and client secret for this YouTube account on the Accounts page`)
    }
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: account.refreshToken,
        grant_type: "refresh_token",
      }),
    })
    if (!res.ok) throw new Error(await extractHttpError(res, "YouTube token refresh"))
    const json = (await res.json()) as { access_token?: string }
    if (!json.access_token) throw new Error("YouTube did not return an access token")
    return json.access_token
  }
  if (account.accessToken) return account.accessToken
  throw new Error("This YouTube account has no token. Add a refresh token on the Accounts page.")
}
