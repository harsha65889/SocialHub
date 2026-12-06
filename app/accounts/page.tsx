"use client"

import { Facebook, Pencil, Plus, RefreshCw, Trash2, Upload, X, Youtube } from "lucide-react"
import { useCallback, useEffect, useState, type ReactNode } from "react"
import { toast } from "sonner"
import { YouTubeExcelModal } from "@/components/YouTubeExcelModal"
import { Button, Card, EmptyState, Label, Notice, PageHeader, PlatformBadge, PlatformIcon, SectionTitle } from "@/components/ui"
import type { MetaAppDTO } from "@/lib/meta-apps"
import type { AccountDTO } from "@/lib/platforms"
import type { YouTubeProjectDTO } from "@/lib/youtube-projects"
import { api, cn, timeAgo } from "@/lib/utils"

/* ───────────────────────── small helpers ───────────────────────── */

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/40 p-4" onClick={onClose}>
      <div className="my-6 w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-canvas" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

const Req = () => <span className="text-red-500"> *</span>

/* ───────────────────────── Meta app form ───────────────────────── */

function MetaAppModal({ app, onClose, onSaved }: { app?: MetaAppDTO; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: app?.name || "", description: app?.description || "", tokens: "", graphVersion: app?.graphVersion || "v25.0" })
  const [saving, setSaving] = useState(false)

  const save = async () => {
    setSaving(true)
    try {
      const r = await api<{ sync: { facebook: number; instagram: number; error?: string } }>("/api/meta-apps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: app?.id, ...f }),
      })
      if (r.sync.error) toast.warning(`Saved, but fetching channels failed: ${r.sync.error}`)
      else toast.success(`Found ${r.sync.facebook} Facebook page${r.sync.facebook === 1 ? "" : "s"} and ${r.sync.instagram} Instagram account${r.sync.instagram === 1 ? "" : "s"}`)
      onSaved()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={app ? `Edit Meta app` : "Add Meta app"} onClose={onClose}>
      <div className="space-y-4">
        <div className="space-y-3 rounded-2xl bg-canvas/60 p-4">
          <div>
            <Label>
              Meta app name
              <Req />
            </Label>
            <input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Example: Facebook App Bundle 1" />
          </div>
          <div>
            <Label>Meta app description</Label>
            <textarea className="field min-h-16" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Short notes about this bundle" />
          </div>
        </div>
        <div className="space-y-3 rounded-2xl bg-canvas/60 p-4">
          <div>
            <Label>
              META_ACCESS_TOKEN(S)
              {!app && <Req />}
            </Label>
            <textarea
              className="field min-h-20 font-mono text-xs"
              value={f.tokens}
              onChange={(e) => setF({ ...f, tokens: e.target.value })}
              placeholder={app ? `${app.tokenCount} token${app.tokenCount === 1 ? "" : "s"} saved — leave blank to keep them` : "Paste one token per line or separate with commas"}
            />
          </div>
          <div>
            <Label>Graph API version</Label>
            <input className="field !w-40" value={f.graphVersion} onChange={(e) => setF({ ...f, graphVersion: e.target.value })} />
          </div>
        </div>
        <Notice tone="info">
          <b>Meta channels are token-based.</b> Facebook Pages and their linked Instagram accounts are fetched directly from the saved tokens, now and again on
          every sync. No channel rows need to be added here.
        </Notice>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving} disabled={!f.name.trim() || (!app && !f.tokens.trim())}>
            Save &amp; fetch channels
          </Button>
        </div>
      </div>
    </Modal>
  )
}

/* ───────────────────────── YouTube project form ───────────────────────── */

type ChannelForm = { channelId: string; handle: string; refreshToken: string; active: boolean; hasToken?: boolean }
const blankChannel = (): ChannelForm => ({ channelId: "", handle: "", refreshToken: "", active: true })

function YouTubeProjectModal({ project, onClose, onSaved }: { project?: YouTubeProjectDTO; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: project?.name || "", description: project?.description || "", clientId: "", clientSecret: "", apiKey: "" })
  const [channels, setChannels] = useState<ChannelForm[]>(
    project?.channels.length ? project.channels.slice(0, 1).map((c) => ({ channelId: c.channelId, handle: c.handle, refreshToken: "", active: c.active, hasToken: c.hasToken })) : [blankChannel()]
  )
  const [saving, setSaving] = useState(false)
  const setChannel = (i: number, patch: Partial<ChannelForm>) => setChannels(channels.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  const editing = Boolean(project)

  const ready =
    f.name.trim() &&
    (editing || (f.clientId.trim() && f.clientSecret.trim() && f.apiKey.trim())) &&
    channels.length > 0 &&
    channels.every((c) => c.channelId.trim() && c.handle.trim() && (c.refreshToken.trim() || c.hasToken))

  const save = async () => {
    setSaving(true)
    try {
      await api("/api/youtube-projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: project?.id, ...f, channels }),
      })
      toast.success("YouTube project saved")
      onSaved()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const keep = editing ? "leave blank to keep" : ""

  return (
    <Modal title={editing ? "Edit YouTube project" : "Add YouTube project"} onClose={onClose}>
      <div className="space-y-4">
        <div className="space-y-3 rounded-2xl bg-canvas/60 p-4">
          <div>
            <Label>
              Project name
              <Req />
            </Label>
            <input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Example: Health YouTube Batch 1" />
          </div>
          <div>
            <Label>Project description</Label>
            <textarea className="field min-h-16" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Short notes about this bundle" />
          </div>
        </div>

        <div className="grid gap-3 rounded-2xl bg-canvas/60 p-4 sm:grid-cols-2">
          <div>
            <Label hint={keep}>
              Client ID
              {!editing && <Req />}
            </Label>
            <input className="field font-mono text-xs" value={f.clientId} onChange={(e) => setF({ ...f, clientId: e.target.value })} />
          </div>
          <div>
            <Label hint={keep}>
              Client secret
              {!editing && <Req />}
            </Label>
            <input type="password" className="field font-mono text-xs" value={f.clientSecret} onChange={(e) => setF({ ...f, clientSecret: e.target.value })} />
          </div>
          <div>
            <Label hint={keep}>
              API key
              {!editing && <Req />}
            </Label>
            <input className="field font-mono text-xs" value={f.apiKey} onChange={(e) => setF({ ...f, apiKey: e.target.value })} />
          </div>
          <p className="self-end text-xs text-muted">The API key also powers the YouTube chart on the Trending page.</p>
        </div>

        <div>
          <p className="mb-2 text-sm font-bold">Channel</p>
          <div className="space-y-3">
            {channels.map((c, i) => (
              <div key={i} className="rounded-2xl border border-pink-200/70 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold">Channel</p>
                    <p className="text-xs text-muted">YouTube channel record</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="flex cursor-pointer items-center gap-1.5 text-sm">
                      <input type="checkbox" checked={c.active} onChange={(e) => setChannel(i, { active: e.target.checked })} className="accent-brand" /> Active
                    </label>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <Label>Platform</Label>
                    <input className="field bg-canvas" value="YouTube" disabled />
                  </div>
                  <div>
                    <Label>
                      Channel ID
                      <Req />
                    </Label>
                    <input className="field font-mono text-xs" value={c.channelId} onChange={(e) => setChannel(i, { channelId: e.target.value })} placeholder="UC…" />
                  </div>
                  <div>
                    <Label>
                      Handle
                      <Req />
                    </Label>
                    <input className="field" value={c.handle} onChange={(e) => setChannel(i, { handle: e.target.value })} placeholder="@handle" />
                  </div>
                  <div className="sm:col-span-3">
                    <Label hint={c.hasToken ? "saved — leave blank to keep" : ""}>
                      Refresh token
                      {!c.hasToken && <Req />}
                    </Label>
                    <input className="field font-mono text-xs" value={c.refreshToken} onChange={(e) => setChannel(i, { refreshToken: e.target.value })} placeholder="Channel refresh token" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving} disabled={!ready}>
            Save project
          </Button>
        </div>
      </div>
    </Modal>
  )
}

const EMAIL_BLANK = { name: "", smtpHost: "smtp.gmail.com", smtpPort: "587", username: "", accessToken: "", externalId: "" }
const WA_BLANK = { name: "", apiUrl: "https://graph.facebook.com/v25.0", accessToken: "", externalId: "", username: "", appId: "", verifyToken: "", wabaId: "", appSecret: "" }

/* ───────────────────────── page ───────────────────────── */

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<AccountDTO[] | null>(null)
  const [database, setDatabase] = useState(true)
  const [apps, setApps] = useState<MetaAppDTO[]>([])
  const [projects, setProjects] = useState<YouTubeProjectDTO[]>([])
  const [metaModal, setMetaModal] = useState<{ app?: MetaAppDTO } | null>(null)
  const [excelOpen, setExcelOpen] = useState(false)
  const [ytModal, setYtModal] = useState<{ project?: YouTubeProjectDTO } | null>(null)
  const [syncing, setSyncing] = useState("")
  const [wa, setWa] = useState({ ...WA_BLANK })
  const [savingWa, setSavingWa] = useState(false)
  const [em, setEm] = useState({ ...EMAIL_BLANK })
  const [savingEm, setSavingEm] = useState(false)

  const reload = useCallback(async () => {
    const [a, m, y] = await Promise.all([
      api<{ accounts: AccountDTO[]; database: boolean }>("/api/accounts"),
      api<{ apps: MetaAppDTO[] }>("/api/meta-apps").catch(() => ({ apps: [] as MetaAppDTO[] })),
      api<{ projects: YouTubeProjectDTO[] }>("/api/youtube-projects").catch(() => ({ projects: [] as YouTubeProjectDTO[] })),
    ])
    setAccounts(a.accounts)
    setDatabase(a.database)
    setApps(m.apps)
    setProjects(y.projects)
  }, [])

  useEffect(() => {
    reload().catch(() => setAccounts([]))
  }, [reload])

  const syncMeta = async (id?: string) => {
    setSyncing(id || "all")
    try {
      const r = await api<{ results: { facebook: number; instagram: number; error?: string }[] }>("/api/meta-apps/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      })
      const err = r.results.find((x) => x.error)
      if (err) toast.warning(err.error)
      else toast.success(`Channels updated: ${r.results.reduce((n, x) => n + x.facebook, 0)} Facebook, ${r.results.reduce((n, x) => n + x.instagram, 0)} Instagram`)
      await reload()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSyncing("")
    }
  }

  const remove = async (url: string, what: string) => {
    if (!confirm(`Remove ${what}? Its channels are disconnected from SocialHub; nothing is deleted on the platforms.`)) return
    try {
      await api(url, { method: "DELETE" })
      toast.success("Removed")
      await reload()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const saveWhatsApp = async () => {
    setSavingWa(true)
    try {
      await api("/api/accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ platform: "whatsapp", name: wa.name, externalId: wa.externalId, wabaId: wa.wabaId, accessToken: wa.accessToken, username: wa.username, waApiUrl: wa.apiUrl, waAppId: wa.appId, waVerifyToken: wa.verifyToken, waAppSecret: wa.appSecret }) })
      toast.success("WhatsApp number saved")
      setWa({ ...WA_BLANK })
      await reload()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSavingWa(false)
    }
  }

  const saveEmail = async () => {
    setSavingEm(true)
    try {
      await api("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform: "email", name: em.name, externalId: em.externalId || em.username, username: em.username, accessToken: em.accessToken, smtpHost: em.smtpHost, smtpPort: em.smtpPort }),
      })
      toast.success("Email account saved")
      setEm({ ...EMAIL_BLANK })
      await reload()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSavingEm(false)
    }
  }

  const connected = accounts ?? []

  return (
    <>
      <PageHeader title="Accounts" subtitle="Add your Meta app once and SocialHub finds your Facebook Pages and Instagram accounts. Add YouTube channels with their credentials. Secrets are encrypted." />
      {!database && (
        <div className="mb-5">
          <Notice tone="error">
            The database is not reachable. Set <b>MONGODB_URI</b> in <b>.env.local</b> and restart — apps, channels, history and insights are stored there.
          </Notice>
        </div>
      )}

      {/* Meta */}
      <section className="mb-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <SectionTitle hint="Facebook Pages and Instagram accounts are fetched from the tokens — add the app once.">Meta apps · Facebook + Instagram</SectionTitle>
          <div className="flex gap-2">
            {apps.length > 0 && (
              <Button variant="secondary" onClick={() => syncMeta()} loading={syncing === "all"}>
                <RefreshCw className="size-4" /> Fetch channels now
              </Button>
            )}
            <Button onClick={() => setMetaModal({})}>
              <Plus className="size-4" /> Add Meta app
            </Button>
          </div>
        </div>
        {apps.length === 0 ? (
          <EmptyState icon={Facebook} title="No Meta app yet">
            Add the access token(s) of your Meta app. Facebook Pages and linked Instagram accounts appear automatically.
          </EmptyState>
        ) : (
          <div className="space-y-3">
            {apps.map((a) => (
              <Card key={a.id} className="!p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{a.name}</p>
                    {a.description && <p className="text-sm text-muted">{a.description}</p>}
                    <p className="mt-1 text-xs text-muted">
                      {a.tokenCount} token{a.tokenCount === 1 ? "" : "s"} · {a.graphVersion} · {a.lastSyncAt ? `fetched ${timeAgo(a.lastSyncAt)}` : "not fetched yet"}
                    </p>
                    <div className="mt-2 flex gap-2">
                      <span className="rounded-full bg-[#e8f1fe] px-2.5 py-1 text-xs font-semibold text-[#1877f2]">{a.facebookCount} Facebook pages</span>
                      <span className="rounded-full bg-[#fdebf2] px-2.5 py-1 text-xs font-semibold text-[#e1306c]">{a.instagramCount} Instagram accounts</span>
                    </div>
                    {a.lastError && <p className="mt-2 text-xs text-red-600">Last fetch failed: {a.lastError}</p>}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="secondary" onClick={() => syncMeta(a.id)} loading={syncing === a.id} className="!px-3 !py-2">
                      <RefreshCw className="size-4" /> Fetch
                    </Button>
                    <button onClick={() => setMetaModal({ app: a })} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-brand-50" aria-label="Edit">
                      <Pencil className="size-4" />
                    </button>
                    <button onClick={() => remove(`/api/meta-apps?id=${a.id}`, `“${a.name}”`)} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-600" aria-label="Remove">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* YouTube */}
      <section className="mb-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <SectionTitle hint="One Google client per project; each channel has its own refresh token.">YouTube projects</SectionTitle>
          <div className="flex gap-2">
            <Button onClick={() => setYtModal({})}>
              <Plus className="size-4" /> Add YouTube project
            </Button>
            <Button variant="secondary" onClick={() => setExcelOpen(true)}>
              <Upload className="size-4" /> Upload YouTube Excel
            </Button>
          </div>
        </div>
        {projects.length === 0 ? (
          <EmptyState icon={Youtube} title="No YouTube project yet">
            Add your Google client ID, secret and API key, then each channel with its refresh token.
          </EmptyState>
        ) : (
          <div className="space-y-3">
            {projects.map((p) => (
              <Card key={p.id} className="!p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{p.name}</p>
                    {p.description && <p className="text-sm text-muted">{p.description}</p>}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {p.channels.map((c) => (
                        <span key={c.channelId} className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", c.active ? "bg-[#ffe9ed] text-[#ff0033]" : "bg-canvas text-muted line-through")}>
                          {c.handle}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => setYtModal({ project: p })} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-brand-50" aria-label="Edit">
                      <Pencil className="size-4" />
                    </button>
                    <button onClick={() => remove(`/api/youtube-projects?id=${p.id}`, `“${p.name}”`)} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-600" aria-label="Remove">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* WhatsApp */}
      <section className="mb-8">
        <SectionTitle hint="A WhatsApp Business number for wishes, broadcasts and templates.">WhatsApp</SectionTitle>
        <Card>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Display name</Label>
              <input className="field" value={wa.name} onChange={(e) => setWa({ ...wa, name: e.target.value })} placeholder="My business number" />
            </div>
            <div>
              <Label>WHATSAPP_API_URL</Label>
              <input className="field" value={wa.apiUrl} onChange={(e) => setWa({ ...wa, apiUrl: e.target.value })} />
            </div>
            <div>
              <Label>WHATSAPP_ACCESS_TOKEN</Label>
              <input type="password" className="field font-mono text-xs" value={wa.accessToken} onChange={(e) => setWa({ ...wa, accessToken: e.target.value })} />
            </div>
            <div>
              <Label>WHATSAPP_PHONE_NUMBER_ID</Label>
              <input className="field" value={wa.externalId} onChange={(e) => setWa({ ...wa, externalId: e.target.value })} />
            </div>
            <div>
              <Label>WHATSAPP_BUSINESS_NUMBER</Label>
              <input className="field" value={wa.username} onChange={(e) => setWa({ ...wa, username: e.target.value })} placeholder="919876543210" />
            </div>
            <div>
              <Label>WHATSAPP_APP_ID</Label>
              <input className="field" value={wa.appId} onChange={(e) => setWa({ ...wa, appId: e.target.value })} />
            </div>
            <div>
              <Label>WHATSAPP_WEBHOOK_VERIFY_TOKEN</Label>
              <input type="password" className="field font-mono text-xs" value={wa.verifyToken} onChange={(e) => setWa({ ...wa, verifyToken: e.target.value })} />
            </div>
            <div>
              <Label hint="needed for templates">WHATSAPP_BUSINESS_ACCOUNT_ID</Label>
              <input className="field" value={wa.wabaId} onChange={(e) => setWa({ ...wa, wabaId: e.target.value })} />
            </div>
            <div>
              <Label>WHATSAPP_APP_SECRET</Label>
              <input type="password" className="field font-mono text-xs" value={wa.appSecret} onChange={(e) => setWa({ ...wa, appSecret: e.target.value })} />
            </div>
          </div>
          <Button className="mt-4" onClick={saveWhatsApp} loading={savingWa} disabled={!wa.name || !wa.externalId || !wa.accessToken || !wa.wabaId}>
            <Plus className="size-4" /> Save WhatsApp number
          </Button>
        </Card>
      </section>

      {/* Email */}
      <section className="mb-8">
        <SectionTitle hint="Send wishes and invitations by email from your own mailbox.">Email</SectionTitle>
        <Card>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Display name</Label>
              <input className="field" value={em.name} onChange={(e) => setEm({ ...em, name: e.target.value })} placeholder="My brand" />
            </div>
            <div>
              <Label hint="optional, defaults to the email user">From address</Label>
              <input className="field" value={em.externalId} onChange={(e) => setEm({ ...em, externalId: e.target.value })} placeholder="hello@mybrand.com" />
            </div>
            <div>
              <Label>EMAIL_USER</Label>
              <input className="field" value={em.username} onChange={(e) => setEm({ ...em, username: e.target.value })} placeholder="you@gmail.com" />
            </div>
            <div>
              <Label hint="Gmail: use an app password">EMAIL_PASS</Label>
              <input type="password" className="field font-mono text-xs" value={em.accessToken} onChange={(e) => setEm({ ...em, accessToken: e.target.value })} />
            </div>
            <div>
              <Label>SMTP host</Label>
              <input className="field" value={em.smtpHost} onChange={(e) => setEm({ ...em, smtpHost: e.target.value })} />
            </div>
            <div>
              <Label>SMTP port</Label>
              <input className="field" value={em.smtpPort} onChange={(e) => setEm({ ...em, smtpPort: e.target.value })} />
            </div>
          </div>
          <Button className="mt-4" onClick={saveEmail} loading={savingEm} disabled={!em.name || !em.username || !em.accessToken || !em.smtpHost}>
            <Plus className="size-4" /> Save email account
          </Button>
        </Card>
      </section>

      {/* Everything connected */}
      <section>
        <SectionTitle>Connected channels · {connected.length}</SectionTitle>
        {accounts === null ? (
          <div className="skeleton h-20" />
        ) : connected.length === 0 ? (
          <p className="text-sm text-muted">Nothing connected yet.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {connected.map((a) => (
              <Card key={a.id} className="flex items-center justify-between gap-3 !p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <PlatformIcon platform={a.platform} className="size-5 shrink-0" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{a.name}</p>
                    <p className="truncate text-xs text-muted">
                      {a.workspaceName ? `${a.workspaceName} · ` : ""}{a.username ? `@${a.username} · ` : ""}ID {a.externalId}
                    </p>
                  </div>
                </div>
                <PlatformBadge platform={a.platform} className="hidden sm:inline-flex" />
              </Card>
            ))}
          </div>
        )}
      </section>

      {metaModal && (
        <MetaAppModal
          app={metaModal.app}
          onClose={() => setMetaModal(null)}
          onSaved={async () => {
            setMetaModal(null)
            await reload()
          }}
        />
      )}
      {excelOpen && (
        <YouTubeExcelModal
          onClose={() => setExcelOpen(false)}
          onSaved={reload}
        />
      )}
      {ytModal && (
        <YouTubeProjectModal
          project={ytModal.project}
          onClose={() => setYtModal(null)}
          onSaved={async () => {
            setYtModal(null)
            await reload()
          }}
        />
      )}
    </>
  )
}
