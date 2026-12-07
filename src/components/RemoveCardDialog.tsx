'use client'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog'
import { deckKeys, createDeckInvalidators } from '@/hooks/useDeckQueryKeys'
import type { DeckCard } from '@/components/CardGrid'

/**
 * The one "Remove card?" confirmation, used by the deck rows and the phone card overlay.
 * The card leaves the list at once; it comes back with an error message if the save fails.
 */
export function RemoveCardDialog({
  deckId,
  card,
  open,
  onOpenChange,
  onRemoved,
}: {
  deckId: number
  card: Pick<DeckCard, 'id' | 'card_name'>
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called as soon as the card is taken out of the list. */
  onRemoved?: () => void
}) {
  const queryClient = useQueryClient()
  const { invalidateDeck } = createDeckInvalidators(queryClient)
  const deleteMutation = useMutation({
    mutationFn: async (target: { id: number }) => {
      const res = await fetch(`/api/decks/${deckId}/cards/${target.id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Delete failed')
      return res.json()
    },
    onMutate: async (target: { id: number }) => {
      await queryClient.cancelQueries({ queryKey: deckKeys.detail(deckId) })
      const previousDeck = queryClient.getQueryData(deckKeys.detail(deckId))
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      queryClient.setQueryData(deckKeys.detail(deckId), (old: any) => {
        if (!old) return old
        return { ...old, cards: old.cards.filter((c: DeckCard) => c.id !== target.id) }
      })
      toast.success(`Removed ${card.card_name}`)
      onOpenChange(false)
      onRemoved?.()
      return { previousDeck }
    },
    onError: (_err, _vars, context) => {
      if (context?.previousDeck) queryClient.setQueryData(deckKeys.detail(deckId), context.previousDeck)
      toast.error('Failed to remove card')
    },
    onSettled: () => {
      invalidateDeck(deckId)
    },
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px]" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Remove card?</DialogTitle>
          <DialogDescription>
            Are you sure you want to remove <strong>{card.card_name}</strong> from this deck?
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button variant="destructive" onClick={() => deleteMutation.mutate({ id: card.id })} disabled={deleteMutation.isPending}>
            {deleteMutation.isPending ? 'Removing...' : 'Remove'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
