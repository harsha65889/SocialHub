/**
 * lib/messaging.ts — sends one message to one recipient on the chosen platform.
 *
 *  WhatsApp  → Cloud API (free text inside the 24h window, or an approved template)
 *  Instagram → Messenger API for Instagram (DM to an IGSID)
 *  Facebook  → Messenger Send API (message to a PSID)
 *  Email     → SMTP with the account's own email user + password
 *  YouTube   → no DMs exist, so the wish is posted as a comment on a video
 */
import nodemailer from "nodemailer"
import { parsePhoneNumberFromString } from "libphonenumber-js/min"
import { getAccountCredentials, getYouTubeAccessToken, type AccountCredentials } from "@/lib/accounts"
import { extractHttpError, fetchGraph, graphBase, whatsappGraphBase } from "@/lib/http"

export type SendOptions = {
  /** WhatsApp only: send an approved template instead of free text. */
  template?: { name: string; language: string; params: string[] }
  /** Optional image to send along (WhatsApp, Instagram, Facebook). */
  imageUrl?: string
  /** Email only. */
  subject?: string
}

export type SendOutcome = { externalId?: string }

export function toWhatsAppNumber(phone: string): string {
  const raw = String(phone || "").trim()
  const digits = raw.replace(/\D/g, "")
  const parsed = parsePhoneNumberFromString(raw.startsWith("+") ? raw : `+${digits}`)
  if (!parsed || !parsed.isValid()) {
    throw new Error(`"${raw}" is not a valid international phone number (use +91…)`)
  }
  return parsed.number.replace("+", "")
}

export function extractYouTubeVideoId(input: string): string {
  const value = input.trim()
  const match =
    value.match(/[?&]v=([\w-]{11})/) ||
    value.match(/youtu\.be\/([\w-]{11})/) ||
    value.match(/youtube\.com\/(?:shorts|embed|live)\/([\w-]{11})/)
  if (match) return match[1]
  if (/^[\w-]{11}$/.test(value)) return value
  throw new Error(`"${value}" is not a valid YouTube video ID or link`)
}

async function sendWhatsApp(account: AccountCredentials, to: string, text: string, opts: SendOptions) {
  const phone = toWhatsAppNumber(to)
  let payload: Record<string, unknown>

  if (opts.template?.name) {
    payload = {
      messaging_product: "whatsapp",
      to: phone,
      type: "template",
      template: {
        name: opts.template.name,
        language: { code: opts.template.language || "en" },
        ...(opts.template.params.length
          ? {
              components: [
                {
                  type: "body",
                  parameters: opts.template.params.map((p) => ({ type: "text", text: p.slice(0, 1024) })),
                },
              ],
            }
          : {}),
      },
    }
  } else if (opts.imageUrl) {
    payload = { messaging_product: "whatsapp", to: phone, type: "image", image: { link: opts.imageUrl, caption: text.slice(0, 1024) } }
  } else {
    payload = { messaging_product: "whatsapp", to: phone, type: "text", text: { body: text, preview_url: true } }
  }

  const json = await fetchGraph<{ messages?: { id: string }[] }>(`${whatsappGraphBase(account.waApiUrl)}/${account.externalId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${account.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
  return { externalId: json.messages?.[0]?.id }
}

async function sendEmail(account: AccountCredentials, to: string, text: string, opts: SendOptions) {
  const address = to.trim()
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) throw new Error(`"${address}" is not a valid email address`)
  if (!account.smtpHost) throw new Error(`${account.name} has no SMTP host. Edit the email account on the Accounts page.`)
  const transport = nodemailer.createTransport({
    host: account.smtpHost,
    port: account.smtpPort,
    secure: account.smtpPort === 465,
    auth: { user: account.username, pass: account.accessToken },
  })
  const escape = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;white-space:pre-wrap">${escape(text)}</div>${
    opts.imageUrl ? `<p><img src="${escape(opts.imageUrl)}" alt="" style="max-width:100%;border-radius:12px" /></p>` : ""
  }`
  const info = await transport.sendMail({
    from: account.name && account.name !== account.externalId ? `"${account.name.replace(/"/g, "")}" <${account.externalId}>` : account.externalId,
    to: address,
    subject: opts.subject?.trim() || `A message from ${account.name}`,
    text,
    html,
  })
  return { externalId: info.messageId }
}

async function sendMessenger(account: AccountCredentials, recipientId: string, text: string, opts: SendOptions) {
  // Instagram DMs and Messenger both use the /{account-id}/messages edge with the account's token.
  const messageBody: Record<string, unknown> = opts.imageUrl
    ? { attachment: { type: "image", payload: { url: opts.imageUrl, is_reusable: true } } }
    : { text }

  const send = (message: Record<string, unknown>) =>
    fetchGraph<{ message_id?: string }>(`${graphBase()}/${account.externalId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${account.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        recipient: { id: recipientId },
        message,
        ...(account.platform === "facebook" ? { messaging_type: "RESPONSE" } : {}),
      }),
    })

  const first = await send(messageBody)
  // A picture cannot carry text in Messenger, so the text follows as a second message.
  if (opts.imageUrl && text) await send({ text })
  return { externalId: first.message_id }
}

async function sendYouTubeComment(account: AccountCredentials, videoRef: string, text: string) {
  const videoId = extractYouTubeVideoId(videoRef)
  const token = await getYouTubeAccessToken(account)
  const res = await fetch("https://www.googleapis.com/youtube/v3/commentThreads?part=snippet", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      snippet: { videoId, topLevelComment: { snippet: { textOriginal: text.slice(0, 10000) } } },
    }),
  })
  if (!res.ok) throw new Error(await extractHttpError(res, "YouTube comment"))
  const json = (await res.json()) as { id?: string }
  return { externalId: json.id }
}

export async function sendMessage(
  accountId: string,
  recipient: string,
  text: string,
  opts: SendOptions = {}
): Promise<SendOutcome> {
  const account = await getAccountCredentials(accountId)
  if (!account.accessToken && account.platform !== "youtube") {
    throw new Error(`${account.name} has no access token. Add one on the Accounts page.`)
  }
  switch (account.platform) {
    case "whatsapp":
      return sendWhatsApp(account, recipient, text, opts)
    case "instagram":
    case "facebook":
      return sendMessenger(account, recipient.trim(), text, opts)
    case "email":
      return sendEmail(account, recipient, text, opts)
    case "youtube":
      return sendYouTubeComment(account, recipient, text)
  }
}
