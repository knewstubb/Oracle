'use client'

import { infiniteQueryOptions, queryOptions, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { mergePages, withBackgroundOnly } from '@/lib/infinite-pages'
import type { PrintingRowResponse } from '@/lib/collection-printing-utils'
import type { PrintingSortField, SortDirection, ColorIdentityMode, StatusFilter } from '@/lib/collection-filters'

// ---------------------------------------------------------------------------
// Types (mirrors API response shape from /api/collection/printings)
// ---------------------------------------------------------------------------

export interface CollectionPrintingsResponse {
  rows: PrintingRowResponse[]
  totalCount: number
  page: number
  pageSize: number
  lastPriceRefresh: string | null
  isPriceStale: boolean
  /** Sent back with the next batch so the server cuts it from the same listing as batch 1. */
  snapshot?: string
}

type PageParam = { page: number; snapshot?: string }

// ---------------------------------------------------------------------------
// Batch params (the server still pages; the hook loads the next page on demand)
// ---------------------------------------------------------------------------

export interface CollectionPrintingsParams {
  pageSize?: number
  search?: string
  sort?: PrintingSortField
  sortDir?: SortDirection
  colors?: string[]
  colorMode?: ColorIdentityMode
  includeProxies?: boolean
  /** One row per card (all printings, finishes and proxies combined) instead of one row per printing. */
  rollup?: boolean
  /** Only Basic cards (Basic supertype). */
  basic?: boolean
  /** Roll up only: leave out Basic cards. */
  hideBasic?: boolean
  /** Roll up only: only cards with a copy placed in a deck. */
  inDeck?: boolean
  /** Tag keys the card must have (stored keys), and whether it needs all of them or any. */
  tags?: string[]
  tagsMatch?: 'all' | 'any'
  /** Card statuses to show (any of); empty = all cards. */
  statuses?: StatusFilter[]
  /** Only copies in one place: a binder id, 'none' (no location), 'in_hand' or 'missing'. */
  location?: string | null
  enabled?: boolean
}

// ---------------------------------------------------------------------------
// Hook: useCollectionPrintings
// ---------------------------------------------------------------------------

/**
 * The list query behind useCollectionPrintings, shared with screen prefetching so a prefetch fills the exact
 * cache entry the Collection screen then reads (same key, same freshness rules).
 */
export function collectionPrintingsQueryOptions(params: Omit<CollectionPrintingsParams, 'enabled'> = {}) {
  const {
    pageSize = 100,
    search = '',
    sort = 'cardName',
    sortDir = 'asc',
    colors: colorsParam = [],
    colorMode = 'includes',
    includeProxies = false,
    rollup = false,
    basic = false,
    hideBasic = false,
    inDeck = false,
    tags: tagsParam = [],
    tagsMatch = 'all',
    statuses: statusesParam = [],
    location = null,
  } = params

  // Same colours in any click order are the same request (and the same cache entry)
  const colors = [...colorsParam].sort()
  const tags = [...tagsParam].sort()
  const statuses = [...statusesParam].sort()
  // Build query string
  const baseParams = new URLSearchParams({
    pageSize: String(pageSize),
    sort,
    sortDir,
    includeProxies: String(includeProxies),
    ...(rollup ? { rollup: 'true' } : {}),
    ...(search ? { search } : {}),
    ...(basic ? { basic: 'true' } : {}),
    ...(hideBasic ? { hideBasic: 'true' } : {}),
    ...(inDeck ? { inDeck: 'true' } : {}),
    ...(colors.length > 0 ? { colors: colors.join(','), colorMode } : {}),
    ...(tags.length > 0 ? { tags: tags.join(','), tagsMatch } : {}),
    ...(statuses.length > 0 ? { status: statuses.join(',') } : {}),
    ...(location ? { location } : {}),
  })

  return infiniteQueryOptions({
    queryKey: ['collection', 'printings', pageSize, search, sort, sortDir, colors.join(','), colorMode, includeProxies, rollup, basic, hideBasic, inDeck, tags.join(','), tagsMatch, statuses.join(','), location ?? ''],
    initialPageParam: { page: 1 } as PageParam,
    queryFn: async ({ signal, pageParam }): Promise<CollectionPrintingsResponse> => {
      const qs = new URLSearchParams(baseParams)
      qs.set('page', String(pageParam.page))
      if (pageParam.snapshot) qs.set('snapshot', pageParam.snapshot)
      // signal: a request that is no longer wanted (the filter changed again) is cancelled
      const res = await fetch(`/api/collection/printings?${qs.toString()}`, { signal })
      if (!res.ok) {
        throw new Error('Failed to load collection data')
      }
      return res.json()
    },
    getNextPageParam: (last: CollectionPrintingsResponse, all: CollectionPrintingsResponse[]): PageParam | undefined => {
      const loaded = all.reduce((n, p) => n + p.rows.length, 0)
      return last.rows.length > 0 && loaded < last.totalCount ? { page: last.page + 1, snapshot: last.snapshot } : undefined
    },
    staleTime: 5 * 60 * 1000, // 5 min — collection data is relatively stable
    gcTime: 60 * 60 * 1000, // 1 hour — keep in memory for fast navigation
    // A failed answer shows the error at once. With the default 3 retries a slow sort (Qty takes
    // about 13 s) kept the "Updating results" spinner up for about a minute before the error came (D-030).
    retry: false,
  })
}

/**
 * Fetches printing-level data for the collection screen one batch (server page) at a time.
 * Passes search/sort/filter params to the server. `data` holds every loaded batch joined into one list
 * (no duplicate rows); `fetchNextPage` loads the next batch. Any param change starts again from batch 1.
 *
 * Validates: Requirements 1.3, 4.3
 */
export function useCollectionPrintings(params: CollectionPrintingsParams = {}) {
  const { enabled = true, ...rest } = params
  const query = useInfiniteQuery({
    ...collectionPrintingsQueryOptions(rest),
    select: (d) => mergePages<PrintingRowResponse, CollectionPrintingsResponse>(d.pages, (r) => `${r.id}-${r.isFoil}-${r.isProxy}`),
    placeholderData: (prev) => prev, // Keep previous data visible while a new sort/filter loads
    refetchOnWindowFocus: false, // Don't refetch on tab switch
    enabled,
  })

  return withBackgroundOnly(query)
}

// ---------------------------------------------------------------------------
// Hook: useCollectionSummary (footer totals for the whole filtered set)
// ---------------------------------------------------------------------------

export interface CollectionSummary {
  /** Physical cards matching the filters (a row can hold several). */
  cardCount: number
  /** Market value of those cards, USD. */
  totalValue: number
}

/** The totals query behind useCollectionSummary, shared with screen prefetching. */
export function collectionSummaryQueryOptions(params: Omit<CollectionPrintingsParams, 'pageSize' | 'sort' | 'sortDir' | 'rollup' | 'enabled'> = {}) {
  const {
    search = '',
    colors: colorsParam = [],
    colorMode = 'includes',
    includeProxies = false,
    basic = false,
    hideBasic = false,
    inDeck = false,
    tags: tagsParam = [],
    tagsMatch = 'all',
    statuses: statusesParam = [],
    location = null,
  } = params
  const colors = [...colorsParam].sort()
  const tags = [...tagsParam].sort()
  const statuses = [...statusesParam].sort()
  const qs = new URLSearchParams({
    summaryOnly: 'true',
    includeProxies: String(includeProxies),
    ...(search ? { search } : {}),
    ...(basic ? { basic: 'true' } : {}),
    ...(hideBasic ? { hideBasic: 'true' } : {}),
    ...(inDeck ? { inDeck: 'true' } : {}),
    ...(colors.length > 0 ? { colors: colors.join(','), colorMode } : {}),
    ...(tags.length > 0 ? { tags: tags.join(','), tagsMatch } : {}),
    ...(statuses.length > 0 ? { status: statuses.join(',') } : {}),
    ...(location ? { location } : {}),
  })
  return queryOptions<CollectionSummary>({
    queryKey: ['collection', 'summary', qs.toString()],
    queryFn: async ({ signal }) => {
      const res = await fetch(`/api/collection/printings?${qs.toString()}`, { signal })
      if (!res.ok) throw new Error('Failed to load collection totals')
      return res.json()
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    retry: false,
  })
}

/** Count and value of every card matching the same filters as the list (not just the loaded rows). */
export function useCollectionSummary(params: Omit<CollectionPrintingsParams, 'pageSize' | 'sort' | 'sortDir' | 'rollup'>) {
  const { enabled = true, ...rest } = params
  return useQuery<CollectionSummary>({
    ...collectionSummaryQueryOptions(rest),
    placeholderData: (prev) => prev,
    refetchOnWindowFocus: false,
    enabled,
  })
}
