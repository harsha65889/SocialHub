"use client"

import { Facebook, Instagram, Loader2, Mail, MessageCircle, Youtube, type LucideIcon } from "lucide-react"
import type { ButtonHTMLAttributes, ReactNode } from "react"
import { PLATFORMS, type PlatformId } from "@/lib/platforms"
import { cn } from "@/lib/utils"

export const PLATFORM_ICONS: Record<PlatformId, LucideIcon> = {
  instagram: Instagram,
  facebook: Facebook,
  whatsapp: MessageCircle,
  youtube: Youtube,
  email: Mail,
}

export function PlatformIcon({ platform, className }: { platform: PlatformId; className?: string }) {
  const Icon = PLATFORM_ICONS[platform]
  return <Icon className={className} style={{ color: PLATFORMS[platform].color }} />
}

export function PlatformBadge({ platform, className }: { platform: PlatformId; className?: string }) {
  const p = PLATFORMS[platform]
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", className)}
      style={{ background: p.tint, color: p.color }}
    >
      <PlatformIcon platform={platform} className="size-3.5" />
      {p.name}
    </span>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-muted">{subtitle}</p>}
      </div>
      {actions}
    </div>
  )
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("rounded-2xl border border-line bg-white p-5 shadow-card", className)}>{children}</section>
}

export function SectionTitle({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <div className="mb-3">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">{children}</h2>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  )
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger"
  loading?: boolean
}

export function Button({ variant = "primary", loading, className, children, disabled, ...rest }: ButtonProps) {
  const styles = {
    primary: "bg-brand text-white hover:bg-brand-600 shadow-[0_6px_16px_-6px_rgb(109_74_255/0.6)]",
    secondary: "bg-white text-ink border border-line hover:bg-brand-50",
    ghost: "text-muted hover:bg-brand-50 hover:text-ink",
    danger: "bg-white text-red-600 border border-red-200 hover:bg-red-50",
  }[variant]
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
        styles,
        className
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  )
}

export function Label({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <label className="mb-1.5 block text-xs font-semibold text-ink">
      {children}
      {hint && <span className="ml-1.5 font-normal text-muted">{hint}</span>}
    </label>
  )
}

export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-white/60 px-6 py-12 text-center">
      <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand">
        <Icon className="size-6" />
      </div>
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-1 max-w-md text-sm text-muted">{children}</div>}
    </div>
  )
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "error" | "success"; children: ReactNode }) {
  const styles = {
    info: "bg-brand-50 text-brand-600 border-brand/20",
    warn: "bg-amber-50 text-amber-800 border-amber-200",
    error: "bg-red-50 text-red-700 border-red-200",
    success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  }[tone]
  return <div className={cn("rounded-xl border px-3.5 py-2.5 text-sm", styles)}>{children}</div>
}
