/**
 * lib/platforms.ts — the four supported platforms and what each one can do.
 * Safe to import from both server and client code (no secrets, no Node APIs).
 */

export type PlatformId = "instagram" | "facebook" | "whatsapp" | "youtube" | "email"

export type PlatformMeta = {
  id: PlatformId
  name: string
  /** Brand colour used for chips and charts. */
  color: string
  /** Soft tint of the brand colour used for backgrounds. */
  tint: string
  canMessage: boolean
  canPost: boolean
  /** What the "recipient" field means when sending a message on this platform. */
  recipientLabel: string
  recipientHint: string
  messageNote: string
  postNote: string
}

export const PLATFORMS: Record<PlatformId, PlatformMeta> = {
  instagram: {
    id: "instagram",
    name: "Instagram",
    color: "#e1306c",
    tint: "#fdebf2",
    canMessage: true,
    canPost: true,
    recipientLabel: "Instagram-scoped user ID (IGSID)",
    recipientHint: "Name, IGSID — one per line. Only people who messaged you in the last 24 hours can receive a DM.",
    messageNote: "Sent as an Instagram DM through the Messenger API for Instagram.",
    postNote: "Photos and Reels. Media is fetched by Instagram from your public URL.",
  },
  facebook: {
    id: "facebook",
    name: "Facebook",
    color: "#1877f2",
    tint: "#e8f1fe",
    canMessage: true,
    canPost: true,
    recipientLabel: "Page-scoped user ID (PSID)",
    recipientHint: "Name, PSID — one per line. Only people who messaged your Page in the last 24 hours can receive a message.",
    messageNote: "Sent as a Messenger message from your Facebook Page.",
    postNote: "Photo and video posts on your Page. Supports native scheduling.",
  },
  whatsapp: {
    id: "whatsapp",
    name: "WhatsApp",
    color: "#25d366",
    tint: "#e6f9ee",
    canMessage: true,
    canPost: true,
    recipientLabel: "Phone number",
    recipientHint: "Name, +91 98765 43210 — one per line (international format).",
    messageNote:
      "Free-text works only inside the 24-hour customer window. For first contact, turn on 'Use approved template'.",
    postNote: "WhatsApp has no public feed, so a post is broadcast to the numbers you list.",
  },
  email: {
    id: "email",
    name: "Email",
    color: "#0f766e",
    tint: "#e0f5f2",
    canMessage: true,
    canPost: false,
    recipientLabel: "Email address",
    recipientHint: "Name, name@example.com — one per line.",
    messageNote: "Sent from your own mailbox over SMTP (email user + password / app password).",
    postNote: "",
  },
  youtube: {
    id: "youtube",
    name: "YouTube",
    color: "#ff0033",
    tint: "#ffe9ed",
    canMessage: true,
    canPost: true,
    recipientLabel: "Video ID",
    recipientHint: "Name, video ID or link — one per line. YouTube has no DMs, so the wish is posted as a comment.",
    messageNote: "YouTube has no direct messages. The wish is posted as a public comment on the video you give.",
    postNote: "Video uploads (title, description, tags, privacy, scheduling).",
  },
}

export const PLATFORM_LIST: PlatformMeta[] = Object.values(PLATFORMS)

export function isPlatformId(value: unknown): value is PlatformId {
  return typeof value === "string" && value in PLATFORMS
}

export type AccountDTO = {
  id: string
  platform: PlatformId
  name: string
  externalId: string
  username?: string
  connected: boolean
  createdAt: string
  /** Shown to the platform admin, who sees every workspace. */
  workspaceName?: string
}
