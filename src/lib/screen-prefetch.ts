import type { QueryClient } from '@tanstack/react-query'
import { collectionPrintingsQueryOptions, collectionSummaryQueryOptions } from '@/hooks/useCollectionPrintings'
import { collectionRollupQueryOptions } from '@/hooks/useCollectionRollup'
import { wishlistQueryOptions } from '@/hooks/useWishlist'
import { COLLECTION_LANDING_FILTERS, collectionListQuery, readCollectionViewPreference } from '@/lib/collection-list-query'
import {
  collectionValueQueryOptions,
  deckDetailsQueryOptions,
  decksQueryOptions,
  storageOverviewQueryOptions,
  systemLocationsQueryOptions,
  wishlistShortQueryOptions,
  wishlistStoresQueryOptions,
} from '@/lib/screen-queries'

/** Main screens whose first data can be loaded ahead of a visit. */
export const PREFETCHABLE_SCREENS = ['/', '/collection', '/wishlist'] as const

/**
 * Loads the data a main screen asks for when it first opens, into the same cache entries the
 * screen reads. Data that is still fresh is not fetched again, and nothing here changes how
 * long data stays fresh or what edits refresh, so the screen behaves exactly as if visited.
 */
export async function prefetchScreen(qc: QueryClient, href: string): Promise<void> {
  if (href === '/') {
    await qc.prefetchQuery(decksQueryOptions())
    // The Decks screen asks for the slower details only once the deck list is in.
    if (qc.getQueryData(decksQueryOptions().queryKey) !== undefined) await qc.prefetchQuery(deckDetailsQueryOptions())
    return
  }
  if (href === '/collection') {
    const list = collectionListQuery({ ...COLLECTION_LANDING_FILTERS, ...readCollectionViewPreference(''), binderKey: null })
    await Promise.all([
      list.isPrintingView
        ? qc.prefetchInfiniteQuery(collectionPrintingsQueryOptions(list.printing))
        : qc.prefetchInfiniteQuery(collectionRollupQueryOptions(list.rollupList)),
      qc.prefetchQuery(collectionSummaryQueryOptions(list.summary)),
      qc.prefetchQuery(storageOverviewQueryOptions()),
      qc.prefetchQuery(systemLocationsQueryOptions()),
      qc.prefetchQuery(collectionValueQueryOptions()),
    ])
    return
  }
  if (href === '/wishlist') {
    await Promise.all([
      qc.prefetchQuery(wishlistQueryOptions()),
      qc.prefetchQuery(wishlistShortQueryOptions()),
      qc.prefetchQuery(wishlistStoresQueryOptions()),
    ])
  }
}

/** The screen a path belongs to, for deciding which other screens to warm. */
export function screenForPath(pathname: string): string | null {
  if (pathname === '/' || pathname.startsWith('/decks/')) return '/'
  if (pathname === '/collection' || pathname.startsWith('/collection/') || pathname.startsWith('/storage')) return '/collection'
  if (pathname === '/wishlist' || pathname.startsWith('/wishlist/')) return '/wishlist'
  return null
}

type ConnectionInfo = { saveData?: boolean; effectiveType?: string }

/** Whether warming other screens in the background is appropriate right now. */
export function shouldWarmScreens(pathname: string, nav: { connection?: ConnectionInfo } | undefined, hidden: boolean): boolean {
  if (hidden) return false
  if (pathname === '/login' || pathname.startsWith('/auth/') || pathname.startsWith('/oauth/')) return false
  const c = nav?.connection
  if (c?.saveData) return false
  if (c?.effectiveType === 'slow-2g' || c?.effectiveType === '2g') return false
  return true
}

/**
 * Once the current screen has finished loading, quietly load the other main screens one at a
 * time (Collection first, as it is slowest), so the first tap on another tab shows data at once.
 */
export async function warmOtherScreens(qc: QueryClient, pathname: string): Promise<void> {
  const current = screenForPath(pathname)
  for (const href of ['/collection', '/', '/wishlist']) {
    if (href === current) continue
    await prefetchScreen(qc, href)
  }
}
