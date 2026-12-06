"use client"

import { Check } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"
import { PLATFORM_LIST, PLATFORMS, type AccountDTO, type PlatformId } from "@/lib/platforms"
import { api, cn } from "@/lib/utils"
import { PlatformIcon } from "@/components/ui"

export function useAccounts() {
  const [accounts, setAccounts] = useState<AccountDTO[] | null>(null)
  const [database, setDatabase] = useState(true)
  useEffect(() => {
    api<{ accounts: AccountDTO[]; database: boolean }>("/api/accounts")
      .then((r) => {
        setAccounts(r.accounts)
        setDatabase(r.database)
      })
      .catch(() => setAccounts([]))
  }, [])
  return { accounts, database }
}

/**
 * Platform chooser. Each platform button toggles that social media on or off (all of its connected
 * accounts); the list underneath lets the user fine-tune which account of a platform is used.
 */
export function AccountPicker({
  accounts,
  selected,
  onChange,
  multiple,
  allow,
}: {
  accounts: AccountDTO[] | null
  selected: string[]
  onChange: (ids: string[]) => void
  multiple: boolean
  allow?: PlatformId[]
}) {
  const [missing, setMissing] = useState<PlatformId | null>(null)
  const platforms = PLATFORM_LIST.filter((p) => !allow || allow.includes(p.id))
  const accountsOf = (id: PlatformId) => accounts?.filter((a) => a.platform === id) ?? []

  const togglePlatform = (id: PlatformId) => {
    const list = accountsOf(id)
    if (list.length === 0) {
      setMissing(missing === id ? null : id)
      return
    }
    setMissing(null)
    const ids = list.map((a) => a.id)
    const on = ids.some((x) => selected.includes(x))
    if (on) onChange(selected.filter((x) => !ids.includes(x)))
    else if (multiple) onChange([...selected, ...ids])
    else onChange([ids[0]])
  }

  const toggleAccount = (a: AccountDTO) => {
    if (selected.includes(a.id)) onChange(selected.filter((x) => x !== a.id))
    else if (multiple) onChange([...selected, a.id])
    else onChange([a.id])
  }

  const withAccounts = platforms.filter((p) => accountsOf(p.id).length > 0)

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {platforms.map((p) => {
          const list = accountsOf(p.id)
          const picked = list.filter((a) => selected.includes(a.id)).length
          const on = picked > 0
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={on}
              onClick={() => togglePlatform(p.id)}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition",
                on ? "border-transparent text-white" : "border-line bg-white hover:bg-brand-50"
              )}
              style={on ? { background: p.color } : undefined}
            >
              <PlatformIcon platform={p.id} className={cn("size-4", on && "!text-white")} />
              {p.name}
              {on ? (
                <Check className="size-4" />
              ) : (
                <span className="text-xs font-normal text-muted">{list.length === 0 ? "not connected" : list.length}</span>
              )}
            </button>
          )
        })}
      </div>

      {accounts === null && <div className="skeleton mt-3 h-10" />}

      {missing && (
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
          No {PLATFORMS[missing].name} account is connected yet.{" "}
          <Link href="/accounts" className="font-semibold underline">
            Connect one
          </Link>
        </p>
      )}

      {withAccounts.length > 0 && (
        <div className="mt-3 space-y-2 rounded-xl border border-line bg-canvas/60 p-3">
          {withAccounts.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-2">
              <span className="w-20 text-xs font-semibold" style={{ color: p.color }}>
                {p.name}
              </span>
              {accountsOf(p.id).map((a) => {
                const on = selected.includes(a.id)
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => toggleAccount(a)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition",
                      on ? "border-brand bg-brand-50 font-semibold text-brand-600" : "border-line bg-white hover:border-brand/40"
                    )}
                  >
                    <span className={cn("grid size-4 place-items-center rounded border", on ? "border-brand bg-brand text-white" : "border-line")}>
                      {on && <Check className="size-3" />}
                    </span>
                    {a.name}
                    {a.username && <span className="text-xs text-muted">@{a.username}</span>}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
