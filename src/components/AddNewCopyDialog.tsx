'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { PrintingPicker, summariseOwnedCopies } from '@/components/PrintingPicker'
import { deckKeys } from '@/hooks/useDeckQueryKeys'

const FINISH_OPTIONS = [
  { value: 'nonfoil', label: 'Normal' },
  { value: 'foil', label: 'Foil' },
  { value: 'etched', label: 'Etched' },
]

interface OwnedPrintings {
  printingIds: string[]
  printings?: Array<{ scryfallPrintingId: string; location: string; finish?: string }>
}

/**
 * Confirm printing + finish, then add exactly one new original copy to the
 * collection and sleeve it into this deck slot in a single atomic request.
 */
export function AddNewCopyDialog({
  open,
  cardName,
  deckId,
  deckCardsId,
  slotScryfallId,
  onClose,
}: {
  open: boolean
  cardName: string
  deckId: number
  deckCardsId: number
  slotScryfallId: string | null
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [printing, setPrinting] = useState<{ scryfallId: string; setName: string } | null>(null)
  const [finish, setFinish] = useState('nonfoil')

  const printingId = printing?.scryfallId ?? slotScryfallId

  const { data: ownedData } = useQuery<OwnedPrintings>({
    queryKey: ['owned-printings', cardName],
    queryFn: () => fetch(`/api/cards/owned-printings?cardName=${encodeURIComponent(cardName)}`).then(r => r.json()),
    enabled: open && pickerOpen,
    staleTime: 60 * 1000,
  })

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/allocation/add-new-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deckCardsId, printingId, finish }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'Could not add a new copy')
      }
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: deckKeys.cardStatuses(deckId) })
      queryClient.invalidateQueries({ queryKey: deckKeys.picklist(deckId) })
      queryClient.invalidateQueries({ queryKey: deckKeys.cardActions(deckId, cardName) })
      queryClient.invalidateQueries({ queryKey: ['decks', deckId] })
      queryClient.invalidateQueries({ queryKey: ['collection'] })
      queryClient.invalidateQueries({ queryKey: ['owned-printings', cardName] })
      toast.success(`Added a new copy of ${cardName} and sleeved it`)
      onClose()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const selectClass =
    'h-8 w-full rounded-md border border-[var(--border-default)] bg-transparent px-2 text-[length:var(--fs-sm)] text-foreground'

  return (
    <>
      <Dialog open={open && !pickerOpen} onOpenChange={(o) => { if (!o && !mutation.isPending) onClose() }}>
        <DialogContent className="sm:max-w-[400px]" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Add new copy &amp; sleeve</DialogTitle>
            <DialogDescription>
              Adds one new original <strong>{cardName}</strong> to your collection and sleeves it into this deck.
              Copies you already own are left where they are.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-[length:var(--fs-xs)] text-muted-foreground">Printing</span>
              <Button variant="outline" onClick={() => setPickerOpen(true)} disabled={mutation.isPending}>
                {printing ? printing.setName : printingId ? 'Deck printing (change)' : 'Choose printing'}
              </Button>
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-[length:var(--fs-xs)] text-muted-foreground">Finish</span>
              <select
                className={selectClass}
                value={finish}
                disabled={mutation.isPending}
                onChange={(e) => setFinish(e.target.value)}
              >
                {FINISH_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
            <Button onClick={() => mutation.mutate()} disabled={!printingId || mutation.isPending}>
              {mutation.isPending ? 'Adding...' : 'Add & sleeve'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PrintingPicker
        open={open && pickerOpen}
        cardName={cardName}
        currentScryfallId={printingId}
        ownedPrintingIds={new Set(ownedData?.printingIds ?? [])}
        ownedLocations={new Map((ownedData?.printings ?? []).map(p => [p.scryfallPrintingId, p.location]))}
        ownedCopies={summariseOwnedCopies(ownedData?.printings ?? [])}
        onSelect={(p) => {
          setPrinting({ scryfallId: p.scryfallId, setName: p.setName })
          setPickerOpen(false)
        }}
        onClose={() => setPickerOpen(false)}
      />
    </>
  )
}
