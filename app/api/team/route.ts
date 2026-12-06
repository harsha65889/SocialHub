import { NextRequest, NextResponse } from "next/server"
import { AuthError, requireOwner, requireSession } from "@/lib/auth"
import { messageFromError } from "@/lib/http"
import { connectMongoDB } from "@/lib/mongodb"
import { UserModel } from "@/models"

const fail = (error: unknown) =>
  NextResponse.json({ error: messageFromError(error) }, { status: error instanceof AuthError ? error.status : 400 })

/** Everyone who works in this workspace. */
export async function GET() {
  try {
    const { workspaceId } = await requireSession()
    await connectMongoDB()
    const users = await UserModel.find({ workspaceId }).sort({ createdAt: 1 }).lean()
    return NextResponse.json({ members: users.map((u) => ({ id: String(u._id), name: u.name, email: u.email, role: u.role })) })
  } catch (error) {
    return fail(error)
  }
}

/** Owner adds a manager who can work with this workspace's accounts. */
export async function POST(req: NextRequest) {
  try {
    const { workspaceId } = await requireOwner()
    const body = await req.json()
    const name = String(body.name || "").trim()
    const email = String(body.email || "").trim().toLowerCase()
    if (!name) throw new Error("Enter the manager's name")
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("Enter a valid email")
    await connectMongoDB()
    if (await UserModel.exists({ email })) throw new Error("A user with this email already exists")
    await UserModel.create({ name, email, workspaceId, role: "manager" })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return fail(error)
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { workspaceId } = await requireOwner()
    await connectMongoDB()
    await UserModel.deleteOne({ _id: req.nextUrl.searchParams.get("id"), workspaceId, role: "manager" })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return fail(error)
  }
}
