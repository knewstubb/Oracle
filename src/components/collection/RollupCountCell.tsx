'use client'

import { AlertTriangle } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useCollectionMain } from '@/components/card-details/useCollectionCardDetailsData'
import type { CollectionMainDetails } from '@/lib/card-details/load-collection'
import type { PrintingRowResponse } from '@/lib/collection-printing-utils'

export type RollupCountKind = 'owned' | 'proxy' | 'allocated' | 'short'

/** Where copies are, as "Deck name" / "Binder name" / "Not stored", each with a count. */
export function groupCopyLocations(copies: CollectionMainDetails['copies']): Array<{ label: string; count: number }> {
  const groups = new Map<string, number>()
  for (const c of copies) {
    const label = c.assigned ? `In ${c.assigned.deckName}` : c.storage.name ?? 'Not stored'
    groups.set(label, (groups.get(label) ?? 0) + 1)
  }
  return [...groups].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

/** Lines for one count's popover. Short lists the active decks that want the card. */
export function popoverLines(kind: RollupCountKind, data: CollectionMainDetails): Array<{ label: string; count: number | null }> {
  if (kind === 'short') return data.waitingDecks.map((d) => ({ label: d.deckName, count: null }))
  const copies = data.copies.filter((c) => c.state !== 'missing')
  const pool = kind === 'owned' ? copies.filter((c) => !c.isProxy)
    : kind === 'proxy' ? copies.filter((c) => c.isProxy)
    : copies.filter((c) => c.assigned)
  return groupCopyLocations(pool)
}

const TITLES: Record<RollupCountKind, string> = {
  owned: 'Owned copies',
  proxy: 'Proxies',
  allocated: 'Allocated to decks',
  short: 'Decks waiting for it',
}

function PopoverBody({ kind, oracleId }: { kind: RollupCountKind; oracleId: string }) {
  const { data, isError } = useCollectionMain(oracleId)
  const lines = data ? popoverLines(kind, data) : []
  return (
    <div className="flex flex-col gap-1 text-[length:var(--fs-sm)]">
      <div className="font-medium">{TITLES[kind]}</div>
      {isError ? <div className="text-muted-foreground">Couldn&apos;t load locations.</div>
        : !data ? <div className="text-muted-foreground">Loading…</div>
        : lines.length === 0 ? <div className="text-muted-foreground">None</div>
        : lines.map((l) => (
            <div key={l.label} className="flex justify-between gap-3">
              <span className="truncate">{l.label}</span>
              {l.count !== null && <span className="tabular-nums text-muted-foreground">{l.count}</span>}
            </div>
          ))}
    </div>
  )
}

/** A count in a rolled-up row. Hovering (or tapping) it lists where those copies are. The Short count carries the alert icon. */
export function RollupCountCell({ kind, row, align, textClass }: { kind: RollupCountKind; row: PrintingRowResponse; align: string; textClass: string }) {
  const value = kind === 'owned' ? row.originalQty : kind === 'proxy' ? row.proxyQty : kind === 'allocated' ? row.usedByCount : row.shortfall ?? 0
  const alert = kind === 'short' && value > 0
  const content = (
    <span className="inline-flex items-center justify-end gap-1">
      {alert && <AlertTriangle className="size-3.5 shrink-0" style={{ color: 'var(--status-over)' }} aria-hidden="true" />}
      {value}
    </span>
  )
  const label = `${TITLES[kind]}: ${value}${alert ? ' (short)' : ''}`
  if (!row.oracleId) return <span className={`${align} ${textClass} tabular-nums`}>{content}</span>
  return (
    <span className={`${align} ${textClass}`} onClick={(e) => e.stopPropagation()}>
      <Popover>
        <PopoverTrigger
          openOnHover
          delay={200}
          aria-label={label}
          className="cursor-pointer rounded px-1 tabular-nums hover:bg-[rgba(255,255,255,0.06)]"
          style={{ color: alert ? 'var(--status-over)' : value === 0 ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.7)' }}
        >
          {content}
        </PopoverTrigger>
        <PopoverContent align="end" className="w-64">
          <PopoverBody kind={kind} oracleId={row.oracleId} />
        </PopoverContent>
      </Popover>
    </span>
  )
}
