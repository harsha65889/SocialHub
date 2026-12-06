/**
 * lib/post-service.ts — creates a Post, publishes (or schedules) it on every chosen account,
 * and runs the cron job that publishes scheduled posts that are now due.
 */
import { connectMongoDB } from "@/lib/mongodb"
import { requireSession } from "@/lib/auth"
import { getAccountCredentials } from "@/lib/accounts"
import { messageFromError } from "@/lib/http"
import { publishToAccount, supportsNativeSchedule } from "@/lib/publisher"
import { PostModel, type IPostTarget } from "@/models"

export type CreatePostInput = {
  title?: string
  caption: string
  hashtags: string[]
  mediaType: "image" | "video" | "text"
  mediaFile?: string
  visibility?: "public" | "private" | "unlisted"
  accountIds: string[]
  recipients: string[]
  scheduledFor?: string
}

export async function createAndPublishPost(input: CreatePostInput) {
  const conn = await connectMongoDB()
  if (!conn) throw new Error("Database is not reachable. Check MONGODB_URI.")
  if (input.accountIds.length === 0) throw new Error("Choose at least one account")
  if (input.mediaType === "text" && !input.caption.trim()) throw new Error("Write a caption or add media")

  const when = input.scheduledFor ? new Date(input.scheduledFor) : undefined
  if (when && Number.isNaN(when.getTime())) throw new Error("The schedule date is not valid")
  const future = when && when.getTime() > Date.now() + 60_000 ? when : undefined

  const { workspaceId } = await requireSession()
  const post = await PostModel.create({
    workspaceId,
    title: input.title || "",
    caption: input.caption,
    hashtags: input.hashtags,
    mediaType: input.mediaType,
    mediaFile: input.mediaFile,
    recipients: input.recipients,
    visibility: input.visibility || "public",
    scheduledFor: future,
    targets: [],
  })

  const targets: IPostTarget[] = []
  for (const accountId of input.accountIds) {
    let name = accountId
    let platform: IPostTarget["platform"] = "facebook"
    try {
      const account = await getAccountCredentials(accountId)
      name = account.name
      platform = account.platform
      if (future && !supportsNativeSchedule(platform, future)) {
        // Instagram, WhatsApp, or a time the platform will not hold: our cron publishes it at that time.
        targets.push({ platform, accountId, accountName: name, status: "scheduled", native: false })
        continue
      }
      const out = await publishToAccount(accountId, post.toObject(), future)
      targets.push({
        platform,
        accountId,
        accountName: name,
        status: out.scheduled ? "scheduled" : "published",
        native: Boolean(out.scheduled),
        externalId: out.externalId,
        url: out.url,
      })
    } catch (error) {
      targets.push({ platform, accountId, accountName: name, status: "failed", error: messageFromError(error) })
    }
  }

  post.targets = targets as typeof post.targets
  await post.save()
  return { id: String(post._id), targets }
}

/** Publishes every scheduled target whose time has come. Called by /api/cron/publish-due. */
export async function publishDuePosts() {
  const conn = await connectMongoDB()
  if (!conn) throw new Error("Database is not reachable")
  const due = await PostModel.find({ scheduledFor: { $lte: new Date() }, "targets.status": "scheduled" })
  let published = 0
  let failed = 0
  for (const post of due) {
    for (const target of post.targets) {
      if (target.status !== "scheduled" || target.native) continue
      try {
        const out = await publishToAccount(target.accountId, post.toObject())
        target.status = "published"
        target.externalId = out.externalId
        target.url = out.url
        published += 1
      } catch (error) {
        target.status = "failed"
        target.error = messageFromError(error)
        failed += 1
      }
    }
    await post.save()
  }
  return { checked: due.length, published, failed }
}
