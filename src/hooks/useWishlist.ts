'use client'

import { useCallback } from 'react'
import { toast } from 'sonner'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

interface WishItem { id: number; card_name: string }

/** Which cards are on the wishlist (by name), with add / remove. Shares the wishlist page's cache. */
export function useWishlist() {
  const qc = useQueryClient()
  const { data } = useQuery<{ items: WishItem[] }>({
    queryKey: ['wishlist'],
    queryFn: () => fetch('/api/wishlist').then((r) => r.json()),
    staleTime: 60_000,
  })
  const byName = new Map<string, number[]>()
  for (const i of data?.items ?? []) {
    const k = i.card_name.toLowerCase()
    byName.set(k, [...(byName.get(k) ?? []), i.id])
  }
  const done = () => qc.invalidateQueries({ queryKey: ['wishlist'] })
  const add = useMutation({
    mutationFn: ({ cardName, deckId }: { cardName: string; deckId: number }) =>
      fetch('/api/wishlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: [{ card_name: cardName, deck_id: deckId }] }) }),
    onSuccess: done,
  })
  const remove = useMutation({
    mutationFn: (ids: number[]) => Promise.all(ids.map((id) => fetch(`/api/wishlist?id=${id}`, { method: 'DELETE' }))),
    onSuccess: done,
  })
  const has = useCallback((name: string) => byName.has(name.toLowerCase()), [byName])
  const toggle = (cardName: string, deckId: number) => {
    const ids = byName.get(cardName.toLowerCase())
    if (ids?.length) {
      remove.mutate(ids, { onSuccess: () => toast.success(`Removed ${cardName} from your wishlist`) })
    } else {
      add.mutate({ cardName, deckId }, { onSuccess: () => toast.success(`Added ${cardName} to your wishlist`) })
    }
  }
  return { has, toggle }
}
