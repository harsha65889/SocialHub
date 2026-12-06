import { scopeFilter } from "@/lib/auth"
import { NextResponse } from "next/server"
import { connectMongoDB } from "@/lib/mongodb"
import { messageFromError } from "@/lib/http"
import { MessageLogModel } from "@/models"

export async function GET() {
  try {
    if (!(await connectMongoDB())) return NextResponse.json({ items: [] })
    const rows = await MessageLogModel.find(await scopeFilter()).sort({ createdAt: -1 }).limit(50).lean()
    return NextResponse.json({
      items: rows.map((r) => ({
        id: String(r._id),
        platform: r.platform,
        accountName: r.accountName,
        category: r.category,
        recipientName: r.recipientName,
        recipient: r.recipient,
        status: r.status,
        error: r.error,
        createdAt: new Date(r.createdAt).toISOString(),
      })),
    })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 500 })
  }
}
