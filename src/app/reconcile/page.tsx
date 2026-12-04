'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { PackageX } from 'lucide-react'
import { PageBar, PageFooter, PageRail, PageShell, type PageRailGroup } from '@/components/layout/PageRail'
import { OverusedCardRow } from '@/components/reconcile/OverusedCardRow'
import type { ReconcileOverusedResponse } from '@/app/api/reconcile/overused/route'

type Selection = 'all' | `deck:${number}`

export default function ReconcilePage() {
  const [selection, setSelection] = useState<Selection>('all')

  const { data, isLoading, error } = useQuery<ReconcileOverusedResponse>({
    queryKey: ['reconcile', 'overused'],
    queryFn: async () => {
      const res = await fetch('/api/reconcile/overused')
      if (!res.ok) throw new Error(`Failed to load overused cards (HTTP ${res.status})`)
      return res.json()
    },
    staleTime: 60 * 1000,
  })

  const cards = useMemo(() => data?.cards ?? [], [data])

  const decks = useMemo(() => {
    const byId = new Map<number, { deckId: number; deckName: string; isActive: boolean; count: number }>()
    for (const card of cards) {
      for (const deck of card.decks) {
        const entry = byId.get(deck.deckId) ?? { ...deck, count: 0 }
        entry.count += 1
        byId.set(deck.deckId, entry)
      }
    }
    return [...byId.values()].sort((a, b) => a.deckName.localeCompare(b.deckName))
  }, [cards])

  const selectedDeckId = selection.startsWith('deck:') ? Number(selection.slice('deck:'.length)) : undefined
  const visible = selectedDeckId === undefined ? cards : cards.filter((c) => c.decks.some((d) => d.deckId === selectedDeckId))
  const selectedDeck = decks.find((d) => d.deckId === selectedDeckId)

  const groups: PageRailGroup[] = [
    { items: [{ key: 'all', label: 'All overused', count: cards.length, icon: <PackageX className="size-3.5 shrink-0" aria-hidden="true" /> }] },
    ...(decks.length > 0 ? [{ label: 'Decks', items: decks.map((d) => ({ key: `deck:${d.deckId}`, label: d.deckName, count: d.count })) }] : []),
  ]

  return (
    <PageShell
      rail={(
        <PageRail
          title="Reconcile"
          subtitle={isLoading ? 'Loading…' : `${cards.length} overused card${cards.length === 1 ? '' : 's'}`}
          ariaLabel="Overused card lists"
          groups={groups}
          activeKey={selection}
          onSelect={(k) => setSelection(k as Selection)}
        />
      )}
    >
      <PageBar>
        <span className="truncate text-[length:var(--fs-sm)] font-medium">{selectedDeck?.deckName ?? 'All overused'}</span>
        <span className="min-w-0 truncate text-[length:var(--fs-xs)] text-muted-foreground">
          Cards more decks want than you own originals of. Proxies are not counted.
        </span>
      </PageBar>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto w-full max-w-[var(--content-max-width)]">
          {isLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-[112px] animate-pulse rounded-xl bg-white/[0.04]" />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-dashed border-[var(--signal-critical)]/40 px-4 py-12 text-center">
              <p className="text-[length:var(--fs-lg)] font-medium text-foreground">Unable to load overused cards.</p>
              <p className="mt-1 text-[length:var(--fs-sm)] text-[var(--text-secondary)]">
                {error instanceof Error ? error.message : 'Unknown error'}
              </p>
            </div>
          ) : cards.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-default)] px-4 py-16 text-center">
              <p className="text-[length:var(--fs-lg)] font-medium text-foreground">No cards are overused.</p>
              <p className="mt-1 text-[length:var(--fs-sm)] text-[var(--text-secondary)]">
                Every card is wanted by no more decks than the originals you own.
              </p>
            </div>
          ) : (
            <section aria-label={selectedDeck?.deckName ?? 'All overused'} className="flex flex-col gap-3">
              {visible.map((card) => (
                <OverusedCardRow key={card.cardName} card={card} focusDeckId={selectedDeckId} />
              ))}
            </section>
          )}
        </div>
      </div>
      {cards.length > 0 && (
        <PageFooter data-testid="reconcile-footer">
          Showing {visible.length.toLocaleString()} of {cards.length.toLocaleString()} overused cards
        </PageFooter>
      )}
    </PageShell>
  )
}
