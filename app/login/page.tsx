"use client"

import { Sparkles } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Button, Label } from "@/components/ui"
import { api } from "@/lib/utils"

const post = (url: string, body: unknown) => api(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "signup">("login")
  const [step, setStep] = useState<"email" | "code">("email")
  const [f, setF] = useState({ name: "", workspaceName: "", email: "", code: "" })
  const [busy, setBusy] = useState(false)

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault()
    setBusy(true)
    try {
      await post("/api/auth/request-otp", { email: f.email, ...(mode === "signup" ? { name: f.name, workspaceName: f.workspaceName } : {}) })
      toast.success(`We sent a 6-digit code to ${f.email}`)
      setStep("code")
      setF((x) => ({ ...x, code: "" }))
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const verify = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await post("/api/auth/verify-otp", { email: f.email, code: f.code })
      window.location.href = "/"
    } catch (err) {
      toast.error((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-gradient-to-br from-ink via-ink-2 to-[#3b2a9a] p-4">
      <form onSubmit={step === "email" ? sendCode : verify} className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-brand to-coral text-white">
            <Sparkles className="size-5" />
          </span>
          <span className="text-xl font-bold">SocialHub</span>
        </div>

        {step === "email" ? (
          <>
            <h1 className="text-2xl font-bold">{mode === "login" ? "Welcome back" : "Create your workspace"}</h1>
            <p className="mb-5 mt-1 text-sm text-muted">
              {mode === "login" ? "Enter your email and we'll send you a sign-in code." : "Your accounts and data stay private to your workspace. You can add managers later."}
            </p>
            <div className="space-y-3">
              {mode === "signup" && (
                <>
                  <div>
                    <Label>Your name</Label>
                    <input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
                  </div>
                  <div>
                    <Label hint="optional">Workspace / brand name</Label>
                    <input className="field" value={f.workspaceName} onChange={(e) => setF({ ...f, workspaceName: e.target.value })} />
                  </div>
                </>
              )}
              <div>
                <Label>Email</Label>
                <input type="email" className="field" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required autoFocus />
              </div>
            </div>
            <Button type="submit" className="mt-5 w-full" loading={busy}>
              Send code
            </Button>
            <p className="mt-4 text-center text-sm text-muted">
              {mode === "login" ? "New here?" : "Already have a workspace?"}{" "}
              <button type="button" className="font-semibold text-brand" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
                {mode === "login" ? "Create one" : "Sign in"}
              </button>
            </p>
            <p className="mt-3 text-center text-xs text-muted">Managers and the admin sign in here too. There are no passwords.</p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold">Enter your code</h1>
            <p className="mb-5 mt-1 text-sm text-muted">
              We sent a 6-digit code to <b className="text-ink">{f.email}</b>. It works once and expires in 10 minutes.
            </p>
            <input
              className="field text-center font-mono text-2xl tracking-[0.5em]"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={f.code}
              onChange={(e) => setF({ ...f, code: e.target.value.replace(/\D/g, "") })}
              placeholder="······"
              autoFocus
              required
            />
            <Button type="submit" className="mt-5 w-full" loading={busy} disabled={f.code.length !== 6}>
              Verify &amp; sign in
            </Button>
            <div className="mt-4 flex justify-between text-sm">
              <button type="button" className="text-muted hover:text-ink" onClick={() => setStep("email")}>
                ← Change email
              </button>
              <button type="button" className="font-semibold text-brand" onClick={() => sendCode()} disabled={busy}>
                Resend code
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  )
}
