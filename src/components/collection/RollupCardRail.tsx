'use client'

import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Heart, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DeckPickerPopover, type ValidDeck } from '@/components/DeckPickerPopover'
import { CollectionCardDetails } from '@/components/card-details/CollectionCardDetails'
import { CollectionCopiesTab } from '@/components/card-details/CollectionCopiesTab'
import { useCollectionMain, useRefreshCollectionDetails } from '@/components/card-details/useCollectionCardDetailsData'
import { BottomSheet } from '@/components/layout/BottomSheet'
import { useIsMobile } from '@/hooks/useIsMobile'
import { CardStatGrid } from './rollup-phone'
import { createDeckInvalidators } from '@/hooks/useDeckQueryKeys'
import { useWishlist } from '@/hooks/useWishlist'
import { BulkActionBar } from './BulkActionBar'
import { CARD_DETAILS_LABELS as L } from '@/lib/card-details/labels'
import type { PrintingRowResponse } from '@/lib/collection-printing-utils'

/**
 * Right-hand rail for a rolled-up card: its counts, wishlist, every copy with where it lives and the copy actions
 * (everything Card Management's details window and bulk bar offer), plus the full card details window.
 */
export function RollupCardRail({ row, onClose }: { row: PrintingRowResponse; onClose: () => void }) {
  const oracleId = row.oracleId ?? ''
  const { data, isError, isPending } = useCollectionMain(oracleId)
  const refresh = useRefreshCollectionDetails(oracleId)
  const queryClient = useQueryClient()
  const wishlist = useWishlist()
  const wished = wishlist.entriesFor(row.cardName)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [showFull, setShowFull] = useState(false)
  const toggleInstance = (id: number) => setSelected((prev) => {
    const next = new Set(prev)
    if (!next.delete(id)) next.add(id)
    return next
  })
  const isSelected = (id: number) => selected.has(id)

  const [pickerOpened, setPickerOpened] = useState(false)
  const validDecks = useQuery<ValidDeck[]>({
    queryKey: ['valid-decks', row.cardName],
    queryFn: async () => {
      const res = await fetch(`/api/allocation/valid-decks?cardName=${encodeURIComponent(row.cardName)}`)
      if (!res.ok) throw new Error('valid decks failed')
      return res.json()
    },
    enabled: pickerOpened,
  })
  const addToDeck = async (deck: ValidDeck) => {
    try {
      const res = await fetch(`/api/decks/${deck.deckId}/cards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cardName: row.cardName }),
      })
      if (!res.ok) throw new Error('add failed')
      toast.success(`Added ${row.cardName} to ${deck.deckName} as Planned`)
      createDeckInvalidators(queryClient).invalidateDeck(deck.deckId)
      refresh()
      void queryClient.invalidateQueries({ queryKey: ['collection'] })
    } catch {
      toast.error(`Couldn't add ${row.cardName} to ${deck.deckName}. Nothing was changed.`)
    }
  }
  const short = row.shortfall ?? 0
  const isPhone = useIsMobile(768)

  const actions = (
    <>
      <Button variant="outline" size="sm" className="max-sm:h-11" onClick={() => wishlist.toggle(row.cardName, null)}>
        <Heart className="size-3.5" fill={wished.length ? 'currentColor' : 'none'} aria-hidden="true" />
        {wished.length ? 'Remove from wishlist' : 'Add to wishlist'}
      </Button>
      <DeckPickerPopover
        validDecks={validDecks.data ?? []}
        isLoading={validDecks.isFetching}
        onSelect={(d) => void addToDeck(d)}
        onOpenChange={(o) => { if (o) setPickerOpened(true) }}
      >
        <Button variant="outline" size="sm" className="max-sm:h-11">{L.addToDeck}</Button>
      </DeckPickerPopover>
      <Button variant="outline" size="sm" className="max-sm:h-11" onClick={() => setShowFull(true)}>Full card details</Button>
      {wished.length > 0 && (
        <p className="w-full text-[length:var(--fs-sm)] text-muted-foreground" data-testid="rail-wishlist-entries">
          On your wishlist{wished.some((w) => w.deck_name) ? ` for ${wished.map((w) => w.deck_name).filter(Boolean).join(', ')}` : ''}
        </p>
      )}
    </>
  )
  const copies = isPending ? <p className="p-4 text-[length:var(--fs-sm)] text-muted-foreground">Loading copies…</p>
    : isError || !data ? <p className="p-4 text-[length:var(--fs-sm)] text-muted-foreground">Couldn&apos;t load this card&apos;s copies.</p>
    : data.copies.length === 0 ? <p className="p-4 text-[length:var(--fs-sm)] text-muted-foreground">You don&apos;t own any copies{wished.length ? ' (it is on your wishlist).' : '.'}</p>
    : <CollectionCopiesTab data={{ ...data, rulings: [] }} refresh={refresh} isInstanceSelected={isSelected} onToggleInstance={toggleInstance} onPreview={() => {}} />
  const bulkBar = selected.size > 0 && (
    <BulkActionBar
      selectedCount={selected.size}
      selectedIds={[...selected]}
      onClear={() => setSelected(new Set())}
      onSuccess={() => {
        setSelected(new Set())
        refresh()
      }}
    />
  )
  const fullDetails = showFull && (
    <CollectionCardDetails oracleId={oracleId} cardName={row.cardName} isInstanceSelected={isSelected} onToggleInstance={toggleInstance} onClose={() => setShowFull(false)} />
  )

  if (isPhone) {
    return (
      <>
        <BottomSheet open onOpenChange={(o) => { if (!o) onClose() }} title={row.cardName} tall footer={bulkBar || undefined}>
          <div data-testid="rollup-card-sheet">
            <CardStatGrid owned={row.originalQty} proxy={row.proxyQty} allocated={row.usedByCount} shortfall={short} />
            <p className="mb-1 mt-4 text-[length:var(--fs-xs)] font-semibold uppercase tracking-wide text-muted-foreground">Where your copies are</p>
            <div className="-mx-4">{copies}</div>
            <div className="mt-3 flex flex-wrap items-center gap-2">{actions}</div>
          </div>
        </BottomSheet>
        {fullDetails}
      </>
    )
  }

  return (
    <aside
      aria-label={`${row.cardName} details`}
      data-testid="rollup-card-rail"
      className="flex min-h-0 flex-col bg-[var(--bg-canvas)] md:w-[520px] md:shrink-0 md:border-l md:border-[rgba(255,255,255,0.07)]"
    >
      <div className="flex shrink-0 items-start gap-2 border-b border-[rgba(255,255,255,0.07)] p-4 max-sm:p-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[length:var(--fs-lg)] font-semibold">{row.cardName}</h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[length:var(--fs-sm)] text-muted-foreground">
            <span>Owned {row.originalQty}</span>
            <span>Proxy {row.proxyQty}</span>
            <span>Allocated {row.usedByCount}</span>
            <span className="inline-flex items-center gap-1" style={short > 0 ? { color: 'var(--status-over)' } : undefined}>
              {short > 0 && <AlertTriangle className="size-3.5" aria-hidden="true" />}Short {short}
            </span>
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close details" className="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-[rgba(255,255,255,0.06)] max-sm:size-11">
          <X className="size-4" />
        </button>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[rgba(255,255,255,0.07)] p-3">{actions}</div>

      <div className="min-h-0 flex-1 overflow-auto">{copies}</div>

      {bulkBar}
      {fullDetails}
    </aside>
  )
}
