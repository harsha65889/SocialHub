/**
 * models/index.ts — Mongoose models (same pattern as the original project's models/*.js).
 */
import mongoose, { Schema, type Model } from "mongoose"

function model<T>(name: string, schema: Schema<T>): Model<T> {
  return (mongoose.models[name] as Model<T>) || mongoose.model<T>(name, schema)
}

/* ───────────────────────── Connected accounts ───────────────────────── */

export interface IAccount {
  /** The workspace (owner + their managers) this record belongs to. */
  workspaceId?: string
  platform: "instagram" | "facebook" | "whatsapp" | "youtube" | "email"
  name: string
  /** Instagram business id / Facebook page id / WhatsApp phone-number id / YouTube channel id. */
  externalId: string
  username?: string
  /** Encrypted long-lived access token (Meta, WhatsApp) or YouTube access token. */
  accessToken?: string
  /** Encrypted YouTube refresh token. */
  refreshToken?: string
  /** YouTube OAuth client (encrypted), stored per account like the original project. */
  clientId?: string
  clientSecret?: string
  /** YouTube: USD per 1000 views, used to estimate revenue when YouTube Analytics revenue is unavailable. */
  revenueRpm?: number
  /** WhatsApp Business Account ID (needed to list and create message templates). */
  wabaId?: string
  /** WhatsApp: API base URL override, Meta app id, and the webhook verify token / app secret (encrypted). */
  waApiUrl?: string
  /** Email: SMTP server. The email user is `username`, the password is `accessToken` (encrypted), the from-address is `externalId`. */
  smtpHost?: string
  smtpPort?: number
  waAppId?: string
  waVerifyToken?: string
  waAppSecret?: string
  /** Facebook page id linked to an Instagram account (used to find the page token). */
  pageId?: string
  /** false = no longer found in its Meta app / removed from its YouTube project. */
  active?: boolean
  source?: "manual" | "meta" | "youtube"
  metaAppId?: string
  youtubeProjectId?: string
  createdAt: Date
}

const AccountSchema = new Schema<IAccount>(
  {
    workspaceId: { type: String, index: true },
    platform: { type: String, enum: ["instagram", "facebook", "whatsapp", "youtube", "email"], required: true, index: true },
    name: { type: String, required: true, trim: true },
    externalId: { type: String, required: true, trim: true },
    username: { type: String, trim: true },
    accessToken: { type: String },
    refreshToken: { type: String },
    wabaId: { type: String, trim: true },
    waApiUrl: { type: String, trim: true },
    smtpHost: { type: String, trim: true },
    smtpPort: { type: Number },
    waAppId: { type: String, trim: true },
    waVerifyToken: { type: String },
    waAppSecret: { type: String },
    clientId: { type: String },
    clientSecret: { type: String },
    revenueRpm: { type: Number },
    pageId: { type: String, trim: true },
    active: { type: Boolean, default: true },
    source: { type: String, enum: ["manual", "meta", "youtube"], default: "manual" },
    metaAppId: { type: String, index: true },
    youtubeProjectId: { type: String, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: true } }
)
AccountSchema.index({ workspaceId: 1, platform: 1, externalId: 1 }, { unique: true })
export const AccountModel = model<IAccount>("Account", AccountSchema)

/* ───────────────────────── Messages ───────────────────────── */

export interface IMessageLog {
  /** The workspace (owner + their managers) this record belongs to. */
  workspaceId?: string
  platform: IAccount["platform"]
  accountId: string
  accountName: string
  category: string
  recipientName: string
  recipient: string
  body: string
  status: "sent" | "delivered" | "read" | "failed"
  externalId?: string
  error?: string
  createdAt: Date
}

const MessageLogSchema = new Schema<IMessageLog>(
  {
    workspaceId: { type: String, index: true },
    platform: { type: String, required: true, index: true },
    accountId: { type: String, required: true },
    accountName: { type: String, default: "" },
    category: { type: String, default: "custom" },
    recipientName: { type: String, default: "" },
    recipient: { type: String, required: true },
    body: { type: String, required: true },
    status: { type: String, enum: ["sent", "delivered", "read", "failed"], default: "sent", index: true },
    externalId: { type: String, index: true },
    error: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: true } }
)
export const MessageLogModel = model<IMessageLog>("MessageLog", MessageLogSchema)

/* ───────────────────────── Posts we published ───────────────────────── */

export interface IPostTarget {
  platform: IAccount["platform"]
  accountId: string
  accountName: string
  status: "published" | "scheduled" | "failed"
  /** true when the platform itself holds the schedule (Facebook, YouTube); false when our cron publishes it. */
  native?: boolean
  externalId?: string
  url?: string
  error?: string
}

export interface IPost {
  /** The workspace (owner + their managers) this record belongs to. */
  workspaceId?: string
  title?: string
  caption: string
  hashtags: string[]
  mediaType: "image" | "video" | "text"
  /** File name inside the uploads folder (served from /media/<name>). */
  mediaFile?: string
  mediaMime?: string
  /** WhatsApp broadcast numbers. */
  recipients: string[]
  visibility?: "public" | "private" | "unlisted"
  scheduledFor?: Date
  targets: IPostTarget[]
  createdAt: Date
}

const PostSchema = new Schema<IPost>(
  {
    workspaceId: { type: String, index: true },
    title: { type: String, default: "" },
    caption: { type: String, default: "" },
    hashtags: { type: [String], default: [] },
    mediaType: { type: String, enum: ["image", "video", "text"], default: "text" },
    mediaFile: { type: String },
    mediaMime: { type: String },
    recipients: { type: [String], default: [] },
    visibility: { type: String, enum: ["public", "private", "unlisted"], default: "public" },
    scheduledFor: { type: Date, index: true },
    targets: [
      {
        _id: false,
        platform: String,
        accountId: String,
        accountName: String,
        status: { type: String, enum: ["published", "scheduled", "failed"] },
        native: Boolean,
        externalId: String,
        url: String,
        error: String,
      },
    ],
  },
  { timestamps: { createdAt: true, updatedAt: true } }
)
export const PostModel = model<IPost>("Post", PostSchema)

/* ───────────────────────── Synced content + metrics ───────────────────────── */

export interface IContentItem {
  /** The workspace (owner + their managers) this record belongs to. */
  workspaceId?: string
  platform: IAccount["platform"]
  accountId: string
  accountName: string
  externalId: string
  title: string
  type: string
  thumbnailUrl?: string
  permalink?: string
  publishedAt?: Date
  views: number
  likes: number
  comments: number
  shares: number
  saves: number
  reach: number
  revenue: number
  revenueSource: "reported" | "estimated" | "unavailable"
  syncedAt: Date
}

const ContentItemSchema = new Schema<IContentItem>(
  {
    workspaceId: { type: String, index: true },
    platform: { type: String, required: true, index: true },
    accountId: { type: String, required: true, index: true },
    accountName: { type: String, default: "" },
    externalId: { type: String, required: true },
    title: { type: String, default: "" },
    type: { type: String, default: "post" },
    thumbnailUrl: String,
    permalink: String,
    publishedAt: { type: Date, index: true },
    views: { type: Number, default: 0 },
    likes: { type: Number, default: 0 },
    comments: { type: Number, default: 0 },
    shares: { type: Number, default: 0 },
    saves: { type: Number, default: 0 },
    reach: { type: Number, default: 0 },
    revenue: { type: Number, default: 0 },
    revenueSource: { type: String, enum: ["reported", "estimated", "unavailable"], default: "unavailable" },
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
)
ContentItemSchema.index({ workspaceId: 1, platform: 1, externalId: 1 }, { unique: true })
export const ContentItemModel = model<IContentItem>("ContentItem", ContentItemSchema)

/* ───────────────────────── WhatsApp template drafts (saved here until submitted) ───────────────────────── */

export interface IWaTemplateDraft {
  /** The workspace (owner + their managers) this record belongs to. */
  workspaceId?: string
  accountId: string
  name: string
  language: string
  category: "MARKETING" | "UTILITY"
  headerText?: string
  body: string
  samples: string[]
  footer?: string
  buttons: { type: string; text: string; url?: string; phone?: string }[]
  updatedAt: Date
}

const WaTemplateDraftSchema = new Schema<IWaTemplateDraft>(
  {
    workspaceId: { type: String, index: true },
    accountId: { type: String, required: true, index: true },
    name: { type: String, default: "" },
    language: { type: String, default: "en" },
    category: { type: String, enum: ["MARKETING", "UTILITY"], default: "MARKETING" },
    headerText: String,
    body: { type: String, default: "" },
    samples: { type: [String], default: [] },
    footer: String,
    buttons: [{ _id: false, type: { type: String }, text: String, url: String, phone: String }],
  },
  { timestamps: { createdAt: true, updatedAt: true } }
)
export const WaTemplateDraftModel = model<IWaTemplateDraft>("WaTemplateDraft", WaTemplateDraftSchema)

/* ───────────────────────── Daily Google Trends snapshots (free feeds only publish "today") ───────────────────────── */

export interface ITrendSnapshot {
  geo: string
  day: string
  items: { title: string; subtitle?: string; metric?: string; url?: string; thumbnail?: string }[]
  fetchedAt: Date
}

const TrendSnapshotSchema = new Schema<ITrendSnapshot>(
  {
    geo: { type: String, required: true },
    day: { type: String, required: true },
    items: [{ _id: false, title: String, subtitle: String, metric: String, url: String, thumbnail: String }],
    fetchedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
)
TrendSnapshotSchema.index({ geo: 1, day: 1 }, { unique: true })
export const TrendSnapshotModel = model<ITrendSnapshot>("TrendSnapshot", TrendSnapshotSchema)

/* ───────────────────────── Meta apps: one set of tokens, channels are discovered ───────────────────────── */

export interface IMetaApp {
  /** The workspace (owner + their managers) this record belongs to. */
  workspaceId?: string
  name: string
  description?: string
  /** Encrypted META_ACCESS_TOKEN values (one app can hold several). */
  tokens: string[]
  graphVersion: string
  lastSyncAt?: Date
  lastError?: string
  facebookCount: number
  instagramCount: number
}

const MetaAppSchema = new Schema<IMetaApp>(
  {
    workspaceId: { type: String, index: true },
    name: { type: String, required: true, trim: true },
    description: String,
    tokens: { type: [String], default: [] },
    graphVersion: { type: String, default: "v25.0" },
    lastSyncAt: Date,
    lastError: String,
    facebookCount: { type: Number, default: 0 },
    instagramCount: { type: Number, default: 0 },
  },
  { timestamps: true }
)
export const MetaAppModel = model<IMetaApp>("MetaApp", MetaAppSchema)

/* ───────────────────────── YouTube projects: one Google client + many channels ───────────────────────── */

export interface IYouTubeProject {
  /** The workspace (owner + their managers) this record belongs to. */
  workspaceId?: string
  name: string
  description?: string
  clientId: string
  clientSecret: string
  apiKey: string
  channels: { channelId: string; handle: string; refreshToken: string; active: boolean }[]
}

const YouTubeProjectSchema = new Schema<IYouTubeProject>(
  {
    workspaceId: { type: String, index: true },
    name: { type: String, required: true, trim: true },
    description: String,
    clientId: { type: String, default: "" },
    clientSecret: { type: String, default: "" },
    apiKey: { type: String, default: "" },
    channels: [{ _id: false, channelId: String, handle: String, refreshToken: String, active: { type: Boolean, default: true } }],
  },
  { timestamps: true }
)
export const YouTubeProjectModel = model<IYouTubeProject>("YouTubeProject", YouTubeProjectSchema)

/* ───────────────────────── Users & workspaces ───────────────────────── */

/** A workspace is one owner's set of accounts, posts and data. Managers are extra users inside it. */
export interface IWorkspace {
  name: string
  ownerId: string
  createdAt: Date
}
const WorkspaceSchema = new Schema<IWorkspace>(
  { name: { type: String, required: true, trim: true }, ownerId: { type: String, required: true } },
  { timestamps: { createdAt: true, updatedAt: true } }
)
export const WorkspaceModel = model<IWorkspace>("Workspace", WorkspaceSchema)

export interface IUser {
  name: string
  email: string
  /** Not used any more: sign-in is by email code. */
  passwordHash?: string
  workspaceId: string
  role: "owner" | "manager" | "admin"
  createdAt: Date
}
const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    passwordHash: { type: String },
    workspaceId: { type: String, required: true, index: true },
    role: { type: String, enum: ["owner", "manager", "admin"], default: "owner" },
  },
  { timestamps: { createdAt: true, updatedAt: true } }
)
export const UserModel = model<IUser>("User", UserSchema)

/** One-time sign-in codes sent by email. Documents expire on their own. */
export interface IOtp {
  email: string
  codeHash: string
  attempts: number
  /** Present when the code is for creating a new workspace. */
  name?: string
  workspaceName?: string
  expiresAt: Date
  createdAt: Date
}
const OtpSchema = new Schema<IOtp>(
  {
    email: { type: String, required: true, lowercase: true, trim: true, unique: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    name: String,
    workspaceName: String,
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
)
export const OtpModel = model<IOtp>("Otp", OtpSchema)
