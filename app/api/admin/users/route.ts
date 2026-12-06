import { NextRequest, NextResponse } from "next/server"
import { AuthError, requireAdmin } from "@/lib/auth"
import { messageFromError } from "@/lib/http"
import { connectMongoDB } from "@/lib/mongodb"
import { UserModel } from "@/models"

const fail = (error: unknown) => NextResponse.json({ error: messageFromError(error) }, { status: error instanceof AuthError ? error.status : 400 })

/** Remove a manager (an owner is removed by deleting the whole workspace). */
export async function DELETE(req: NextRequest) {
  try {
    await requireAdmin()
    await connectMongoDB()
    await UserModel.deleteOne({ _id: req.nextUrl.searchParams.get("id"), role: "manager" })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return fail(error)
  }
}
