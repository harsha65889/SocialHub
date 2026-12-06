"use client"

import { Trash2, UserPlus } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Button, Card, Label, Notice, PageHeader, SectionTitle } from "@/components/ui"
import { api } from "@/lib/utils"

type Member = { id: string; name: string; email: string; role: "owner" | "manager" }

export default function TeamPage() {
  const [members, setMembers] = useState<Member[] | null>(null)
  const [me, setMe] = useState<{ role: string } | null>(null)
  const [f, setF] = useState({ name: "", email: "" })
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [m, u] = await Promise.all([api<{ members: Member[] }>("/api/team"), api<{ user: { role: string } }>("/api/auth/me")])
    setMembers(m.members)
    setMe(u.user)
  }, [])
  useEffect(() => {
    load().catch(() => setMembers([]))
  }, [load])

  const add = async () => {
    setBusy(true)
    try {
      await api("/api/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) })
      toast.success("Manager added. They sign in with a code sent to their email.")
      setF({ name: "", email: "" })
      await load()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async (m: Member) => {
    if (!confirm(`Remove ${m.name}? They will no longer be able to sign in.`)) return
    try {
      await api(`/api/team?id=${m.id}`, { method: "DELETE" })
      await load()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const owner = me?.role === "owner" || me?.role === "admin"
  return (
    <>
      <PageHeader title="Team" subtitle="Managers work inside your workspace with your connected accounts. Only you (the owner) can add or remove them." />
      {owner && (
        <Card className="mb-8">
          <SectionTitle>Add a manager</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Name</Label>
              <input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </div>
            <div>
              <Label>Email</Label>
              <input type="email" className="field" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
            </div>
          </div>
          <Button className="mt-4" onClick={add} loading={busy} disabled={!f.name || !f.email}>
            <UserPlus className="size-4" /> Add manager
          </Button>
          <div className="mt-4">
            <Notice tone="info">Managers can send, post and view insights for your accounts. They cannot add or remove other managers.</Notice>
          </div>
        </Card>
      )}
      <SectionTitle>People in this workspace</SectionTitle>
      <div className="space-y-2">
        {(members ?? []).map((m) => (
          <Card key={m.id} className="flex items-center justify-between !p-4">
            <div>
              <p className="font-semibold">{m.name}</p>
              <p className="text-sm text-muted">{m.email}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold capitalize text-brand">{m.role}</span>
              {owner && m.role === "manager" && (
                <button onClick={() => remove(m)} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-600" aria-label="Remove">
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </>
  )
}
