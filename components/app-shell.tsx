"use client"

import { BarChart3, Flame, LayoutDashboard, Link2, Menu, Send, Sparkles, X, MessageSquareHeart, FileText, LogOut, ShieldCheck, Users } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState, type ReactNode } from "react"
import { cn } from "@/lib/utils"

const NAV = [
  { href: "/", label: "Home", icon: LayoutDashboard },
  { href: "/messages", label: "Send wishes", icon: MessageSquareHeart },
  { href: "/whatsapp/templates", label: "WA templates", icon: FileText },
  { href: "/publish", label: "Create post", icon: Send },
  { href: "/trending", label: "Trending", icon: Flame },
  { href: "/insights", label: "Insights", icon: BarChart3 },
  { href: "/accounts", label: "Accounts", icon: Link2 },
  { href: "/team", label: "Team", icon: Users },
]

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [user, setUser] = useState<{ name: string; email: string; role: string; workspace: string } | null>(null)
  useEffect(() => {
    if (pathname.startsWith("/login")) return
    fetch("/api/auth/me").then((r) => (r.ok ? r.json() : null)).then((j) => setUser(j?.user ?? null)).catch(() => undefined)
  }, [pathname])
  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" })
    window.location.href = "/login"
  }
  if (pathname.startsWith("/login")) return <>{children}</>

  const nav = (
    <nav className="flex flex-col gap-1">
      {[...NAV, ...(user?.role === "admin" ? [{ href: "/admin", label: "Admin", icon: ShieldCheck }] : [])].map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href)
        return (
          <Link
            key={href}
            href={href}
            onClick={() => setOpen(false)}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition",
              active ? "bg-white/12 text-white" : "text-white/60 hover:bg-white/8 hover:text-white"
            )}
          >
            <Icon className={cn("size-[18px]", active && "text-[#b9a6ff]")} />
            {label}
          </Link>
        )
      })}
    </nav>
  )

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[250px_1fr]">
      {/* desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen flex-col justify-between bg-gradient-to-b from-ink to-ink-2 p-5 lg:flex">
        <div>
          <Link href="/" className="mb-8 flex items-center gap-2.5 px-1">
            <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-coral text-white">
              <Sparkles className="size-5" />
            </span>
            <span className="text-lg font-bold tracking-tight text-white">SocialHub</span>
          </Link>
          {nav}
        </div>
        <div className="rounded-xl bg-white/8 p-3 text-white">
          <p className="truncate text-sm font-semibold">{user?.name || "…"}</p>
          <p className="truncate text-xs text-white/50">
            {user?.workspace} · {user?.role}
          </p>
          <button onClick={logout} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#b9a6ff] hover:text-white">
            <LogOut className="size-3.5" /> Sign out
          </button>
        </div>
      </aside>

      {/* mobile bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-ink px-4 py-3 lg:hidden">
        <Link href="/" className="flex items-center gap-2 font-bold text-white">
          <Sparkles className="size-5 text-[#b9a6ff]" /> SocialHub
        </Link>
        <button onClick={() => setOpen(!open)} className="text-white" aria-label="Menu">
          {open ? <X /> : <Menu />}
        </button>
      </header>
      {open && <div className="sticky top-[52px] z-20 bg-ink-2 p-4 lg:hidden">{nav}</div>}

      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-9">{children}</main>
    </div>
  )
}
