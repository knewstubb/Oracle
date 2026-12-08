'use client'

import { useCallback } from 'react'
import { toast } from 'sonner'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

export interface WishItem { id: number; card_name: string; deck_id?: number | null; deck_name?: string | null }

export const wishlistQueryOptions = () => ({
  queryKey: ['wishlist'] as const,
  queryFn: (): Promise<{ items: WishItem[] }> => fetch('/api/wishlist').then((r) => r.json()),
  staleTime: 60_000,
})

/** Which cards are on the wishlist (by name), with add / remove. Shares the wishlist page's cache. */
export function useWishlist() {
  const qc = useQueryClient()
  const { data } = useQuery<{ items: WishItem[] }>(wishlistQueryOptions())
  const byName = new Map<string, number[]>()
  for (const i of data?.items ?? []) {
    const k = i.card_name.toLowerCase()
    byName.set(k, [...(byName.get(k) ?? []), i.id])
  }
  const done = () => qc.invalidateQueries({ queryKey: ['wishlist'] })
  const add = useMutation({
    mutationFn: ({ cardName, deckId, quantity }: { cardName: string; deckId: number | null; quantity?: number }) =>
      fetch('/api/wishlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: [{ card_name: cardName, deck_id: deckId, ...(quantity ? { quantity } : {}) }] }) }),
    onSuccess: done,
  })
  const remove = useMutation({
    mutationFn: (ids: number[]) => Promise.all(ids.map((id) => fetch(`/api/wishlist?id=${id}`, { method: 'DELETE' }))),
    onSuccess: done,
  })
  const has = useCallback((name: string) => byName.has(name.toLowerCase()), [byName])
  const toggle = (cardName: string, deckId: number | null, quantity?: number) => {
    const ids = byName.get(cardName.toLowerCase())
    if (ids?.length) {
      remove.mutate(ids, { onSuccess: () => toast.success(`Removed ${cardName} from your wishlist`) })
    } else {
      add.mutate({ cardName, deckId, quantity }, { onSuccess: () => toast.success(`Added ${cardName} to your wishlist`) })
    }
  }
  const entriesFor = (name: string) => (data?.items ?? []).filter((i) => i.card_name.toLowerCase() === name.toLowerCase())
  return { has, toggle, entriesFor }
}
