'use client'

/**
 * Bar that appears while cards are ticked: Move, Assign, Pull, Lost (Put in / Lost in In your hand, Found it in Missing).
 * Bulk Assign rule: pick ONE deck; each ticked card goes into that deck's open slot for the same card, and any card the
 * deck has no open slot for is skipped and reported (Oracle never guesses a deck per card).
 */
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { DeckPickerPopover, type ValidDeck } from '@/components/DeckPickerPopover'
import { ACTION_BUTTON_CLASS, BinderPickerPopover } from './BinderPickerPopover'
import type { OverviewLocation } from './binder-rail-items'
import { useCopyActions } from './useCopyActions'

/** Where the shown cards are: a binder, no location, in your hand, or Missing. Decides which actions apply. */
export type BinderKind = 'location' | 'none' | 'hand' | 'missing'

/** One ticked physical copy. */
export interface SelectedCopy {
  physicalCopyId: number
  cardName: string
}

export function BinderBulkBar({
  kind,
  selectedCopies,
  binders,
  onClear,
}: {
  kind: BinderKind
  selectedCopies: readonly SelectedCopy[]
  binders: readonly OverviewLocation[]
  onClear: () => void
}) {
  const ids = selectedCopies.map((c) => c.physicalCopyId)
  const actions = useCopyActions((results) => {
    if (results.some((r) => r.ok)) onClear()
  })
  const assign = useBulkAssign(selectedCopies, onClear)
  const busy = actions.isPending || assign.isPending
  const n = ids.length

  return (
    <div
      role="toolbar"
      aria-label="Bulk actions"
      className="z-10 flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.12] px-3 py-2 shadow-lg"
      style={{ backgroundColor: 'rgba(26,26,30,0.97)' }}
    >
      <span className="mr-auto text-[length:var(--fs-sm)] font-medium">{n} selected</span>
      {kind === 'missing' ? (
        <BinderPickerPopover
          label="Found it"
          ariaLabel="Found it: selected cards"
          binders={binders}
          extras={[{ key: 'in_hand', label: 'In your hand' }]}
          disabled={busy}
          onPickExtra={() => actions.mutate({ action: 'found', copyIds: ids, to: { kind: 'in_hand' } })}
          onPickBinder={(locationId) => actions.mutate({ action: 'found', copyIds: ids, to: { kind: 'location', locationId } })}
        />
      ) : (
        <>
          <BinderPickerPopover
            label={kind === 'hand' ? 'Put in…' : 'Move'}
            ariaLabel={kind === 'hand' ? 'Put selected cards in a binder' : 'Move selected cards to a binder'}
            binders={binders}
            disabled={busy}
            onPickBinder={(locationId) => actions.mutate({ action: 'move', copyIds: ids, locationId })}
          />
          {kind !== 'hand' && <BulkAssignPicker disabled={busy} onPick={(deck) => assign.mutate(deck)} />}
          {kind !== 'hand' && (
            <button type="button" className={ACTION_BUTTON_CLASS} disabled={busy} onClick={() => actions.mutate({ action: 'pull', copyIds: ids })}>
              Pull
            </button>
          )}
          <button type="button" className={ACTION_BUTTON_CLASS} disabled={busy} onClick={() => actions.mutate({ action: 'lost', copyIds: ids })}>
            Lost
          </button>
        </>
      )}
      <button type="button" className={`${ACTION_BUTTON_CLASS} border-transparent text-muted-foreground`} disabled={busy} onClick={onClear}>
        Clear
      </button>
    </div>
  )
}

function BulkAssignPicker({ onPick, disabled }: { onPick: (deck: ValidDeck) => void; disabled: boolean }) {
  const [opened, setOpened] = useState(false)
  const { data, isLoading } = useQuery<ValidDeck[]>({
    queryKey: ['storage', 'bulk-assign-decks'],
    queryFn: async () => {
      const res = await fetch('/api/decks')
      if (!res.ok) return []
      const json = (await res.json()) as { decks?: Array<{ id: number; name: string }> }
      return (json.decks ?? []).map((d) => ({ deckId: d.id, deckName: d.name, deckStatus: '' }))
    },
    staleTime: 60 * 1000,
    enabled: opened,
  })
  return (
    <DeckPickerPopover
      validDecks={data ?? []}
      isLoading={isLoading}
      onOpenChange={(o) => { if (o) setOpened(true) }}
      onSelect={onPick}
      disabled={disabled}
      label="Assign"
    />
  )
}

/** One assign call per card (existing endpoint); cards the deck cannot take are counted, not fatal. */
function useBulkAssign(copies: readonly SelectedCopy[], onClear: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (deck: ValidDeck) => {
      let assigned = 0
      let skipped = 0
      for (const c of copies) {
        const res = await fetch('/api/allocation/assign-free-copy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ physicalCopyId: c.physicalCopyId, targetDeckId: deck.deckId, cardName: c.cardName }),
        })
        if (res.ok) assigned++
        else skipped++
      }
      return { deck, assigned, skipped }
    },
    onSuccess: ({ deck, assigned, skipped }) => {
      const noun = (k: number) => `${k} card${k === 1 ? '' : 's'}`
      if (assigned === 0) toast.error(`${deck.deckName} has no open slot for any of the selected cards.`)
      else toast.success(`${noun(assigned)} assigned to ${deck.deckName}.${skipped ? ` ${noun(skipped)} skipped: no open slot in that deck.` : ''}`)
      void queryClient.invalidateQueries({ queryKey: ['storage'] })
      void queryClient.invalidateQueries({ queryKey: ['collection'] })
      if (assigned > 0) onClear()
    },
    onError: (err: Error) => toast.error(err.message),
  })
}
