import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { connectMongoDB } from "@/lib/mongodb"
import { WorkspaceModel } from "@/models"

export async function GET() {
  const s = await getSession()
  if (!s) return NextResponse.json({ user: null }, { status: 401 })
  const ws = (await connectMongoDB()) ? await WorkspaceModel.findById(s.workspaceId).lean() : null
  return NextResponse.json({ user: { name: s.name, email: s.email, role: s.role, workspace: ws?.name || "" } })
}
