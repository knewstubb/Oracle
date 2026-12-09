import { deckKeys } from '@/hooks/useDeckQueryKeys'

/** Same cache entry and freshness window the deck page uses, so a prefetch from a tile is picked up on open. */
export function deckDetailQueryOptions<T = unknown>(deckId: string | number) {
  return {
    queryKey: deckKeys.detail(deckId),
    queryFn: (): Promise<T> =>
      fetch(`/api/decks/${deckId}`).then((r) => {
        if (!r.ok) throw new Error('Failed to load deck')
        return r.json() as Promise<T>
      }),
    staleTime: 5 * 60 * 1000,
  }
}
