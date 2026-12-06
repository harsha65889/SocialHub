"use client"

import { Trash2, Users } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Card, EmptyState, Notice, PageHeader, PlatformBadge } from "@/components/ui"
import type { PlatformId } from "@/lib/platforms"
import { api } from "@/lib/utils"

type Person = { id: string; name: string; email: string; role: string }
type Workspace = { id: string; name: string; createdAt: string; people: Person[]; accounts: Record<string, number>; posts: number; messages: number; content: number }

export default function AdminPage() {
  const [rows, setRows] = useState<Workspace[] | null>(null)
  const [denied, setDenied] = useState(false)

  const load = useCallback(async () => {
    try {
      setRows((await api<{ workspaces: Workspace[] }>("/api/admin/overview")).workspaces)
    } catch {
      setDenied(true)
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])

  const removeManager = async (p: Person) => {
    if (!confirm(`Remove manager ${p.name}?`)) return
    await api(`/api/admin/users?id=${p.id}`, { method: "DELETE" }).catch((e) => toast.error(e.message))
    load()
  }
  const removeWorkspace = async (w: Workspace) => {
    if (!confirm(`Delete "${w.name}" and ALL its accounts, posts, messages and people? This cannot be undone.`)) return
    try {
      await api(`/api/admin/workspaces?id=${w.id}`, { method: "DELETE" })
      toast.success("Workspace deleted")
      load()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  if (denied) return <Notice tone="error">Admin access only.</Notice>
  const total = (k: "posts" | "messages") => (rows ?? []).reduce((n, w) => n + w[k], 0)

  return (
    <>
      <PageHeader title="Admin" subtitle="Every workspace in one place. Send wishes, post, trending and insights also show all users' accounts and data together while you are signed in as admin." />
      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        {[
          ["Workspaces", rows?.length ?? 0],
          ["People", (rows ?? []).reduce((n, w) => n + w.people.length, 0)],
          ["Posts", total("posts")],
          ["Messages", total("messages")],
        ].map(([label, n]) => (
          <Card key={label as string} className="!p-4">
            <p className="text-2xl font-bold">{n}</p>
            <p className="text-xs text-muted">{label}</p>
          </Card>
        ))}
      </div>
      {rows && rows.length === 0 && <EmptyState icon={Users} title="No workspaces yet">Users appear here after they sign up.</EmptyState>}
      <div className="space-y-4">
        {(rows ?? []).map((w) => (
          <Card key={w.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-lg font-bold">{w.name}</p>
                <p className="text-xs text-muted">Created {new Date(w.createdAt).toLocaleDateString()} · {w.posts} posts · {w.messages} messages · {w.content} synced items</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {Object.entries(w.accounts).length === 0 && <span className="text-xs text-muted">No accounts connected</span>}
                  {Object.entries(w.accounts).map(([p, n]) => (
                    <span key={p} className="inline-flex items-center gap-1">
                      <PlatformBadge platform={p as PlatformId} /> <b className="text-xs">×{n}</b>
                    </span>
                  ))}
                </div>
              </div>
              {w.people.every((p) => p.role !== "admin") && (
                <button onClick={() => removeWorkspace(w)} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50">
                  <Trash2 className="size-4" /> Delete workspace
                </button>
              )}
            </div>
            <div className="mt-4 divide-y divide-line rounded-xl border border-line">
              {w.people.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <div className="min-w-0">
                    <span className="font-semibold">{p.name}</span> <span className="text-muted">{p.email}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-brand">{p.role}</span>
                    {p.role === "manager" && (
                      <button onClick={() => removeManager(p)} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-600" aria-label="Remove manager">
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </>
  )
}
