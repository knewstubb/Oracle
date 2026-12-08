'use client'

/**
 * PrintingPicker — Modal showing all printings of a card as a visual grid.
 *
 * Features:
 * - Fetches all printings from Scryfall for a given card name
 * - Displays as image grid (card art thumbnails)
 * - Search/filter by set name or set code
 * - Highlights printings the user owns (for deck slot context)
 * - On select: calls onSelect with the chosen printing's scryfall_id + set info
 */

import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { X, Search, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { OVERLAY_BACKDROP } from '@/lib/overlay-classes'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ScryfallPrinting {
  id: string
  set: string
  set_name: string
  collector_number: string
  image_uris?: { small?: string; normal?: string }
  card_faces?: Array<{ image_uris?: { small?: string; normal?: string } }>
  prices?: { usd?: string | null }
  released_at?: string
  rarity?: string
}

export interface PrintingSelection {
  scryfallId: string
  setCode: string
  collectorNumber: string
  setName: string
}

/** Copies owned of one printing: total and a label such as "1 foil, 1 nonfoil". */
export interface OwnedCopies {
  total: number
  finishLabel: string
}

/** Groups the user's copies by printing, counting each finish. */
export function summariseOwnedCopies(copies: ReadonlyArray<{ scryfallPrintingId: string; finish?: string | null }>): Map<string, OwnedCopies> {
  const perPrinting = new Map<string, Map<string, number>>()
  for (const c of copies) {
    const finishes = perPrinting.get(c.scryfallPrintingId) ?? new Map<string, number>()
    const f = c.finish ?? 'nonfoil'
    finishes.set(f, (finishes.get(f) ?? 0) + 1)
    perPrinting.set(c.scryfallPrintingId, finishes)
  }
  const out = new Map<string, OwnedCopies>()
  for (const [id, finishes] of perPrinting) {
    const parts = [...finishes].map(([f, n]) => `${n} ${f}`)
    out.set(id, { total: [...finishes.values()].reduce((a, b) => a + b, 0), finishLabel: parts.join(', ') })
  }
  return out
}

interface PrintingPickerProps {
  open: boolean
  cardName: string
  /** Current printing scryfall_id (shown as selected) */
  currentScryfallId?: string | null
  /** Set of scryfall_printing_ids the user owns (highlighted with badge) */
  ownedPrintingIds?: Set<string>
  /** Map of scryfall_printing_id → location string for owned cards */
  ownedLocations?: Map<string, string>
  /** Per-printing copy counts, shown as "Own 2" on each printing */
  ownedCopies?: Map<string, OwnedCopies>
  onSelect: (printing: PrintingSelection) => void
  onClose: () => void
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function PrintingPicker({
  open,
  cardName,
  currentScryfallId,
  ownedPrintingIds,
  ownedLocations,
  ownedCopies,
  onSelect,
  onClose,
}: PrintingPickerProps) {
  const [search, setSearch] = useState('')

  // Reset search when opening (adjust state during render instead of in an effect)
  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) setSearch('')
  }

  // Fetch all printings from Scryfall
  const { data: printings, isLoading } = useQuery<ScryfallPrinting[]>({
    queryKey: ['scryfall-printings', cardName],
    queryFn: async () => {
      // Use Scryfall search to find all printings
      const res = await fetch(
        `https://api.scryfall.com/cards/search?q=!"${encodeURIComponent(cardName)}"&unique=prints&order=released`,
        { headers: { 'User-Agent': 'TheOracle/0.1.0' } }
      )
      if (!res.ok) return []
      const data = await res.json()
      return data.data ?? []
    },
    enabled: open && !!cardName,
    staleTime: 10 * 60 * 1000, // Cache for 10 min
  })

  // Filter by search
  const filtered = useMemo(() => {
    if (!printings) return []
    if (!search.trim()) return printings
    const q = search.toLowerCase()
    return printings.filter(p =>
      p.set.toLowerCase().includes(q) ||
      p.set_name.toLowerCase().includes(q) ||
      p.collector_number.toLowerCase().includes(q)
    )
  }, [printings, search])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className={`absolute inset-0 ${OVERLAY_BACKDROP}`} onClick={onClose} />

      {/* Modal */}
      <div
        className="relative z-10 flex h-[85vh] w-full flex-col overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl mx-4"
        style={{ maxWidth: 'var(--content-max-width)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: 'var(--border-default)' }}>
          <div>
            <h2 className="text-[length:var(--fs-lg)] font-semibold text-foreground">Choose Printing</h2>
            <p className="text-[length:var(--fs-xs)] text-muted-foreground">{cardName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-white/[0.05] hover:text-foreground"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Search */}
        <div className="border-b px-4 py-2" style={{ borderColor: 'var(--border-default)' }}>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              type="text"
              placeholder="Search by set name or code..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="h-8 w-full rounded-lg border bg-transparent pl-8 pr-3 text-[length:var(--fs-sm)] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)]"
              style={{ borderColor: 'var(--border-emphasis)' }}
              aria-label="Search printings"
            />
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-4" style={{ minHeight: '60vh' }}>
          {isLoading ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">
              {Array.from({ length: 10 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <div className="aspect-[5/7] animate-pulse rounded-lg bg-white/[0.06]" />
                  <div className="h-3 w-3/4 animate-pulse rounded bg-white/[0.06]" />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex min-h-[200px] items-center justify-center text-[length:var(--fs-sm)] text-muted-foreground">
              {search ? 'No printings match your search.' : 'No printings found.'}
            </div>
          ) : (
            <>
              {/* Owned printings first */}
              {(() => {
                const owned = filtered.filter(p => ownedPrintingIds?.has(p.id))
                const others = filtered.filter(p => !ownedPrintingIds?.has(p.id))

                return (
                  <>
                    {owned.length > 0 && (
                      <div className="mb-6">
                        <h3 className="mb-3 text-[length:var(--fs-xs)] font-medium uppercase tracking-wide text-muted-foreground">
                          In your collection ({owned.length})
                        </h3>
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">
                          {owned.map(printing => (
                            <PrintingCard
                              key={printing.id}
                              printing={printing}
                              cardName={cardName}
                              isCurrent={printing.id === currentScryfallId}
                              isOwned={true}
                              owned={ownedCopies?.get(printing.id)}
                              location={ownedLocations?.get(printing.id)}
                              onSelect={onSelect}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {others.length > 0 && (
                      <div>
                        <h3 className="mb-3 text-[length:var(--fs-xs)] font-medium uppercase tracking-wide text-muted-foreground">
                          All printings ({others.length})
                        </h3>
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">
                          {others.map(printing => (
                            <PrintingCard
                              key={printing.id}
                              printing={printing}
                              cardName={cardName}
                              isCurrent={printing.id === currentScryfallId}
                              isOwned={false}
                              onSelect={onSelect}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )
              })()}
            </>
          )}
        </div>

        {/* Footer info */}
        <div className="border-t px-4 py-2 text-[length:var(--fs-xs)] text-muted-foreground" style={{ borderColor: 'var(--border-default)' }}>
          {printings && `${filtered.length} of ${printings.length} printings`}
          {ownedPrintingIds && ownedPrintingIds.size > 0 && ` · ${ownedPrintingIds.size} owned`}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// PrintingCard — individual card in the grid
// ---------------------------------------------------------------------------

function PrintingCard({
  printing,
  cardName,
  isCurrent,
  isOwned,
  owned,
  location,
  onSelect,
}: {
  printing: ScryfallPrinting
  cardName: string
  isCurrent: boolean
  isOwned: boolean
  owned?: OwnedCopies
  location?: string
  onSelect: (printing: PrintingSelection) => void
}) {
  const imageUrl = printing.image_uris?.small ?? printing.card_faces?.[0]?.image_uris?.small ?? printing.image_uris?.normal ?? printing.card_faces?.[0]?.image_uris?.normal

  return (
    <button
      type="button"
      onClick={() => onSelect({
        scryfallId: printing.id,
        setCode: printing.set,
        collectorNumber: printing.collector_number,
        setName: printing.set_name,
      })}
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-lg border-2 text-left transition-all hover:shadow-lg',
        isCurrent ? 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/30' :
        isOwned ? 'border-[var(--signal-success)]/50' :
        'border-transparent hover:border-white/20'
      )}
    >
      {/* Card image */}
      <div className="relative">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={`${cardName} (${printing.set_name})`}
            loading="lazy"
            className="aspect-[5/7] w-full rounded-lg object-cover"
          />
        ) : (
          <div className="flex aspect-[5/7] w-full items-center justify-center rounded-lg bg-white/[0.05] text-[length:var(--fs-sm)] text-muted-foreground">
            {printing.set.toUpperCase()}
          </div>
        )}

        {isCurrent && (
          <div className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-[var(--accent-primary)] shadow" title="Current printing">
            <Check className="size-3 text-white" />
          </div>
        )}

        {isOwned && (
          <div
            data-testid="printing-owned-badge"
            title={owned?.finishLabel}
            className="absolute left-1 top-1 rounded-full bg-[var(--signal-success)] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white shadow"
          >
            Own {owned?.total ?? 1}
          </div>
        )}
      </div>

      {/* Set info below image */}
      <div className="px-1.5 py-1" style={{ backgroundColor: 'var(--bg-card)' }}>
        <span className="block truncate text-[length:var(--fs-xs)] font-medium text-foreground">
          {printing.set_name}
        </span>
        <span className="block truncate text-[length:var(--fs-xs)] text-muted-foreground">
          #{printing.collector_number} · {printing.set.toUpperCase()}
          {printing.prices?.usd && ` · $${printing.prices.usd}`}
        </span>
        {owned && (
          <span className="block truncate text-[length:var(--fs-xs)] text-[var(--signal-success)]">{owned.finishLabel}</span>
        )}
        {location && !owned && (
          <span className="block truncate text-[length:var(--fs-xs)] text-[var(--accent-primary-text)]">
            {location}
          </span>
        )}
      </div>
    </button>
  )
}
