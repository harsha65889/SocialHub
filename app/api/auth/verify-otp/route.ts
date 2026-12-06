import { NextRequest, NextResponse } from "next/server"
import { hashOtp, isAdminEmail, sameHash, setSessionCookie } from "@/lib/auth"
import { messageFromError } from "@/lib/http"
import { connectMongoDB } from "@/lib/mongodb"
import { OtpModel, UserModel, WorkspaceModel } from "@/models"

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const email = String(body.email || "").trim().toLowerCase()
    const code = String(body.code || "").replace(/\D/g, "")
    if (!(await connectMongoDB())) return NextResponse.json({ error: "Database is not reachable. Check MONGODB_URI." }, { status: 503 })

    const otp = await OtpModel.findOne({ email })
    if (!otp || otp.expiresAt.getTime() < Date.now()) return NextResponse.json({ error: "This code has expired. Ask for a new one." }, { status: 400 })
    if (otp.attempts >= 5) {
      await otp.deleteOne()
      return NextResponse.json({ error: "Too many wrong tries. Ask for a new code." }, { status: 429 })
    }
    if (code.length !== 6 || !sameHash(otp.codeHash, hashOtp(email, code))) {
      otp.attempts += 1
      await otp.save()
      return NextResponse.json({ error: "Wrong code" }, { status: 401 })
    }
    await otp.deleteOne() // a code works once

    let user = await UserModel.findOne({ email })
    if (!user) {
      if (isAdminEmail(email)) {
        const ws = await WorkspaceModel.create({ name: "Admin", ownerId: "admin" })
        user = await UserModel.create({ name: "Admin", email, workspaceId: String(ws._id), role: "admin" })
      } else if (otp.name) {
        const ws = await WorkspaceModel.create({ name: otp.workspaceName || `${otp.name}'s workspace`, ownerId: "pending" })
        user = await UserModel.create({ name: otp.name, email, workspaceId: String(ws._id), role: "owner" })
        ws.ownerId = String(user._id)
        await ws.save()
      } else {
        return NextResponse.json({ error: "No account with this email" }, { status: 404 })
      }
    } else if (isAdminEmail(email) && user.role !== "admin") {
      user.role = "admin"
      await user.save()
    }
    await setSessionCookie(String(user._id))
    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 500 })
  }
}
