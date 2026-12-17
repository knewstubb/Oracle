'use client'

import { Suspense, useState, useCallback, useEffect, useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import { Layers, Loader2 } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { formatPrice, type PrintingRowResponse } from '@/lib/collection-printing-utils'
import { cn } from '@/lib/utils'
import { useCollectionRollup } from '@/hooks/useCollectionRollup'
import { useCollectionPrintings, useCollectionSummary } from '@/hooks/useCollectionPrintings'
import { CollectionImportButton, CollectionImportDialogHost } from '@/components/collection/CollectionImportButton'
import { CollectionExportButton } from '@/components/collection/CollectionExportButton'
import { CollectionAddHost } from '@/components/collection/CollectionAddButton'
import { CollectionColumnsButton } from '@/components/collection/CollectionColumnsButton'
import { MOBILE_COLUMN_KEY, defaultColumnIds, readColumnIds, resolveMobileColumn, saveColumnIds, type ColumnId } from '@/lib/collection-columns'
import {
  CollectionToolbar,
  getPersistedCompactRows,
  getPersistedViewMode,
  ROLLUP_KEY,
  VIEW_MODE_KEY,
  type ViewMode,
} from '@/components/collection/CollectionToolbar'
import { CopyRowActions, allCopyIds } from '@/components/collection/CopyRowActions'
import { PrintingTileGrid } from '@/components/collection/PrintingTileGrid'
import { RailHeader, PageFooter } from '@/components/layout/PageRail'
import { BindersRail, BinderMenuSection, ManageBindersDialog } from '@/components/storage/BindersRail'
import { BinderBulkBar, type BinderKind } from '@/components/storage/BinderBulkBar'
import { buildRailItems, locationParamForKey, type RailItem, type SystemCounts } from '@/components/storage/binder-rail-items'
import { useStorageOverview } from '@/components/storage/useStorageOverview'
import { AddAllBar, AddToPicklistProvider } from '@/components/AddToPicklist'
import { CollectionTagFilter, TagEmptyState, TagSummaryLine } from '@/components/collection/CollectionTagFilter'
import type { TagMatch } from '@/lib/card-tags-read'
import { CollectionGridView } from '@/components/collection/CollectionGridView'
import { LoadMoreSentinel } from '@/components/LoadMoreSentinel'
import { RollupCardRail } from '@/components/collection/RollupCardRail'
import { PrintingListView, printingRowKey } from '@/components/collection/PrintingListView'
import { PriceStaleIndicator } from '@/components/collection/PriceStaleIndicator'
import { DEFAULT_PRINTING_SORT_DIRECTIONS } from '@/lib/collection-filters'
import type {
  SortField,
  PrintingSortField,
  SortDirection,
  StatusFilter,
  ColorIdentityMode,
} from '@/lib/collection-filters'

/* ─── Page Component ────────────────────────────────────────────────── */

/** Which actions a row gets, from where its cards are. Full collection acts like a binder. */
function kindForKey(key: string | null): BinderKind {
  if (key === 'missing') return 'missing'
  if (key === 'in-hand') return 'hand'
  if (key === 'unsorted') return 'none'
  return 'location'
}

/**
 * Collection and Binders on one page: the side rail picks Full collection or one binder (address: ?binder=…),
 * and the same list (filters, search, sort, Roll up, Grid, Compact rows) shows just those cards.
 */
export default function CollectionPage() {
  return (
    <Suspense fallback={null}>
      <CollectionPageInner />
    </Suspense>
  )
}

function CollectionPageInner() {
  // ─── Which binder (null = Full collection) ─────────────────────
  const searchParams = useSearchParams()
  const rawBinder = searchParams?.get('binder') ?? null
  const location = locationParamForKey(rawBinder)
  const binderKey = location ? rawBinder : null
  const inBinder = binderKey !== null
  const kind = kindForKey(binderKey)

  // ─── Side rail data ─────────────────────────────────────────────
  const overview = useStorageOverview()
  const systemCounts = useQuery<SystemCounts>({
    queryKey: ['locations', 'system'],
    queryFn: async () => {
      const res = await fetch('/api/locations/system')
      if (!res.ok) throw new Error('Failed to load system places')
      return res.json()
    },
    staleTime: 30 * 1000,
  })
  const railItems = buildRailItems(overview.data, systemCounts.data)
  const activeRailItem: RailItem | null = binderKey === null
    ? null
    : [...railItems.system, ...railItems.custom].find((i) => i.key === binderKey) ?? null
  const binders = useMemo(() => overview.data?.locations ?? [], [overview.data])

  // Compact rows (remembered)
  const [compact, setCompact] = useState(false)
  const [manageBindersOpen, setManageBindersOpen] = useState(false)
  // Ticked rows (keys); cleared whenever the list itself changes
  const [selectedKeys, setSelectedKeys] = useState<ReadonlySet<string>>(() => new Set())

  // ─── Proxy toggle ──────────────────────────────────────────────
  const [includeProxies, setIncludeProxies] = useState(false)
  // List view Roll up: one row per card instead of one per printing (remembered, read with the view below)
  const [rollup, setRollup] = useState(false)

  // ─── Toolbar state ─────────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState('')
  // Sorting lives on the list's column headers; the Grid keeps a fixed A–Z order.
  const sortField: SortField = 'cardName'
  const sortDirection: SortDirection = 'asc'
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [selectedColors, setSelectedColors] = useState<string[]>([])
  const [colorMode, setColorMode] = useState<ColorIdentityMode>('exact')
  const [activeStatuses, setActiveStatuses] = useState<StatusFilter[]>([])
  const [basicOnly, setBasicOnly] = useState(false)
  // Roll up only (the Card Management filters)
  const [hideBasic, setHideBasic] = useState(false)
  const [inDeck, setInDeck] = useState(false)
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

    // The old Card Management address lands here with ?rollup=1: one row per card, in list view.
    if (new URLSearchParams(window.location.search).get('rollup') === '1') {
      resolvedRollup = true
      resolvedView = 'list'
    }

    const resolvedCompact = getPersistedCompactRows()
    queueMicrotask(() => {
      setViewMode(resolvedView)
      setRollup(resolvedRollup)
      setCompact(resolvedCompact)
      setViewResolved(true)
    })
  }, [])

  // Inside a binder both List and Grid use the binder's rows (the Full collection grid has no binder filter).
  const isPrintingView = inBinder || viewMode === 'list'
  const showTileGrid = inBinder && viewMode === 'grid'
  // Proxies always show inside a binder, so the list matches the binder's count in the rail.
  // Roll up always counts proxies, so the Proxy column and the Short rule are complete.
  const rolledUp = rollup && isPrintingView && !showTileGrid
  const effectiveIncludeProxies = inBinder || includeProxies || rolledUp

  // ─── F2: committed search + parameter changes ──
  // `onSearchChange` already fires only after the toolbar's own single
  // 300ms pause, so `searchQuery` here is the committed value — no
  // second page-level debounce is applied. Changing any parameter changes the
  // list's query key, so loading restarts from the first batch (the top).
  const handleSearchChange = useCallback(
    (value: string) => {
      if (value === searchQuery) return
      setSearchQuery(value)
    },
    [searchQuery]
  )

  const handleColorsChange = useCallback((colors: string[]) => {
    setSelectedColors(colors)
  }, [])

  const handleColorModeChange = useCallback((mode: ColorIdentityMode) => {
    setColorMode(mode)
  }, [])

  const handleBasicOnlyChange = useCallback((value: boolean) => {
    setBasicOnly(value)
  }, [])
  const handleStatusChange = useCallback((statuses: StatusFilter[]) => {
    setActiveStatuses(statuses)
  }, [])
  const handleTagsChange = useCallback((keys: string[]) => {
    setSelectedTags(keys)
  }, [])
  const handleTagsMatchChange = useCallback((match: TagMatch) => {
    setTagsMatch(match)
  }, [])
  const handleClearAllFilters = () => {
    setSearchQuery('')
    setSelectedColors([])
    setActiveStatuses([])
    setBasicOnly(false)
    setHideBasic(false)
    setInDeck(false)
    setSelectedTags([])
  }
  const handleIncludeProxiesChange = useCallback((value: boolean) => {
    setIncludeProxies(value)
  }, [])

  // ─── Column choice (remembered in this browser; read after mount so the server and browser agree) ──
  const [printingColumnIds, setPrintingColumnIds] = useState<ColumnId[]>(() => defaultColumnIds())
  const [rollupColumnIds, setRollupColumnIds] = useState<ColumnId[]>(() => defaultColumnIds(true))
  const columnIds = rolledUp ? rollupColumnIds : printingColumnIds
  const [mobileColumnRaw, setMobileColumnRaw] = useState<string | null>(null)
  useEffect(() => {
    queueMicrotask(() => {
      setPrintingColumnIds(readColumnIds())
      setRollupColumnIds(readColumnIds(true))
      try { setMobileColumnRaw(localStorage.getItem(MOBILE_COLUMN_KEY)) } catch { /* storage unavailable */ }
    })
  }, [])
  const handleColumnsChange = (ids: ColumnId[]) => {
    if (rolledUp) setRollupColumnIds(ids)
    else setPrintingColumnIds(ids)
    saveColumnIds(ids, rolledUp)
  }
  const handleMobileColumnChange = useCallback((id: ColumnId) => {
    setMobileColumnRaw(id)
    try { localStorage.setItem(MOBILE_COLUMN_KEY, id) } catch { /* storage unavailable */ }
  }, [])

  const handleCompactChange = useCallback((value: boolean) => {
    setCompact(value)
  }, [])

  const [railRow, setRailRow] = useState<PrintingRowResponse | null>(null)
  const handleRollupChange = (value: boolean) => {
    setRollup(value)
    setRailRow(null)
  }

  // ─── Fetch rollup data via hook (server-side paginated) ────────
  const { data: rollupData, rows, totalCount, lastPriceRefresh, isPriceStale, isLoading, isFetching, error, isPlaceholderData, isFetchNextPageError, refetch, expand, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useCollectionRollup({
      tab: 'collection',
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
    hasNextPage: printingHasNextPage,
    isFetchingNextPage: printingIsFetchingNextPage,
    fetchNextPage: fetchNextPrintingPage,
    isPlaceholderData: printingIsPlaceholderData,
    isFetchNextPageError: printingIsFetchNextPageError,
    refetch: refetchPrintings,
  } = useCollectionPrintings({
    pageSize: 100,
    search: searchQuery,
    sort: printingSortField,
    sortDir: printingSortDirection,
    colors: selectedColors,
    colorMode,
    includeProxies: effectiveIncludeProxies,
    rollup,
    basic: basicOnly,
    hideBasic: rolledUp && hideBasic,
    inDeck: rolledUp && inDeck,
    tags: selectedTags,
    tagsMatch,
    statuses: activeStatuses,
    location,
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
  const handlePrintingSort = (field: PrintingSortField) => {
    if (field === printingSortField) {
      setPrintingSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setPrintingSortField(field)
      setPrintingSortDirection(DEFAULT_PRINTING_SORT_DIRECTIONS[field])
    }
  }

  // ─── Derived state ─────────────────────────────────────────────
  const activeIsLoading = isPrintingView ? printingLoading : isLoading
  const activeError = isPrintingView ? printingError : error
  // A failed refresh or next batch keeps the rows already shown (with a notice); only a failure with nothing
  // valid to show (first load, or a new filter whose first batch failed) replaces the list with the error.
  const activeIsPlaceholder = isPrintingView ? printingIsPlaceholderData : isPlaceholderData
  // Loading the next batch must not cancel a refresh that is still running (the refresh is then started again
  // from batch 1, and the server keeps working on the cancelled one), so it waits for it to finish.
  const loadMorePrintings = useCallback(() => fetchNextPrintingPage({ cancelRefetch: false }), [fetchNextPrintingPage])
  const loadMoreGrid = useCallback(() => fetchNextPage({ cancelRefetch: false }), [fetchNextPage])
  const retryActive = useCallback(() => {
    if (isPrintingView) void (printingIsFetchNextPageError ? loadMorePrintings() : refetchPrintings())
    else void (isFetchNextPageError ? loadMoreGrid() : refetch())
  }, [isPrintingView, printingIsFetchNextPageError, loadMorePrintings, refetchPrintings, isFetchNextPageError, loadMoreGrid, refetch])
  const activeIsPriceStale = isPrintingView
    ? (printingData?.isPriceStale ?? false)
    : isPriceStale
  const activeLastPriceRefresh = isPrintingView
    ? (printingData?.lastPriceRefresh ?? null)
    : lastPriceRefresh

  // Server-paginated rows (no client-side filtering needed)
  const printingRows = useMemo(() => printingData?.rows ?? [], [printingData])
  const printingTotalCount = printingData?.totalCount ?? 0

  // Whether the *active* view has ever produced a real response. `data` stays
  // `undefined` until the query's first success (`placeholderData` then keeps
  // the previous page's data visible across subsequent refetches/errors), so
  // this is `false` only during preference resolution, the very first active
  // fetch, and a first-fetch failure — never a confirmed empty result.
  const hasActiveData = viewResolved && (isPrintingView ? printingData !== undefined : rollupData !== undefined)
  const keepRowsOnError = !!activeError && hasActiveData && !activeIsPlaceholder

  // Card count for the Tag filter: null while the answer for the current Tags is still being worked out.
  const tagResultCount = !hasActiveData || (isPrintingView ? printingIsFetching : isFetching)
    ? null
    : isPrintingView
      ? printingTotalCount
      : totalCount
  // A new sort/filter/search/roll-up starts the list again from the top (scroll included);
  // the same list after an action (move, pull, lost) keeps its scroll position.
  const listKey = JSON.stringify([
    searchQuery, selectedColors, colorMode, basicOnly, hideBasic, inDeck, selectedTags, tagsMatch, activeStatuses,
    printingSortField, printingSortDirection, effectiveIncludeProxies, rollup, sortField, sortDirection, binderKey, viewMode,
  ])

  // A different list (binder, filter, sort, view) starts with nothing ticked.
  useEffect(() => {
    queueMicrotask(() => setSelectedKeys((prev) => (prev.size === 0 ? prev : new Set())))
  }, [listKey])
  const toggleRow = (row: PrintingRowResponse) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      const key = printingRowKey(row)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }
  const toggleAll = () => {
    setSelectedKeys((prev) => (printingRows.length > 0 && printingRows.every((r) => prev.has(printingRowKey(r)))
      ? new Set()
      : new Set(printingRows.map(printingRowKey))))
  }
  const clearSelection = () => setSelectedKeys(new Set())
  // Bulk actions act on every copy behind each ticked row.
  const selectedCopies = printingRows
    .filter((r) => selectedKeys.has(printingRowKey(r)))
    .flatMap((r) => allCopyIds(r).map((id) => ({ physicalCopyId: id, cardName: r.cardName })))
  // The open rail follows the latest rows, so its counts update after a copy moves.
  const openRailRow = railRow && railRow.oracleId
    ? printingRows.find((r) => r.oracleId === railRow.oracleId) ?? railRow
    : null
  const renderRowActions = (row: PrintingRowResponse) => <CopyRowActions row={row} kind={kind} binders={binders} />

  // Collection value shown in the page subtitle (replaces the old value banner)
  const { data: valueData } = useQuery<{ totalMarketValue?: number; cardCount?: number }>({
    queryKey: ['collection-value'],
    queryFn: () => fetch('/api/collection/value').then((r) => r.json()),
    staleTime: 5 * 60 * 1000,
  })
  const collectionValue =
    typeof valueData?.totalMarketValue === 'number' ? valueData.totalMarketValue : null
  const fullCount = typeof valueData?.cardCount === 'number' ? valueData.cardCount : null
  const shownTotal = isPrintingView ? printingTotalCount : (totalCount ?? 0)
  const shownCount = isPrintingView ? printingRows.length : rows.length
  const exportLocation = locationParamForKey(binderKey)
  const selectedCustom = activeRailItem?.kind === 'custom' || activeRailItem?.kind === 'default'
  const addBinderId = selectedCustom && binderKey && /^\d+$/.test(binderKey) ? Number(binderKey) : null
  const summary = useCollectionSummary({
    search: searchQuery,
    colors: selectedColors,
    colorMode,
    includeProxies: effectiveIncludeProxies,
    basic: basicOnly,
    hideBasic: rolledUp && hideBasic,
    inDeck: rolledUp && inDeck,
    tags: selectedTags,
    tagsMatch,
    statuses: activeStatuses,
    location,
    enabled: viewResolved,
  })
  const contextLabel = activeRailItem?.label ?? (inBinder ? 'Binder' : 'Full collection')
  const contextColor = activeRailItem?.color ?? null

  const railHeader = (
    <RailHeader
      title="Collection"
      subtitleTestId="collection-totals"
      subtitle={
        fullCount === null ? 'Loading…' : `${fullCount.toLocaleString()} owned${collectionValue !== null ? ` · ${formatPrice(collectionValue)} value` : ''}`
      }
    />
  )

  const summaryFooter = hasActiveData ? (
    <PageFooter data-testid="collection-footer">
      <span data-testid="showing-count">
        Showing {shownCount.toLocaleString()} of {shownTotal.toLocaleString()} cards
      </span>
      <span aria-hidden="true">·</span>
      <span data-testid="footer-total">
        {typeof summary.data?.cardCount === 'number' && typeof summary.data.totalValue === 'number'
          ? `${summary.data.cardCount.toLocaleString()} copies · Value ${formatPrice(summary.data.totalValue)}`
          : 'Totals loading…'}
      </span>
    </PageFooter>
  ) : null

  const listArea = (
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
      {keepRowsOnError && <RefreshFailedNotice onRetry={retryActive} />}
      {activeError && !keepRowsOnError ? (
        <ErrorState onRetry={() => window.location.reload()} />
      ) : !viewResolved || (isPrintingView ? (printingLoading && printingRows.length === 0) : (isLoading && rows.length === 0)) ? (
        <LoadingSkeleton viewMode={showTileGrid ? 'grid' : isPrintingView ? 'list' : viewMode} />
      ) : isPrintingView ? (
        printingRows.length === 0 ? (
          selectedTags.length > 0 ? (
            <TagEmptyState selectedTags={selectedTags} tagsMatch={tagsMatch} onClearTags={() => handleTagsChange([])} onClearAll={handleClearAllFilters} />
          ) : inBinder && !(searchQuery !== '' || selectedColors.length > 0 || activeStatuses.length > 0 || basicOnly || (rolledUp && (hideBasic || inDeck))) ? (
            <div className="flex flex-1 items-center justify-center p-8 text-[length:var(--fs-sm)] text-muted-foreground">
              No cards here.
            </div>
          ) : (
            <EmptyState hasFilters={searchQuery !== '' || selectedColors.length > 0 || activeStatuses.length > 0 || basicOnly} />
          )
        ) : (
          <div key={listKey} className={cn('flex min-h-0 flex-1 flex-col overflow-hidden', printingIsFetching && 'opacity-70 transition-opacity')}>
            {kind === 'none' && inBinder && (
              <AddAllBar cards={printingRows.flatMap((r) => allCopyIds(r).map((id) => ({ copyId: id, cardName: r.cardName })))} />
            )}
            {showTileGrid ? (
              <PrintingTileGrid
                rows={printingRows}
                hasMore={!!printingHasNextPage && !printingError}
                loadingMore={printingIsFetchingNextPage || printingIsFetching}
                onLoadMore={loadMorePrintings}
                renderRowActions={renderRowActions}
              />
            ) : (
              <PrintingListView
                rows={printingRows}
                sortField={printingSortField}
                sortDirection={printingSortDirection}
                onSort={handlePrintingSort}
                columns={columnIds}
                mobileColumn={resolveMobileColumn(mobileColumnRaw, columnIds, rolledUp)}
                onMobileColumnChange={handleMobileColumnChange}
                rolledUp={rolledUp}
                onOpenRow={rolledUp ? (row) => setRailRow(row) : undefined}
                activeKey={railRow ? printingRowKey(railRow) : null}
                hasMore={!!printingHasNextPage && !printingError}
                loadingMore={printingIsFetchingNextPage || printingIsFetching}
                onLoadMore={loadMorePrintings}
                compact={compact}
                selectedKeys={selectedKeys}
                onToggleRow={toggleRow}
                onToggleAll={toggleAll}
                renderRowActions={renderRowActions}
              />
            )}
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
          <div key={listKey} className={cn('flex-1 overflow-y-auto p-4', isFetching && 'opacity-70 transition-opacity')}>
            <CollectionGridView rows={rows} onExpand={expandSubgroups} />
            <LoadMoreSentinel hasMore={!!hasNextPage && !error} loading={isFetchingNextPage || isFetching} onLoadMore={() => void loadMoreGrid()} />
          </div>
        )
      )}
      {summaryFooter}
      {/* Bulk actions appear only while rows are ticked */}
      {selectedCopies.length > 0 && (
        <div className="absolute inset-x-3 bottom-3 z-20">
          <BinderBulkBar kind={kind} selectedCopies={selectedCopies} binders={binders} onClear={clearSelection} />
        </div>
      )}
    </div>
  )

  return (
    <div className="flex h-full flex-col bg-[var(--bg-canvas)]">
      <CollectionImportDialogHost />
      <ManageBindersDialog open={manageBindersOpen} onOpenChange={setManageBindersOpen} />
      <CollectionAddHost binderId={addBinderId} binderName={addBinderId === null ? null : contextLabel} />
      <div className="mx-auto flex h-full min-h-0 w-full max-w-[var(--content-max-width)] flex-col md:flex-row">
        <BindersRail
          system={railItems.system}
          custom={railItems.custom}
          isLoading={overview.isLoading}
          activeKey={binderKey}
          fullCount={fullCount}
          header={railHeader}
          hidePhoneHeader
        />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {activeIsPriceStale && !isPrintingView && (
            <div className="px-5 pt-2">
              <PriceStaleIndicator isPriceStale={activeIsPriceStale} lastPriceRefresh={activeLastPriceRefresh} />
            </div>
          )}
          <CollectionToolbar
            phoneTitle="Collection"
            phoneSubtitle={fullCount !== null ? `${fullCount.toLocaleString()} cards` : undefined}
            phoneMenuLabel={contextLabel}
            phoneMenuSection={(close) => (
              <BinderMenuSection
                system={railItems.system}
                custom={railItems.custom}
                activeKey={binderKey}
                fullCount={fullCount}
                onNavigate={close}
                onManage={() => setManageBindersOpen(true)}
              />
            )}
            context={
              <div className="flex min-w-0 items-center gap-2" data-testid="collection-context">
                {inBinder ? (
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: contextColor ?? 'var(--border-strong, rgba(255,255,255,0.3))' }}
                    aria-hidden="true"
                  />
                ) : (
                  <Layers className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
                <span className="truncate text-[length:var(--fs-sm)] font-medium">{contextLabel}</span>
                <CollectionExportButton location={exportLocation} label={inBinder ? contextLabel : null} />
              </div>
            }
            searchPlaceholder={inBinder ? `Search ${contextLabel}…` : 'Search cards…'}
            searchQuery={searchQuery}
            onSearchChange={handleSearchChange}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            selectedColors={selectedColors}
            onColorsChange={handleColorsChange}
            colorMode={colorMode}
            onColorModeChange={handleColorModeChange}
            activeStatuses={activeStatuses}
            onStatusChange={handleStatusChange}
            basicOnly={basicOnly}
            onBasicOnlyChange={handleBasicOnlyChange}
            hideBasic={hideBasic}
            onHideBasicChange={rolledUp ? setHideBasic : undefined}
            inDeck={inDeck}
            onInDeckChange={rolledUp ? setInDeck : undefined}
            rollup={rollup}
            onRollupChange={isPrintingView ? handleRollupChange : undefined}
            includeProxies={includeProxies}
            onIncludeProxiesChange={inBinder || rolledUp || !isPrintingView ? undefined : handleIncludeProxiesChange}
            compact={compact}
            onCompactChange={showTileGrid || !isPrintingView ? undefined : handleCompactChange}
            columnsControl={showTileGrid || !isPrintingView ? undefined : <CollectionColumnsButton selected={columnIds} onChange={handleColumnsChange} rollup={rolledUp} />}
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
          <TagSummaryLine
            selectedTags={selectedTags}
            tagsMatch={tagsMatch}
            resultCount={tagResultCount}
            onClear={() => handleTagsChange([])}
          />
          {kind === 'none' && inBinder ? <AddToPicklistProvider>{listArea}</AddToPicklistProvider> : listArea}
        </div>
        {rolledUp && openRailRow && <RollupCardRail key={openRailRow.oracleId} row={openRailRow} onClose={() => setRailRow(null)} />}
      </div>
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

/* ─── Refresh failed (rows kept) ─────────────────────────────────────── */

function RefreshFailedNotice({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[rgba(204,56,56,0.12)] px-4 py-2 text-[length:var(--fs-sm)]">
      <span>Couldn&apos;t load the latest collection data. The list below may be out of date or incomplete.</span>
      <button
        type="button"
        onClick={onRetry}
        className="shrink-0 rounded-md px-3 py-1 transition-colors"
        style={{
          background: 'rgba(113,56,204,0.12)',
          color: 'var(--accent-primary-text)',
          border: '0.5px solid rgba(113,56,204,0.3)',
        }}
      >
        Try again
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
