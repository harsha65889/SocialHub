/** lib/http.ts — small fetch helpers shared by every platform integration. */

export function messageFromError(error: unknown): string {
  if (error instanceof Error) return error.message
  return typeof error === "string" ? error : "Unknown error"
}

export async function extractHttpError(res: Response, label: string): Promise<string> {
  const text = await res.text().catch(() => "")
  try {
    const json = JSON.parse(text)
    const msg = json?.error?.message || json?.error_description || json?.error?.errors?.[0]?.message
    if (msg) return `${label}: ${msg}`
  } catch {
    // not JSON
  }
  return `${label}: ${res.status} ${text.slice(0, 300)}`
}

/** Calls the Facebook Graph API (also used for Instagram and the WhatsApp Cloud API). */
export async function fetchGraph<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: "no-store", ...init })
  if (!res.ok) throw new Error(await extractHttpError(res, "Meta API"))
  return (await res.json()) as T
}

export const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function graphBase(): string {
  return `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v25.0"}`
}

export function whatsappGraphBase(apiUrl?: string): string {
  // WHATSAPP_API_URL (e.g. https://graph.facebook.com/v25.0) wins when set
  const custom = String(apiUrl || process.env.WHATSAPP_API_URL || "").trim().replace(/\/+$/, "")
  if (custom) return custom
  return `https://graph.facebook.com/${process.env.WHATSAPP_GRAPH_VERSION || process.env.META_GRAPH_VERSION || "v25.0"}`
}

/** Public base URL of this app (what Instagram/Facebook use to download uploaded media). */
export function publicBaseUrl(): string {
  // On Vercel the deployment domain is provided automatically; PUBLIC_BASE_URL is only an optional override (e.g. a local tunnel).
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
  const raw = process.env.PUBLIC_BASE_URL || (vercel ? `https://${vercel}` : "")
  return String(raw).replace(/\/+$/, "")
}
