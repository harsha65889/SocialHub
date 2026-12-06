import { NextRequest, NextResponse } from "next/server"
import { AuthError, requireAdmin } from "@/lib/auth"
import { messageFromError } from "@/lib/http"
import { connectMongoDB } from "@/lib/mongodb"
import { AccountModel, ContentItemModel, MessageLogModel, MetaAppModel, PostModel, UserModel, WaTemplateDraftModel, WorkspaceModel, YouTubeProjectModel } from "@/models"

/** Deletes a workspace and everything in it: people, accounts, apps, posts, messages and insights. */
export async function DELETE(req: NextRequest) {
  try {
    const admin = await requireAdmin()
    const id = req.nextUrl.searchParams.get("id") || ""
    if (!id || id === admin.workspaceId) throw new Error("This workspace cannot be deleted")
    await connectMongoDB()
    const by = { workspaceId: id }
    await Promise.all([
      UserModel.deleteMany(by), AccountModel.deleteMany(by), MetaAppModel.deleteMany(by), YouTubeProjectModel.deleteMany(by),
      PostModel.deleteMany(by), MessageLogModel.deleteMany(by), ContentItemModel.deleteMany(by), WaTemplateDraftModel.deleteMany(by),
    ])
    await WorkspaceModel.findByIdAndDelete(id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: error instanceof AuthError ? error.status : 400 })
  }
}
