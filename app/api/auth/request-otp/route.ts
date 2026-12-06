import { NextRequest, NextResponse } from "next/server"
import { hashOtp, isAdminEmail, makeOtp } from "@/lib/auth"
import { messageFromError } from "@/lib/http"
import { sendSystemEmail } from "@/lib/mailer"
import { connectMongoDB } from "@/lib/mongodb"
import { OtpModel, UserModel } from "@/models"

/** Emails a 6-digit sign-in code. Existing users and the admin sign in; with a name, a new workspace is created after the code is confirmed. */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const email = String(body.email || "").trim().toLowerCase()
    const name = String(body.name || "").trim()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email" }, { status: 400 })
    if (!(await connectMongoDB())) return NextResponse.json({ error: "Database is not reachable. Check MONGODB_URI." }, { status: 503 })

    const admin = isAdminEmail(email)
    const exists = admin || (await UserModel.exists({ email }))
    if (!exists && !name) return NextResponse.json({ error: "No account with this email. Choose “Create one” first." }, { status: 404 })
    if (exists && name && !admin) return NextResponse.json({ error: "This email already has an account. Sign in instead." }, { status: 409 })

    const previous = await OtpModel.findOne({ email })
    if (previous && Date.now() - new Date(previous.createdAt).getTime() < 45_000) {
      return NextResponse.json({ error: "A code was just sent. Wait a few seconds and try again." }, { status: 429 })
    }

    const code = makeOtp()
    await OtpModel.findOneAndUpdate(
      { email },
      { $set: { codeHash: hashOtp(email, code), attempts: 0, expiresAt: new Date(Date.now() + 10 * 60_000), createdAt: new Date(), name: exists ? undefined : name, workspaceName: exists ? undefined : String(body.workspaceName || "").trim() || undefined } },
      { upsert: true }
    )
    await sendSystemEmail(email, `${code} is your SocialHub sign-in code`, `Your SocialHub sign-in code is ${code}.\n\nIt expires in 10 minutes. If you did not ask for it, ignore this email.`)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 500 })
  }
}
