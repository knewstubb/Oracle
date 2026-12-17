'use client'

import { infiniteQueryOptions, useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { mergePages, withBackgroundOnly } from '@/lib/infinite-pages'
import { useCallback } from 'react'
import type { StatusFilter } from '@/lib/collection-filters'

// ---------------------------------------------------------------------------
// Types (mirrors API response shape from /api/collection/rollup)
// ---------------------------------------------------------------------------

export interface DeckUsageEntry {
  deckId: number
  deckName: string
  quantity: number
}

export interface PrintingSubgroupRow {
  physicalCopyId: number
  scryfallPrintingId: string
  setCode: string
  setName: string
  isFoil: boolean
  quantity: number
  inUseCount: number
  ownedValuation: number | null
  deckUsage: DeckUsageEntry[]
}

export interface ExpandResult {
  subgroups: PrintingSubgroupRow[]
  proxyPlacementCount: number
}

export interface CollectionRollupRowWithPrice {
  cardDefinitionId: number
  cardName: string
  oracleId: string
  colorIdentity: string[]
  isBasicLand: boolean
  ownedQuantity: number
  inUseCount: number
  priceToAdd: number | null
  printingSubgroups: PrintingSubgroupRow[]
}

export interface CollectionRollupResponse {
  rows: CollectionRollupRowWithPrice[]
  totalCount: number
  page: number
  pageSize: number
  lastPriceRefresh: string | null
  isPriceStale: boolean
}

// ---------------------------------------------------------------------------
// Pagination params
// ---------------------------------------------------------------------------

export interface CollectionRollupParams {
  tab?: 'collection' | 'proxies'
  pageSize?: number
  search?: string
  sort?: string
  sortDir?: 'asc' | 'desc'
  colors?: string[]
  colorMode?: string
  /** Only Basic cards (Basic supertype). */
  basic?: boolean
  /** Tag keys the card must have (stored keys), and whether it needs all of them or any. */
  tags?: string[]
  tagsMatch?: 'all' | 'any'
  /** Card statuses to show (any of); empty = all cards. */
  statuses?: StatusFilter[]
  /** Whether the main rollup query should run. Defaults to `true`, preserving existing callers. */
  enabled?: boolean
}

// ---------------------------------------------------------------------------
// Hook: useCollectionRollup
// ---------------------------------------------------------------------------

/**
 * The list query behind useCollectionRollup, shared with screen prefetching so a prefetch fills the exact
 * cache entry the Collection screen then reads (same key, same freshness rules).
 */
export function collectionRollupQueryOptions(params: Omit<CollectionRollupParams, 'enabled'> = {}) {
  const {
    tab = 'collection',
    pageSize = 50,
    search = '',
    sort = 'cardName',
    sortDir = 'asc',
    colors: colorsParam = [],
    colorMode = 'includes',
    basic = false,
    tags: tagsParam = [],
    tagsMatch = 'all',
    statuses: statusesParam = [],
  } = params

  // Same colours in any click order are the same request (and the same cache entry)
  const colors = [...colorsParam].sort()
  const tags = [...tagsParam].sort()
  const statuses = [...statusesParam].sort()
  // Build query string
  const baseParams = new URLSearchParams({
    tab,
    pageSize: String(pageSize),
    sort,
    sortDir,
    ...(search ? { search } : {}),
    ...(colors.length > 0 ? { colors: colors.join(','), colorMode } : {}),
    ...(basic ? { basic: 'true' } : {}),
    ...(tags.length > 0 ? { tags: tags.join(','), tagsMatch } : {}),
    ...(statuses.length > 0 ? { status: statuses.join(',') } : {}),
  })

  // Loads one batch (server page) at a time, keyed by all filter params
  return infiniteQueryOptions({
    queryKey: ['collection', 'rollup', tab, pageSize, search, sort, sortDir, colors.join(','), colorMode, basic, tags.join(','), tagsMatch, statuses.join(',')],
    initialPageParam: 1,
    queryFn: async ({ signal, pageParam }): Promise<CollectionRollupResponse> => {
      const qs = new URLSearchParams(baseParams)
      qs.set('page', String(pageParam))
      // signal: a request that is no longer wanted (the filter changed again) is cancelled
      const res = await fetch(`/api/collection/rollup?${qs.toString()}`, { signal })
      if (!res.ok) {
        throw new Error('Failed to load collection data')
      }
      return res.json()
    },
    getNextPageParam: (last: CollectionRollupResponse, all: CollectionRollupResponse[]): number | undefined => {
      const loaded = all.reduce((n, p) => n + p.rows.length, 0)
      return last.rows.length > 0 && loaded < last.totalCount ? last.page + 1 : undefined
    },
    staleTime: 5 * 60 * 1000, // 5 min — collection data is relatively stable
    gcTime: 60 * 60 * 1000, // 1 hour — keep in memory for fast navigation
  })
}

/**
 * Fetches card-level rollup data for the collection screen one batch (server page) at a time.
 * Passes search/sort/filter params to the server; `rows` holds every loaded batch, `fetchNextPage` loads the next.
 *
 * Validates: Requirements 1.4, 9.2, 9.3
 */
export function useCollectionRollup(params: CollectionRollupParams = {}) {
  const queryClient = useQueryClient()
  const { enabled = true, pageSize = 50, ...rest } = params

  const rollupQuery = withBackgroundOnly(useInfiniteQuery({
    ...collectionRollupQueryOptions({ ...rest, pageSize }),
    select: (d) => mergePages<CollectionRollupRowWithPrice, CollectionRollupResponse>(d.pages, (r) => String(r.cardDefinitionId)),
    placeholderData: (prev) => prev, // Keep previous data visible while loading next page
    refetchOnWindowFocus: false, // Don't refetch on tab switch
    enabled,
  }))

  /**
   * Lazily fetches printing subgroup details for a single card_definition.
   * Results are cached via TanStack Query so repeated expands don't re-fetch.
   */
  const expand = useCallback(
    async (cardDefinitionId: number): Promise<ExpandResult> => {
      return queryClient.fetchQuery<ExpandResult>({
        queryKey: ['collection', 'rollup', 'expand', cardDefinitionId],
        queryFn: async () => {
          const res = await fetch(`/api/collection/rollup/${cardDefinitionId}`)
          if (!res.ok) {
            throw new Error(`Failed to load printing details for card ${cardDefinitionId}`)
          }
          return res.json()
        },
        staleTime: 5 * 60 * 1000,
      })
    },
    [queryClient]
  )

  return {
    data: rollupQuery.data,
    rows: rollupQuery.data?.rows ?? [],
    totalCount: rollupQuery.data?.totalCount ?? 0,
    pageSize: rollupQuery.data?.pageSize ?? pageSize,
    lastPriceRefresh: rollupQuery.data?.lastPriceRefresh ?? null,
    isPriceStale: rollupQuery.data?.isPriceStale ?? false,
    isLoading: rollupQuery.isLoading,
    isFetching: rollupQuery.isFetching,
    hasNextPage: rollupQuery.hasNextPage,
    isFetchingNextPage: rollupQuery.isFetchingNextPage,
    fetchNextPage: rollupQuery.fetchNextPage,
    error: rollupQuery.error,
    isPlaceholderData: rollupQuery.isPlaceholderData,
    isFetchNextPageError: rollupQuery.isFetchNextPageError,
    refetch: rollupQuery.refetch,
    expand,
  }
}
