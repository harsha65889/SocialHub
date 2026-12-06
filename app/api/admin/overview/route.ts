import { NextResponse } from "next/server"
import { AuthError, requireAdmin } from "@/lib/auth"
import { messageFromError } from "@/lib/http"
import { connectMongoDB } from "@/lib/mongodb"
import { AccountModel, ContentItemModel, MessageLogModel, PostModel, UserModel, WorkspaceModel } from "@/models"

/** Every workspace with its people and usage, for the platform admin. */
export async function GET() {
  try {
    await requireAdmin()
    if (!(await connectMongoDB())) throw new Error("Database is not reachable")
    const [workspaces, users, accounts, posts, messages, content] = await Promise.all([
      WorkspaceModel.find().sort({ createdAt: -1 }).lean(),
      UserModel.find().lean(),
      AccountModel.aggregate<{ _id: { w: string; p: string }; n: number }>([{ $match: { active: { $ne: false } } }, { $group: { _id: { w: "$workspaceId", p: "$platform" }, n: { $sum: 1 } } }]),
      PostModel.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$workspaceId", n: { $sum: 1 } } }]),
      MessageLogModel.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$workspaceId", n: { $sum: 1 } } }]),
      ContentItemModel.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$workspaceId", n: { $sum: 1 } } }]),
    ])
    const rows = workspaces.map((w) => {
      const id = String(w._id)
      const byPlatform: Record<string, number> = {}
      for (const a of accounts) if (a._id.w === id) byPlatform[a._id.p] = a.n
      return {
        id,
        name: w.name,
        createdAt: new Date(w.createdAt).toISOString(),
        people: users.filter((u) => u.workspaceId === id).map((u) => ({ id: String(u._id), name: u.name, email: u.email, role: u.role })),
        accounts: byPlatform,
        posts: posts.find((x) => x._id === id)?.n || 0,
        messages: messages.find((x) => x._id === id)?.n || 0,
        content: content.find((x) => x._id === id)?.n || 0,
      }
    })
    return NextResponse.json({ workspaces: rows })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: error instanceof AuthError ? error.status : 500 })
  }
}
