import { queryOptions } from '@tanstack/react-query'
import type { StorageOverview, SystemCounts } from '@/components/storage/binder-rail-items'
import type { ShortInDecksResponse } from '@/app/api/wishlist/short/route'

/**
 * The first data each main screen loads. Screens and the prefetcher both use these, so a
 * prefetch fills exactly the cache entry the screen reads. Freshness times are unchanged.
 */

export interface DeckListDeck {
  id: number
  name: string
  commander_name: string
  commander_scryfall_id: string
  colour_identity: string
  card_count: number
  deck_type: string | null
  status: 'brewing' | 'assembling' | 'playable' // Automatic, from the sleeved cards
  conflictCount?: number
  sleevedCount?: number
  format?: string | null
  pipDistribution?: Record<string, number> | null
  hasBrew?: boolean // Has an active brew session
  folder_id?: number | null
}

export interface DeckFolder {
  id: number
  name: string
  color: string | null
}

export interface DecksResponse {
  decks: DeckListDeck[]
  folders: DeckFolder[]
  hasCollection: boolean
}

export interface DeckDetailsResponse {
  pips: Record<string, Record<string, number>>
  sleeved?: Record<string, number>
  unresolved: Record<string, { availableCount: number; claimedCount: number; unownedCount: number; failed: boolean }>
}

const getJson = (url: string, error: string) => () =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error(error)
    return r.json()
  })

export const decksQueryOptions = () =>
  queryOptions<DecksResponse>({
    queryKey: ['decks'],
    queryFn: getJson('/api/decks', 'Failed to load decks'),
    staleTime: 5 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
  })

export const deckDetailsQueryOptions = () =>
  queryOptions<DeckDetailsResponse>({
    queryKey: ['decks', 'details'],
    queryFn: getJson('/api/decks/details', 'Failed to load deck details'),
    staleTime: 5 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
  })

export const wishlistShortQueryOptions = () =>
  queryOptions<ShortInDecksResponse>({ queryKey: ['wishlist-short'], queryFn: getJson('/api/wishlist/short', 'failed') })

export interface WishlistStore { id: number; name: string; isAuckland: boolean; isNew: boolean }

export const wishlistStoresQueryOptions = () =>
  queryOptions<{ stores: WishlistStore[] }>({
    queryKey: ['wishlist-stores'],
    queryFn: () => fetch('/api/wishlist/stores').then((r) => r.json()),
  })

export const storageOverviewQueryOptions = () =>
  queryOptions<StorageOverview>({
    queryKey: ['storage', 'overview'],
    queryFn: getJson('/api/storage/overview', 'Failed to load binders'),
    staleTime: 60 * 1000,
  })

export const systemLocationsQueryOptions = () =>
  queryOptions<SystemCounts>({
    queryKey: ['locations', 'system'],
    queryFn: getJson('/api/locations/system', 'Failed to load system places'),
    staleTime: 30 * 1000,
  })

export const collectionValueQueryOptions = () =>
  queryOptions<{ totalMarketValue?: number; cardCount?: number }>({
    queryKey: ['collection-value'],
    queryFn: () => fetch('/api/collection/value').then((r) => r.json()),
    staleTime: 5 * 60 * 1000,
  })
