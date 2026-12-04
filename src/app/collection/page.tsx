'use client'

import { useState, useCallback, useEffect } from 'react'
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { formatPrice } from '@/lib/collection-printing-utils'
import { cn } from '@/lib/utils'
import { useCollectionRollup } from '@/hooks/useCollectionRollup'
import { useCollectionPrintings } from '@/hooks/useCollectionPrintings'
import { CollectionImportButton } from '@/components/collection/CollectionImportButton'
import { CollectionExportButton } from '@/components/collection/CollectionExportButton'
import {
  CollectionToolbar,
  getPersistedViewMode,
  ROLLUP_KEY,
  VIEW_MODE_KEY,
  type ViewMode,
} from '@/components/collection/CollectionToolbar'
import { CollectionTagFilter, TagEmptyState, TagSummaryLine } from '@/components/collection/CollectionTagFilter'
import type { TagMatch } from '@/lib/card-tags-read'
import { CollectionGridView } from '@/components/collection/CollectionGridView'
import { PrintingListView } from '@/components/collection/PrintingListView'
import { PriceStaleIndicator } from '@/components/collection/PriceStaleIndicator'
import { usePageHeader } from '@/contexts/PageHeaderContext'
import type {
  SortField,
  PrintingSortField,
  SortDirection,
  StatusFilter,
  ColorIdentityMode,
} from '@/lib/collection-filters'

/* ─── Page Component ────────────────────────────────────────────────── */

export default function CollectionPage() {

  // ─── Proxy toggle ──────────────────────────────────────────────
  const [includeProxies, setIncludeProxies] = useState(false)
  // List view Roll up: one row per card instead of one per printing (remembered, read with the view below)
  const [rollup, setRollup] = useState(false)

  // ─── Toolbar state ─────────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState('')
  const [sortField, setSortField] = useState<SortField>('cardName')
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc')
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [selectedColors, setSelectedColors] = useState<string[]>([])
  const [colorMode, setColorMode] = useState<ColorIdentityMode>('exact')
  const [activeStatuses, setActiveStatuses] = useState<StatusFilter[]>([])
  const [basicOnly, setBasicOnly] = useState(false)
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [tagsMatch, setTagsMatch] = useState<TagMatch>('all')

  // ─── Printing-specific sort state ──────────────────────────────
  const [printingSortField, setPrintingSortField] = useState<PrintingSortField>('cardName')
  const [printingSortDirection, setPrintingSortDirection] = useState<SortDirection>('asc')

  // ─── View resolution (F1) ───────────────────────────────────────
  // The active view (and therefore which dataset is enabled) is unknown
  // until the persisted/mobile preference has been resolved once after
  // hydration. Neither dataset may fetch before that resolution commits.
  const [viewResolved, setViewResolved] = useState(false)

  useEffect(() => {
    const resolveIsMobile = () => {
      try {
        return window.matchMedia('(max-width: 639px)').matches
      } catch {
        return false
      }
    }

    let resolvedView: ViewMode
    let resolvedRollup = false
    try {
      resolvedRollup = localStorage.getItem(ROLLUP_KEY) === 'true'

      const raw = localStorage.getItem(VIEW_MODE_KEY)
      resolvedView = raw === null
        ? (resolveIsMobile() ? 'list' : 'grid')
        : getPersistedViewMode(raw)
    } catch {
      // Storage access exception: log once and fall back to the viewport
      // default rather than leaving both datasets disabled forever.
      console.warn('Collection view preference unavailable; using viewport default.')
      resolvedView = resolveIsMobile() ? 'list' : 'grid'
    }

    queueMicrotask(() => {
      setViewMode(resolvedView)
      setRollup(resolvedRollup)
      setViewResolved(true)
    })
  }, [])

  // ─── Pagination state ──────────────────────────────────────────
  const [currentPage, setCurrentPage] = useState(1)
  const [printingPage, setPrintingPage] = useState(1)

  const isPrintingView = viewMode === 'list'

  // ─── F2: committed search + atomic parameter/page transitions ──
  // `onSearchChange` already fires only after the toolbar's own single
  // 300ms pause, so `searchQuery` here is the committed value — no
  // second page-level debounce is applied. Each handler below commits its
  // parameter and the associated page reset(s) together, in the same
  // event, so no render observes a new filter with a stale page.
  const handleSearchChange = useCallback(
    (value: string) => {
      if (value === searchQuery) return
      setSearchQuery(value)
      setCurrentPage(1)
      setPrintingPage(1)
    },
    [searchQuery]
  )

  const handleColorsChange = useCallback((colors: string[]) => {
    setSelectedColors(colors)
    setCurrentPage(1)
    setPrintingPage(1)
  }, [])

  const handleColorModeChange = useCallback((mode: ColorIdentityMode) => {
    setColorMode(mode)
    setCurrentPage(1)
    setPrintingPage(1)
  }, [])

  const handleBasicOnlyChange = useCallback((value: boolean) => {
    setBasicOnly(value)
    setCurrentPage(1)
    setPrintingPage(1)
  }, [])
  const handleStatusChange = useCallback((statuses: StatusFilter[]) => {
    setActiveStatuses(statuses)
    setCurrentPage(1)
    setPrintingPage(1)
  }, [])
  const handleTagsChange = useCallback((keys: string[]) => {
    setSelectedTags(keys)
    setCurrentPage(1)
    setPrintingPage(1)
  }, [])
  const handleTagsMatchChange = useCallback((match: TagMatch) => {
    setTagsMatch(match)
    setCurrentPage(1)
    setPrintingPage(1)
  }, [])
  const handleClearAllFilters = useCallback(() => {
    setSearchQuery('')
    setSelectedColors([])
    setActiveStatuses([])
    setBasicOnly(false)
    setSelectedTags([])
    setCurrentPage(1)
    setPrintingPage(1)
  }, [])
  const handleIncludeProxiesChange = useCallback(() => {
    setIncludeProxies((prev) => !prev)
    setPrintingPage(1)
  }, [])

  const handleRollupChange = useCallback((value: boolean) => {
    setRollup(value)
    setPrintingPage(1)
  }, [])

  // ─── Fetch rollup data via hook (server-side paginated) ────────
  const { data: rollupData, rows, totalCount, page, pageSize, lastPriceRefresh, isPriceStale, isLoading, isFetching, error, expand } =
    useCollectionRollup({
      tab: 'collection',
      page: currentPage,
      pageSize: 50,
      search: searchQuery,
      sort: sortField,
      sortDir: sortDirection,
      colors: selectedColors,
      colorMode,
      basic: basicOnly,
      tags: selectedTags,
      tagsMatch,
      statuses: activeStatuses,
      enabled: viewResolved && !isPrintingView,
    })

  // ─── Fetch printing-level data via hook (only in list view) ─────
  const {
    data: printingData,
    isLoading: printingLoading,
    isFetching: printingIsFetching,
    error: printingError,
  } = useCollectionPrintings({
    page: printingPage,
    pageSize: 100,
    search: searchQuery,
    sort: printingSortField,
    sortDir: printingSortDirection,
    colors: selectedColors,
    colorMode,
    includeProxies,
    rollup,
    basic: basicOnly,
    tags: selectedTags,
    tagsMatch,
    statuses: activeStatuses,
    enabled: viewResolved && isPrintingView,
  })

  // Wrapper: CollectionGridView expects expand to return PrintingSubgroupRow[]
  const expandSubgroups = useCallback(
    async (cardDefinitionId: number) => {
      const result = await expand(cardDefinitionId)
      return result.subgroups
    },
    [expand]
  )

  // ─── Printing sort toggle handler ──────────────────────────────
  const handlePrintingSort = useCallback(
    (field: PrintingSortField) => {
      if (field === printingSortField) {
        setPrintingSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))
      } else {
        setPrintingSortField(field)
        setPrintingSortDirection('asc')
      }
      setPrintingPage(1)
    },
    [printingSortField]
  )

  // ─── Derived state ─────────────────────────────────────────────
  const activeIsLoading = isPrintingView ? printingLoading : isLoading
  const activeError = isPrintingView ? printingError : error
  const activeIsPriceStale = isPrintingView
    ? (printingData?.isPriceStale ?? false)
    : isPriceStale
  const activeLastPriceRefresh = isPrintingView
    ? (printingData?.lastPriceRefresh ?? null)
    : lastPriceRefresh

  // Server-paginated rows (no client-side filtering needed)
  const printingRows = printingData?.rows ?? []
  const printingTotalCount = printingData?.totalCount ?? 0

  // Whether the *active* view has ever produced a real response. `data` stays
  // `undefined` until the query's first success (`placeholderData` then keeps
  // the previous page's data visible across subsequent refetches/errors), so
  // this is `false` only during preference resolution, the very first active
  // fetch, and a first-fetch failure — never a confirmed empty result.
  const hasActiveData = viewResolved && (isPrintingView ? printingData !== undefined : rollupData !== undefined)

  // Counts for UI display
  // Use the appropriate total count based on which view is active
  // Grid view uses rollup totalCount; list view uses printingTotalCount
  // Before real data has arrived for the active view, no count is known yet
  // — never present a disabled/pending query's default as zero-owned.
  const ownedCount = !hasActiveData
    ? null
    : isPrintingView
      ? (includeProxies
          ? printingRows.filter((r) => !r.isProxy).length  // page approximation when showing mixed
          : printingTotalCount)  // total when only showing owned
      : totalCount  // grid view uses rollup count (which doesn't include proxies)
  const proxyCount = hasActiveData ? printingRows.filter((r) => r.isProxy).length : 0

  // Card count for the Tag filter: null while the answer for the current Tags is still being worked out.
  const tagResultCount = !hasActiveData || (isPrintingView ? printingIsFetching : isFetching)
    ? null
    : isPrintingView
      ? printingTotalCount
      : totalCount
  // Pagination derived state
  const totalPages = Math.ceil(totalCount / pageSize)
  const printingTotalPages = Math.ceil(printingTotalCount / (printingData?.pageSize ?? 100))
  const showPagination = !isPrintingView && totalPages > 1
  const showPrintingPagination = isPrintingView && printingTotalPages > 1

  // Collection value shown in the page subtitle (replaces the old value banner)
  const { data: valueData } = useQuery<{ totalMarketValue?: number }>({
    queryKey: ['collection-value'],
    queryFn: () => fetch('/api/collection/value').then((r) => r.json()),
    staleTime: 5 * 60 * 1000,
  })
  const collectionValue =
    typeof valueData?.totalMarketValue === 'number' ? valueData.totalMarketValue : null
  // Set page header at layout level
  usePageHeader({
    title: 'Collection',
    subtitle: (
      <>
        {ownedCount === null ? 'Loading...' : `${ownedCount.toLocaleString()} owned`}
        {includeProxies && proxyCount > 0 && ` · ${proxyCount} proxies`}
        {collectionValue !== null && ` · ${formatPrice(collectionValue)} value`}
      </>
    ),
    subtitleKey: `${ownedCount}-${proxyCount}-${includeProxies}-${collectionValue}`,
    actions: (
      <>
        <CollectionExportButton />
        <CollectionImportButton />
      </>
    ),
  })

  return (
    <div className="flex h-full flex-col bg-[var(--bg-canvas)]">
      {/* Max-width container: 1520px centered, fluid below */}
      <div className="mx-auto flex h-full w-full max-w-[var(--content-max-width)] flex-col">

      {/* ─── Tab Navigation ──────────────────────────────────────── */}
      {/* ─── Browsing View ───────────────────────────────────────── */}
      <div className="flex min-h-0 flex-1 flex-col">
          {/* ─── Price Stale Indicator ───────────────────────────── */}
          {activeIsPriceStale && !isPrintingView && (
            <div className="px-5 pt-2">
              <PriceStaleIndicator
                isPriceStale={activeIsPriceStale}
                lastPriceRefresh={activeLastPriceRefresh}
              />
            </div>
          )}

          {/* ─── Toolbar + Proxy Toggle ──────────────────────────── */}
          <div className="flex items-center">
            <div className="flex-1">
              <CollectionToolbar
                searchQuery={searchQuery}
                onSearchChange={handleSearchChange}
                sortField={isPrintingView ? printingSortField : sortField}
                onSortFieldChange={(field) => {
                  if (isPrintingView) {
                    setPrintingSortField(field as PrintingSortField)
                    setPrintingPage(1)
                  } else {
                    setSortField(field as SortField)
                    setCurrentPage(1)
                  }
                }}
                sortDirection={isPrintingView ? printingSortDirection : sortDirection}
                onSortDirectionChange={(dir) => {
                  if (isPrintingView) {
                    setPrintingSortDirection(dir)
                    setPrintingPage(1)
                  } else {
                    setSortDirection(dir)
                    setCurrentPage(1)
                  }
                }}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                selectedColors={selectedColors}
                onColorsChange={handleColorsChange}
                colorMode={colorMode}
                onColorModeChange={handleColorModeChange}
                activeStatuses={activeStatuses}
                onStatusChange={handleStatusChange}
                sortContext={isPrintingView ? 'printing' : 'rollup'}
                basicOnly={basicOnly}
                onBasicOnlyChange={handleBasicOnlyChange}
                rollup={rollup}
                onRollupChange={isPrintingView ? handleRollupChange : undefined}
                tagControl={
                  <CollectionTagFilter
                    selectedTags={selectedTags}
                    onTagsChange={handleTagsChange}
                    tagsMatch={tagsMatch}
                    onTagsMatchChange={handleTagsMatchChange}
                    resultCount={tagResultCount}
                  />
                }
              />
            </div>
            {/* Proxy toggle chip */}
            {isPrintingView && proxyCount > 0 && (
              <button
                type="button"
                onClick={handleIncludeProxiesChange}
                className={cn(
                  'mr-4 shrink-0 rounded-full px-2.5 py-[4px] text-[11px] transition-colors',
                  includeProxies
                    ? 'border-[rgba(107,138,255,0.4)] bg-[rgba(107,138,255,0.1)] text-[#6B8AFF]'
                    : 'text-[rgba(255,255,255,0.35)] hover:bg-[rgba(255,255,255,0.05)] hover:text-[rgba(255,255,255,0.5)]'
                )}
                style={{
                  border: includeProxies
                    ? '0.5px solid rgba(107,138,255,0.4)'
                    : '0.5px solid rgba(255,255,255,0.1)',
                }}
                aria-pressed={includeProxies}
              >
                Proxies ({proxyCount})
              </button>
            )}
          </div>

          <TagSummaryLine
            selectedTags={selectedTags}
            tagsMatch={tagsMatch}
            resultCount={tagResultCount}
            onClear={() => handleTagsChange([])}
          />
          {/* ─── Main Content: Loading / Error / Empty / Data ──── */}
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* Spinner over the table while a filter/search/sort answer is loading */}
            {hasActiveData && (isPrintingView ? printingIsFetching : isFetching) && (
              <div
                className="absolute inset-0 z-10 flex items-center justify-center bg-black/60"
                role="status"
                aria-label="Updating results"
              >
                <Loader2 className="size-8 animate-spin text-[var(--ring)]" aria-hidden="true" />
              </div>
            )}
            {activeError ? (
              <ErrorState onRetry={() => window.location.reload()} />
            ) : !viewResolved || (isPrintingView ? (printingLoading && printingRows.length === 0) : (isLoading && rows.length === 0)) ? (
              // Before view resolution, or on first load of the active view
              // with no usable data yet, retain the existing shell/skeleton.
              // A disabled query's isLoading=false must not bypass this.
              <LoadingSkeleton viewMode={viewMode} />
            ) : isPrintingView ? (
              printingRows.length === 0 ? (
                selectedTags.length > 0 ? (
                  <TagEmptyState selectedTags={selectedTags} tagsMatch={tagsMatch} onClearTags={() => handleTagsChange([])} onClearAll={handleClearAllFilters} />
                ) : (
                  <EmptyState hasFilters={searchQuery !== '' || selectedColors.length > 0 || activeStatuses.length > 0 || basicOnly} />
                )
              ) : (
                <div className={cn("flex-1 overflow-y-auto", printingIsFetching && "opacity-70 transition-opacity")}>
                  <PrintingListView
                    rows={printingRows}
                    sortField={printingSortField}
                    sortDirection={printingSortDirection}
                    onSort={handlePrintingSort}
                    rolledUp={rollup}
                  />
                </div>
              )
            ) : (
              rows.length === 0 ? (
                selectedTags.length > 0 ? (
                  <TagEmptyState selectedTags={selectedTags} tagsMatch={tagsMatch} onClearTags={() => handleTagsChange([])} onClearAll={handleClearAllFilters} />
                ) : (
                  <EmptyState hasFilters={searchQuery !== '' || selectedColors.length > 0 || basicOnly} />
                )
              ) : (
                <div className={cn("flex-1 overflow-y-auto p-4", isFetching && "opacity-70 transition-opacity")}>
                  <CollectionGridView rows={rows} onExpand={expandSubgroups} />
                </div>
              )
            )}
          </div>

          {/* ─── Footer with pagination (sticky bottom) ────────── */}
          <div
            className="sticky bottom-0 z-10 flex items-center gap-2.5 px-4 py-2.5"
            style={{ borderTop: '0.5px solid rgba(255,255,255,0.06)', backgroundColor: 'var(--bg-canvas)' }}
          >
            <span className="text-[11px]" style={{ color: 'rgba(255,255,255,0.25)' }}>
              {!hasActiveData ? (
                'Loading...'
              ) : isPrintingView ? (
                <>
                  Showing{' '}
                  <span style={{ color: 'rgba(255,255,255,0.5)' }}>
                    {printingRows.length.toLocaleString()}
                  </span>{' '}
                  of{' '}
                  <span style={{ color: 'rgba(255,255,255,0.5)' }}>
                    {(printingTotalCount ?? 0).toLocaleString()}
                  </span>{' '}
                  cards
                  {printingTotalPages > 1 && (
                    <> · Page {printingPage} of {printingTotalPages}</>
                  )}
                </>
              ) : (
                <>
                  Showing{' '}
                  <span style={{ color: 'rgba(255,255,255,0.5)' }}>
                    {rows.length.toLocaleString()}
                  </span>{' '}
                  of{' '}
                  <span style={{ color: 'rgba(255,255,255,0.5)' }}>
                    {(totalCount ?? 0).toLocaleString()}
                  </span>{' '}
                  cards
                  {totalPages > 1 && (
                    <> · Page {currentPage} of {totalPages}</>
                  )}
                </>
              )}
            </span>

            {/* Pagination controls for list view */}
            {showPrintingPagination && (
              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPrintingPage(p => Math.max(1, p - 1))}
                  disabled={printingPage <= 1}
                  className="rounded p-1 text-muted-foreground transition-colors hover:bg-[rgba(255,255,255,0.05)] hover:text-foreground disabled:opacity-30 disabled:pointer-events-none"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPrintingPage(p => Math.min(printingTotalPages, p + 1))}
                  disabled={printingPage >= printingTotalPages}
                  className="rounded p-1 text-muted-foreground transition-colors hover:bg-[rgba(255,255,255,0.05)] hover:text-foreground disabled:opacity-30 disabled:pointer-events-none"
                  aria-label="Next page"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            )}

            {/* Pagination controls for grid view */}
            {showPagination && (
              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage <= 1}
                  className="rounded p-1 text-muted-foreground transition-colors hover:bg-[rgba(255,255,255,0.05)] hover:text-foreground disabled:opacity-30 disabled:pointer-events-none"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage >= totalPages}
                  className="rounded p-1 text-muted-foreground transition-colors hover:bg-[rgba(255,255,255,0.05)] hover:text-foreground disabled:opacity-30 disabled:pointer-events-none"
                  aria-label="Next page"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            )}
          </div>
      </div>{/* end browsing view */}
      </div>{/* end max-width container */}
    </div>
  )
}

/* ─── Loading Skeleton ──────────────────────────────────────────────── */

function LoadingSkeleton({ viewMode }: { viewMode: ViewMode }) {
  if (viewMode === 'grid') {
    return (
      <div className="flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <div
                className="aspect-[5/7] w-full animate-pulse rounded-lg"
                style={{ background: 'rgba(255,255,255,0.04)' }}
              />
              <div
                className="h-3 w-3/4 animate-pulse rounded"
                style={{ background: 'rgba(255,255,255,0.04)' }}
              />
              <div
                className="h-3 w-1/2 animate-pulse rounded"
                style={{ background: 'rgba(255,255,255,0.04)' }}
              />
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 space-y-0">
      {Array.from({ length: 12 }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-2 px-4 py-2.5"
          style={{
            borderBottom: '0.5px solid rgba(255,255,255,0.04)',
            background: i % 2 === 0 ? 'rgba(255,255,255,0.015)' : 'transparent',
          }}
        >
          <div
            className="h-3.5 w-3.5 animate-pulse rounded"
            style={{ background: 'rgba(255,255,255,0.05)' }}
          />
          <div
            className="h-3.5 flex-1 animate-pulse rounded"
            style={{ background: 'rgba(255,255,255,0.05)', maxWidth: '180px' }}
          />
          <div
            className="ml-auto h-3.5 w-10 animate-pulse rounded"
            style={{ background: 'rgba(255,255,255,0.04)' }}
          />
          <div
            className="h-3.5 w-10 animate-pulse rounded"
            style={{ background: 'rgba(255,255,255,0.04)' }}
          />
          <div
            className="h-3.5 w-20 animate-pulse rounded"
            style={{ background: 'rgba(255,255,255,0.04)' }}
          />
        </div>
      ))}
    </div>
  )
}

/* ─── Error State ───────────────────────────────────────────────────── */

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3">
      <p className="text-[length:var(--fs-md)]" style={{ color: 'rgba(255,255,255,0.5)' }}>
        Failed to load collection data.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-md px-3 py-1.5 text-[length:var(--fs-sm)] transition-colors"
        style={{
          background: 'rgba(113,56,204,0.12)',
          color: 'var(--accent-primary-text)',
          border: '0.5px solid rgba(113,56,204,0.3)',
        }}
      >
        Retry
      </button>
    </div>
  )
}

/* ─── Empty State ───────────────────────────────────────────────────── */

function EmptyState({ hasFilters }: { hasFilters: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <p className="text-[length:var(--fs-md)]" style={{ color: 'rgba(255,255,255,0.35)' }}>
        {hasFilters
          ? 'No cards match your filters.'
          : 'No cards in your collection yet.'}
      </p>
      {!hasFilters && (
        <p className="max-w-sm text-[length:var(--fs-sm)] text-muted-foreground">
          Import a CSV from Archidekt, Moxfield, or ManaBox to get started. Your collection powers the Picklist and allocation system.
        </p>
      )}
      {!hasFilters && <CollectionImportButton withDialog={false} />}
    </div>
  )
}
