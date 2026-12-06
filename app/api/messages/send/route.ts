import { NextRequest, NextResponse } from "next/server"
import { connectMongoDB } from "@/lib/mongodb"
import { getAccountCredentials } from "@/lib/accounts"
import { messageFromError } from "@/lib/http"
import { renderTemplate } from "@/lib/message-templates"
import { sendMessage } from "@/lib/messaging"
import { delay } from "@/lib/http"
import { MessageLogModel } from "@/models"

export const maxDuration = 300

type Body = {
  accountId: string
  category: string
  /** Message with {name} and other {placeholders}. */
  body: string
  values: Record<string, string>
  recipients: { name: string; contact: string }[]
  imageUrl?: string
  subject?: string
  template?: { name: string; language: string; params: string[] }
}

export async function POST(req: NextRequest) {
  try {
    const data = (await req.json()) as Body
    if (!data.accountId) return NextResponse.json({ error: "Choose an account to send from" }, { status: 400 })
    if (!data.body?.trim()) return NextResponse.json({ error: "Write a message first" }, { status: 400 })
    if (!data.recipients?.length) return NextResponse.json({ error: "Add at least one recipient" }, { status: 400 })
    if (data.recipients.length > 200) return NextResponse.json({ error: "Send to at most 200 people at a time" }, { status: 400 })

    const account = await getAccountCredentials(data.accountId)
    const db = await connectMongoDB()
    const results: { contact: string; name: string; ok: boolean; error?: string }[] = []

    for (const person of data.recipients) {
      const values = { ...data.values, name: person.name || "there" }
      const text = renderTemplate(data.body, values)
      let status: "sent" | "failed" = "sent"
      let externalId: string | undefined
      let error: string | undefined
      try {
        const out = await sendMessage(data.accountId, person.contact, text, {
          imageUrl: data.imageUrl || undefined,
          subject: data.subject ? renderTemplate(data.subject, values) : undefined,
          template: data.template?.name
            ? {
                name: data.template.name,
                language: data.template.language || "en",
                params: (data.template.params || []).map((p) => renderTemplate(p, values)),
              }
            : undefined,
        })
        externalId = out.externalId
      } catch (e) {
        status = "failed"
        error = messageFromError(e)
      }
      results.push({ contact: person.contact, name: person.name, ok: status === "sent", error })
      if (db) {
        await MessageLogModel.create({
          workspaceId: account.workspaceId,
          platform: account.platform,
          accountId: data.accountId,
          accountName: account.name,
          category: data.category || "custom",
          recipientName: person.name,
          recipient: person.contact,
          body: text,
          status,
          externalId,
          error,
        }).catch(() => undefined)
      }
      await delay(150)
    }

    return NextResponse.json({
      results,
      sent: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
    })
  } catch (error) {
    return NextResponse.json({ error: messageFromError(error) }, { status: 500 })
  }
}
