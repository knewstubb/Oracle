'use client'

/**
 * Binder contents as one flat table in the deck List-view style (same row class and height tokens). One row per
 * physical copy, so every action keeps acting on a real copy id. Click a column heading to sort; tick rows for
 * the bulk bar (Move / Assign / Pull / Lost). Deck-only parts of the deck row (status chip, categories) are left out.
 * What each action does: src/lib/storage/copy-actions.ts.
 */
import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { toast } from 'sonner'
import { CARD_LIST_ROW_CLASS } from '@/components/card-list/CardListSection'
import { CARD_SURFACE_CLASS, CARD_SURFACE_STYLE, LIST_HEADER_STYLE, STICKY_LIST_HEADER_CLASS } from '@/lib/ui-tokens'
import { Checkbox } from '@/components/ui/checkbox'
import { useCardHoverPreview, hideCardPreview } from '@/components/CardHoverPreview'
import { MobileCardPreview } from '@/components/MobileCardPreview'
import { ManaCost } from '@/components/ManaCost'
import { ColourPips } from '@/components/ColourPips'
import { DeckPickerPopover, type ValidDeck } from '@/components/DeckPickerPopover'
import { AddOneButton } from '@/components/AddToPicklist'
import { useIsMobile } from '@/hooks/useIsMobile'
import { formatPrice } from '@/lib/collection-printing-utils'
import { qtyByCardName, sortCopies, type SortDir, type SortKey } from '@/lib/storage/copy-actions'
import type { StorageCopy } from '@/lib/storage/copies'
import { ACTION_BUTTON_CLASS, BinderPickerPopover } from './BinderPickerPopover'
import { BinderBulkBar } from './BinderBulkBar'
import { useCopyActions } from './useCopyActions'
import { useStorageOverview } from './useStorageOverview'

/** Which binder the table is showing; decides which actions a row offers. */
export type BinderKind = 'location' | 'none' | 'hand' | 'missing'

const COL = {
  qty: { width: 40 },
  type: { width: 130, cls: 'hidden lg:inline' },
  printing: { width: 160, cls: 'hidden md:inline-flex' },
  condition: { width: 72, cls: 'hidden xl:inline' },
  colour: { width: 64, cls: 'hidden sm:flex' },
  cost: { width: 112, cls: 'hidden sm:flex' },
  price: { width: 56, cls: 'hidden md:inline' },
} as const

const ACTIONS_WIDTH: Record<BinderKind, number> = { location: 250, none: 250, hand: 150, missing: 110 }

export function BinderCardTable({
  copies,
  kind = 'location',
  currentLocationId = null,
  showAddToPicklist = false,
  sort,
  onSortChange,
  qtyByName,
}: {
  copies: readonly StorageCopy[]
  kind?: BinderKind
  currentLocationId?: number | null
  showAddToPicklist?: boolean
  /** Controlled sort: the parent sorts the whole binder before paging; leave unset to sort `copies` here. */
  sort?: { key: SortKey; dir: SortDir }
  onSortChange?: (sort: { key: SortKey; dir: SortDir }) => void
  /** Copies per card across the whole binder (not just `copies`). */
  qtyByName?: ReadonlyMap<string, number>
}) {
  const [ownSort, setOwnSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'name', dir: 'asc' })
  const { key: sortKey, dir: sortDir } = sort ?? ownSort
  const setSortState = onSortChange ?? setOwnSort
  const setSortKey = (key: SortKey) => setSortState({ key, dir: 'asc' })
  const setSortDir = (f: (d: SortDir) => SortDir) => setSortState({ key: sortKey, dir: f(sortDir) })
  const qty = useMemo(() => qtyByName ?? qtyByCardName(copies), [qtyByName, copies])
  const [picked, setSelected] = useState<ReadonlySet<number>>(new Set())
  const overview = useStorageOverview()
  const binders = useMemo(
    () => (overview.data?.locations ?? []).filter((l) => l.id !== currentLocationId),
    [overview.data, currentLocationId],
  )
  const rows = useMemo(() => sortCopies(copies, sortKey, sortDir, qty), [copies, sortKey, sortDir, qty])
  const actionsWidth = ACTIONS_WIDTH[kind] + (showAddToPicklist ? 90 : 0)

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else setSortKey(key)
  }
  const toggleOne = (id: number, on: boolean) =>
    setSelected((prev) => { const n = new Set(prev); if (on) n.add(id); else n.delete(id); return n })
  // Cards that left this list (moved, pulled, filtered out) drop out of the selection.
  const selected = useMemo(() => new Set(rows.filter((r) => picked.has(r.physicalCopyId)).map((r) => r.physicalCopyId)), [rows, picked])
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.physicalCopyId))

  return (
    <div data-testid="binder-card-table">
      <section className={CARD_SURFACE_CLASS} style={CARD_SURFACE_STYLE}>
        <div
          data-testid="binder-table-header"
          className={`${STICKY_LIST_HEADER_CLASS} flex min-h-[var(--card-list-row-h)] items-center gap-2 rounded-t-lg border-b px-3 text-[length:var(--fs-xs)] font-medium uppercase tracking-wide text-muted-foreground`}
          style={{ ...LIST_HEADER_STYLE, borderColor: 'var(--border-default)' }}
        >
          <Checkbox
            aria-label="Select all cards"
            title="Selects the cards loaded so far"
            checked={allSelected}
            indeterminate={!allSelected && selected.size > 0}
            onCheckedChange={(on) => setSelected(on ? new Set(rows.map((r) => r.physicalCopyId)) : new Set())}
          />
          <SortHeading label="Qty" k="qty" width={COL.qty.width} right sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
          <SortHeading label="Name" k="name" className="min-w-0 flex-1" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
          <SortHeading label="Type" k="type" className={COL.type.cls} width={COL.type.width} sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
          <SortHeading label="Printing" k="printing" className={COL.printing.cls} width={COL.printing.width} sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
          <span className={COL.condition.cls} style={{ width: COL.condition.width }}>Cond.</span>
          <SortHeading label="Colour" k="colour" className={COL.colour.cls} width={COL.colour.width} sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
          <span className={`${COL.cost.cls} justify-end`} style={{ width: COL.cost.width }}>Cost</span>
          <SortHeading label="Price" k="price" className={COL.price.cls} width={COL.price.width} right sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
          <span className="w-[72px] shrink-0" aria-hidden="true" />
          <span className="hidden sm:block shrink-0" style={{ width: actionsWidth }} aria-hidden="true" />
        </div>
        <label className="flex items-center gap-2 border-b px-3 py-1 text-[length:var(--fs-xs)] text-muted-foreground md:hidden" style={{ borderColor: 'var(--border-default)' }}>
          Sort by
          <select
            aria-label="Sort by"
            className="min-h-11 rounded-md border border-[var(--border-default)] bg-card px-2 text-[length:var(--fs-sm)] text-foreground"
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
          >
            <option value="name">Name</option>
            <option value="qty">Qty</option>
            <option value="type">Type</option>
            <option value="printing">Printing</option>
            <option value="price">Price</option>
            <option value="colour">Colour</option>
          </select>
          <button type="button" className="min-h-11 px-2 underline" onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}>
            {sortDir === 'asc' ? 'Ascending' : 'Descending'}
          </button>
        </label>
        <div role="list" aria-label="Cards" className="flex flex-col py-1">
          {rows.map((copy) => (
            <BinderCardRow
              key={copy.physicalCopyId}
              copy={copy}
              qty={qty.get(copy.cardName) ?? 1}
              kind={kind}
              binders={binders}
              actionsWidth={actionsWidth}
              selected={selected.has(copy.physicalCopyId)}
              onSelect={(on) => toggleOne(copy.physicalCopyId, on)}
              showAddToPicklist={showAddToPicklist}
            />
          ))}
        </div>
      </section>
      {selected.size > 0 && (
        <BinderBulkBar
          kind={kind}
          selectedCopies={rows.filter((r) => selected.has(r.physicalCopyId))}
          binders={binders}
          onClear={() => setSelected(new Set())}
        />
      )}
    </div>
  )
}

function SortHeading({
  label, k, sortKey, sortDir, onSort, className = '', width, right,
}: {
  label: string
  k: SortKey
  sortKey: SortKey
  sortDir: SortDir
  onSort: (k: SortKey) => void
  className?: string
  width?: number
  right?: boolean
}) {
  const active = sortKey === k
  return (
    <span className={`${className} shrink-0 ${right ? 'justify-end text-right' : ''} ${width === undefined ? 'shrink' : ''}`} style={width === undefined ? undefined : { width }} aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => onSort(k)}
        className={`inline-flex items-center gap-1 uppercase tracking-wide hover:text-foreground ${active ? 'text-foreground' : ''}`}
        aria-label={`Sort by ${label.toLowerCase()}`}
      >
        {label}
        {active && (sortDir === 'asc' ? <ArrowUp className="size-3" aria-hidden="true" /> : <ArrowDown className="size-3" aria-hidden="true" />)}
      </button>
    </span>
  )
}

function BinderCardRow({
  copy, qty, kind, binders, actionsWidth, selected, onSelect, showAddToPicklist,
}: {
  copy: StorageCopy
  qty: number
  kind: BinderKind
  binders: readonly import('./binder-rail-items').OverviewLocation[]
  actionsWidth: number
  selected: boolean
  onSelect: (on: boolean) => void
  showAddToPicklist: boolean
}) {
  const isMobile = useIsMobile()
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false)
  const { triggerProps } = useCardHoverPreview({ scryfallId: copy.scryfallPrintingId, cardName: copy.cardName })
  const condition = copy.condition ? copy.condition.replace('_', ' ') : null
  const actions = useCopyActions()
  const ids = [copy.physicalCopyId]
  const busy = actions.isPending

  return (
    <>
      <div role="listitem" className={`${CARD_LIST_ROW_CLASS} max-sm:flex-wrap max-sm:py-1`}>
        <Checkbox aria-label={`Select ${copy.cardName}`} checked={selected} onCheckedChange={(on) => onSelect(!!on)} />
        <span className="shrink-0 text-right text-[length:var(--fs-xs)] tabular-nums text-muted-foreground" style={{ width: COL.qty.width }} aria-label={`${qty} in this binder`}>{qty}</span>

        <div className="min-w-0 flex-1">
          <button
            type="button"
            className="block max-w-full truncate text-left text-[length:var(--fs-sm)] cursor-pointer hover:underline focus-visible:underline max-sm:min-h-11"
            onClick={() => { hideCardPreview(); if (isMobile) setMobilePreviewOpen(true) }}
            {...(isMobile ? {} : triggerProps)}
          >
            {copy.cardName}
          </button>
          {copy.note && <div className="truncate text-[length:var(--fs-xs)] text-muted-foreground">{copy.note}</div>}
        </div>

        <span className={`${COL.type.cls} shrink-0 truncate text-[length:var(--fs-xs)] text-muted-foreground`} style={{ width: COL.type.width }}>
          {(copy.typeLine ?? '').split('—')[0].trim()}
        </span>

        <span className={`${COL.printing.cls} shrink-0 items-center gap-1 text-[length:var(--fs-xs)] text-muted-foreground`} style={{ width: COL.printing.width }}>
          {copy.setCode && (
            <i className={`ss ss-${copy.setCode.toLowerCase()} ss-fw ss-${copy.rarity || 'common'} ss-grad`} style={{ fontSize: '14px' }} aria-hidden="true" />
          )}
          <span className="truncate">{copy.setName || copy.setCode?.toUpperCase()}</span>
        </span>

        <span className={`${COL.condition.cls} shrink-0 truncate text-[length:var(--fs-xs)] capitalize text-muted-foreground`} style={{ width: COL.condition.width }}>
          {condition}
        </span>

        <span className={`${COL.colour.cls} shrink-0 items-center`} style={{ width: COL.colour.width }}>
          <ColourPips colours={copy.colorIdentity} size={14} />
        </span>

        <span className={`${COL.cost.cls} shrink-0 justify-end`} style={{ width: COL.cost.width }}>
          <ManaCost cost={copy.manaCost} />
        </span>

        <span className={`${COL.price.cls} shrink-0 text-[length:var(--fs-xs)] tabular-nums text-muted-foreground`} style={{ width: COL.price.width, textAlign: 'right' }}>
          {formatPrice(copy.priceUsd)}
        </span>

        {/* Copy markers sit where the deck row shows its status chip */}
        <span className="flex w-[72px] shrink-0 items-center justify-end gap-1">
          {copy.isFoil && (
            <span className="rounded-full px-1.5 py-0.5 text-[length:var(--fs-xs)] font-medium text-muted-foreground" style={{ background: 'rgba(255,255,255,0.06)' }}>
              Foil
            </span>
          )}
          {copy.isProxy && (
            <span className="rounded-full px-1.5 py-0.5 text-[length:var(--fs-xs)] font-medium" style={{ background: 'rgba(113,56,204,0.15)', color: 'var(--accent-primary-text)' }}>
              Proxy
            </span>
          )}
        </span>

        <span className="flex shrink-0 items-center justify-end gap-1 max-sm:w-full" style={isMobile ? undefined : { width: actionsWidth }}>
          {kind === 'missing' ? (
            <BinderPickerPopover
              label="Found it"
              ariaLabel={`Found it: ${copy.cardName}`}
              binders={binders}
              extras={[{ key: 'in_hand', label: 'In your hand' }]}
              disabled={busy}
              onPickExtra={() => actions.mutate({ action: 'found', copyIds: ids, to: { kind: 'in_hand' } })}
              onPickBinder={(locationId) => actions.mutate({ action: 'found', copyIds: ids, to: { kind: 'location', locationId } })}
            />
          ) : (
            <>
              {showAddToPicklist && <AddOneButton card={{ copyId: copy.physicalCopyId, cardName: copy.cardName }} />}
              <BinderPickerPopover
                label={kind === 'hand' ? 'Put in…' : 'Move'}
                ariaLabel={`${kind === 'hand' ? 'Put in a binder' : 'Move to another binder'}: ${copy.cardName}`}
                binders={binders}
                disabled={busy}
                onPickBinder={(locationId) => actions.mutate({ action: 'move', copyIds: ids, locationId })}
              />
              {kind !== 'hand' && (
                <button type="button" className={ACTION_BUTTON_CLASS} aria-label={`Pull ${copy.cardName} out of the binder`} disabled={busy} onClick={() => actions.mutate({ action: 'pull', copyIds: ids })}>
                  Pull
                </button>
              )}
              <button type="button" className={ACTION_BUTTON_CLASS} aria-label={`Mark ${copy.cardName} as lost`} disabled={busy} onClick={() => actions.mutate({ action: 'lost', copyIds: ids })}>
                Lost
              </button>
              {kind !== 'hand' && <StorageCopyAssignButton cardName={copy.cardName} physicalCopyId={copy.physicalCopyId} />}
            </>
          )}
        </span>
      </div>

      <MobileCardPreview
        cardName={copy.cardName}
        scryfallId={copy.scryfallPrintingId}
        isOpen={mobilePreviewOpen}
        onClose={() => setMobilePreviewOpen(false)}
      />
    </>
  )
}

/** Assign this copy to a deck. Fetches valid decks when the picker opens. */
function StorageCopyAssignButton({ cardName, physicalCopyId }: { cardName: string; physicalCopyId: number }) {
  const queryClient = useQueryClient()
  const [opened, setOpened] = useState(false)

  const { data: validDecks, isLoading } = useQuery<ValidDeck[]>({
    queryKey: ['valid-decks', cardName],
    queryFn: async () => {
      const res = await fetch(`/api/allocation/valid-decks?cardName=${encodeURIComponent(cardName)}`)
      if (!res.ok) return []
      return res.json()
    },
    staleTime: 60 * 1000,
    enabled: opened,
  })

  const assignMutation = useMutation({
    mutationFn: async (targetDeckId: number) => {
      const actionsRes = await fetch(`/api/decks/${targetDeckId}/card-actions/${encodeURIComponent(cardName)}`)
      if (!actionsRes.ok) throw new Error('Could not check target deck')

      const res = await fetch('/api/allocation/reassign-to-deck', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ physicalCopyId, targetDeckId, cardName }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        if (err.error?.includes('not currently assigned')) {
          const slotRes = await fetch('/api/allocation/assign-free-copy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ physicalCopyId, targetDeckId, cardName }),
          })
          if (!slotRes.ok) {
            const slotErr = await slotRes.json().catch(() => ({}))
            throw new Error(slotErr.error || 'Assign failed')
          }
          return slotRes.json()
        }
        throw new Error(err.error || 'Assign failed')
      }
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['storage'] })
      queryClient.invalidateQueries({ queryKey: ['collection'] })
      toast.success(`Assigned ${cardName} to deck`)
    },
    onError: (err) => toast.error(err.message),
  })

  return (
    <DeckPickerPopover
      validDecks={validDecks ?? []}
      isLoading={isLoading}
      onOpenChange={(o) => { if (o) setOpened(true) }}
      onSelect={(deck) => assignMutation.mutate(deck.deckId)}
      disabled={assignMutation.isPending}
      label="Assign"
    />
  )
}
