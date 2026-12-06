/**
 * lib/data-retention.ts — keeps the database small. Run daily by /api/cron/data-retention.
 * Deletes synced content older than the Insights window (+ a small buffer), old trend snapshots,
 * old message logs and finished posts. Accounts, apps and templates are never touched.
 */
import { connectMongoDB } from "@/lib/mongodb"
import { INSIGHTS_WINDOW } from "@/lib/insights-client"
import { ContentItemModel, MessageLogModel, PostModel, TrendSnapshotModel } from "@/models"

const days = (n: number) => new Date(Date.now() - n * 86_400_000)
const num = (v: string | undefined, d: number) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d)

export async function runDataRetention() {
  if (!(await connectMongoDB())) throw new Error("Database is not reachable. Check MONGODB_URI.")
  const contentDays = num(process.env.RETENTION_CONTENT_DAYS, INSIGHTS_WINDOW.daysBack + 7)
  const trendDays = num(process.env.RETENTION_TREND_DAYS, 30)
  const logDays = num(process.env.RETENTION_LOG_DAYS, 90)

  const cc = days(contentDays)
  const [content, trends, logs, posts] = await Promise.all([
    ContentItemModel.deleteMany({ $or: [{ publishedAt: { $lt: cc } }, { publishedAt: null, syncedAt: { $lt: cc } }] }),
    TrendSnapshotModel.deleteMany({ fetchedAt: { $lt: days(trendDays) } }),
    MessageLogModel.deleteMany({ createdAt: { $lt: days(logDays) } }),
    // only posts with nothing left to publish
    PostModel.deleteMany({ createdAt: { $lt: days(logDays) }, "targets.status": { $nin: ["scheduled"] } }),
  ])
  return {
    retentionDays: { content: contentDays, trends: trendDays, logs: logDays },
    deleted: { content: content.deletedCount, trendSnapshots: trends.deletedCount, messageLogs: logs.deletedCount, posts: posts.deletedCount },
  }
}
