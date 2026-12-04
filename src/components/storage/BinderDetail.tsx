'use client'

import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search, List, LayoutGrid } from 'lucide-react'
import { usePageHeader } from '@/contexts/PageHeaderContext'
import { Skeleton } from '@/components/ui/skeleton'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { AddToPicklistProvider, AddAllBar } from '@/components/AddToPicklist'
import { LoadMoreSentinel } from '@/components/LoadMoreSentinel'
import { BinderCardTable, type BinderKind } from './BinderCardTable'
import { NO_LOCATION_LABEL } from './binder-rail-items'
import { qtyByCardName, sortCopies, type SortDir, type SortKey } from '@/lib/storage/copy-actions'
import type { StorageCopy } from '@/lib/storage/copies'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface LocationDetail {
  locationName: string
  locationColor: string | null
  copies: StorageCopy[]
}

type ViewMode = 'list' | 'grid'

const PAGE_SIZE = 100

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

/** One binder page: a storage binder, "No location" (kind none), In your hand, or Missing. */
export function BinderDetail({ kind, locationId = null }: { kind: BinderKind; locationId?: number | null }) {
  // Add to Picklist exists on "No location" only for now (owner decision 2026-11-16).
  return kind === 'none' ? <AddToPicklistProvider><StorageDetail kind={kind} locationId={locationId} /></AddToPicklistProvider> : <StorageDetail kind={kind} locationId={locationId} />
}

const FALLBACK_TITLE: Record<BinderKind, string> = { none: NO_LOCATION_LABEL, hand: 'In your hand', missing: 'Missing', location: 'Loading...' }

function StorageDetail({ kind, locationId }: { kind: BinderKind; locationId: number | null }) {
  const isUnsorted = kind === 'none'

  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'name', dir: 'asc' })
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  const { data, isLoading, isError, refetch } = useQuery<LocationDetail>({
    queryKey: ['storage', 'location', kind === 'location' ? String(locationId) : kind],
    queryFn: async () => {
      const url = kind === 'location'
        ? `/api/storage/locations/${locationId}`
        : { none: '/api/storage/unsorted', hand: '/api/storage/in-hand', missing: '/api/storage/missing' }[kind]
      const res = await fetch(url)
      if (!res.ok) throw new Error('Failed to load')
      return res.json()
    },
    staleTime: 60 * 1000,
  })

  // Filter copies by search query
  const filteredCopies = useMemo(() => {
    const copies = data?.copies ?? []
    if (!searchQuery.trim()) return copies
    const query = searchQuery.toLowerCase()
    return copies.filter(
      (c) =>
        c.cardName.toLowerCase().includes(query) ||
        c.setName.toLowerCase().includes(query)
    )
  }, [data?.copies, searchQuery])

  // Qty counts every copy in the binder; sort runs over the whole filtered list, then we page.
  const qtyByName = useMemo(() => qtyByCardName(data?.copies ?? []), [data?.copies])
  const sortedCopies = useMemo(
    () => sortCopies(filteredCopies, sort.key, sort.dir, qtyByName),
    [filteredCopies, sort, qtyByName]
  )
  const visibleCopies = useMemo(
    () => sortedCopies.slice(0, visibleCount),
    [sortedCopies, visibleCount]
  )
  const hasMore = visibleCopies.length < sortedCopies.length
  // Loads the next batch when the list end nears the screen; resets to the first batch on search/sort change.
  const showMore = (
    <>
      <p className="pt-3 text-center text-[length:var(--fs-xs)] text-muted-foreground">
        Showing {visibleCopies.length.toLocaleString()} of {sortedCopies.length.toLocaleString()} cards
      </p>
      <LoadMoreSentinel
        hasMore={hasMore}
        loading={false}
        onLoadMore={() => setVisibleCount((n) => n + PAGE_SIZE)}
        endLabel="End of list"
      />
    </>
  )

  usePageHeader({
    title: data?.locationName ?? FALLBACK_TITLE[kind],
    subtitle: data ? `${data.copies.length} card${data.copies.length === 1 ? '' : 's'}` : undefined,
  })

  return (
    <div className="flex h-full min-w-0 flex-col">
        {/* Toolbar: Search + View Toggle */}
        {!isLoading && data && data.copies.length > 0 && (
          <div className="shrink-0 border-b px-4 py-3" style={{ borderColor: 'var(--border-default)' }}>
            <div className="flex items-center gap-3">
              {/* Search input */}
              <div className="relative max-w-[260px] flex-1">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  placeholder="Search cards…"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setVisibleCount(PAGE_SIZE)
                  }}
                  className="pl-8"
                  aria-label="Search cards in this location"
                />
              </div>

              {/* Spacer */}
              <div className="flex-1" />

              {/* Filtered count */}
              {searchQuery && (
                <span className="text-[length:var(--fs-sm)] text-muted-foreground">
                  {filteredCopies.length} of {data.copies.length}
                </span>
              )}

              {/* View toggle */}
              <div
                className="inline-flex overflow-hidden rounded-lg"
                style={{ border: '1px solid var(--border-emphasis)' }}
                role="radiogroup"
                aria-label="View mode"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={viewMode === 'list'}
                  aria-label="List view"
                  onClick={() => setViewMode('list')}
                  className={cn(
                    'flex items-center justify-center p-1.5 transition-colors',
                    viewMode === 'list' ? 'text-white' : 'text-muted-foreground hover:text-foreground'
                  )}
                  style={{
                    backgroundColor: viewMode === 'list' ? 'var(--accent-primary)' : 'transparent',
                  }}
                >
                  <List className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={viewMode === 'grid'}
                  aria-label="Grid view"
                  onClick={() => setViewMode('grid')}
                  className={cn(
                    'flex items-center justify-center p-1.5 transition-colors',
                    viewMode === 'grid' ? 'text-white' : 'text-muted-foreground hover:text-foreground'
                  )}
                  style={{
                    backgroundColor: viewMode === 'grid' ? 'var(--accent-primary)' : 'transparent',
                  }}
                >
                  <LayoutGrid className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}

        {isUnsorted && !isLoading && data && (
          <AddAllBar cards={data.copies.map((c) => ({ copyId: c.physicalCopyId, cardName: c.cardName }))} />
        )}

        {/* Content Area */}
        <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
          {isLoading ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full rounded-lg" />
              ))}
            </div>
          ) : isError ? (
            <div role="alert" className="m-4 rounded-lg border border-[var(--border-default)] p-4 text-[length:var(--fs-sm)]">
              Couldn&apos;t load this binder.{' '}
              <button type="button" onClick={() => void refetch()} className="min-h-11 underline">Try again</button>
            </div>
          ) : filteredCopies.length === 0 && data && data.copies.length > 0 ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              No cards match &ldquo;{searchQuery}&rdquo;
            </div>
          ) : filteredCopies.length === 0 ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              No cards in this binder.
            </div>
          ) : viewMode === 'grid' ? (
            /* ─── Grid View ─────────────────────────────────────── */
            <div className="grid grid-cols-3 gap-3 p-4 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {visibleCopies.map((copy) => (
                <div
                  key={copy.physicalCopyId}
                  className="group/tile relative aspect-[5/7] overflow-hidden rounded-lg"
                  style={{
                    border: copy.isProxy
                      ? '2px dashed var(--accent-primary)'
                      : '1px solid var(--border-default)',
                    boxShadow: copy.isProxy
                      ? '0 0 12px rgba(113,56,204,0.6), 0 0 4px rgba(113,56,204,0.3)'
                      : undefined,
                  }}
                >
                  {copy.scryfallPrintingId ? (
                    <img
                      src={`https://cards.scryfall.io/large/front/${copy.scryfallPrintingId.charAt(0)}/${copy.scryfallPrintingId.charAt(1)}/${copy.scryfallPrintingId}.jpg`}
                      alt={copy.cardName}
                      loading="lazy"
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  ) : (
                    <div
                      className="absolute inset-0 flex items-center justify-center bg-muted text-[length:var(--fs-sm)] text-muted-foreground p-2 text-center"
                      role="img"
                      aria-label={copy.cardName}
                    >
                      {copy.cardName}
                    </div>
                  )}

                  {/* Hover overlay */}
                  <div
                    className="absolute inset-0 flex flex-col items-center justify-center opacity-0 transition-opacity group-hover/tile:opacity-100"
                    style={{ backgroundColor: 'rgba(0,0,0,0.7)' }}
                  >
                    <span className="px-2 text-center text-[length:var(--fs-sm)] font-medium text-white">
                      {copy.cardName}
                    </span>
                    <span className="mt-1 text-[length:var(--fs-xs)] text-white/70">
                      {copy.setName}
                      {copy.isFoil ? ' · Foil' : ''}
                    </span>
                  </div>
                </div>
              ))}
              {showMore && <div className="col-span-full">{showMore}</div>}
            </div>
          ) : (
            /* ─── List View: the same table as the deck List view ─── */
            <div className="p-4">
              <BinderCardTable copies={visibleCopies} sort={sort} onSortChange={(s) => { setSort(s); setVisibleCount(PAGE_SIZE) }} qtyByName={qtyByName} kind={kind} currentLocationId={locationId} showAddToPicklist={isUnsorted} />
              {showMore}
            </div>
          )}
        </div>
    </div>
  )
}
