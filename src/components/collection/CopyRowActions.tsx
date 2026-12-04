'use client'

/**
 * The ⋯ menu at the end of each Collection list row. It acts on ONE physical copy of that row:
 * Move to a binder, Assign to a deck, Pull (into your hand), Lost (to Missing); Put in… for cards in
 * your hand; Found it for Missing cards. These are the Binders page actions, now on the Collection list.
 */
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MoreVertical } from 'lucide-react'
import { toast } from 'sonner'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { ValidDeck } from '@/components/DeckPickerPopover'
import type { OverviewLocation } from '@/components/storage/binder-rail-items'
import type { BinderKind } from '@/components/storage/BinderBulkBar'
import { useCopyActions } from '@/components/storage/useCopyActions'
import type { PrintingRowResponse } from '@/lib/collection-printing-utils'

/** The copy the row menu acts on: the first copy behind the row. */
export function firstCopyId(row: Pick<PrintingRowResponse, 'id' | 'copyIds'>): number {
  return row.copyIds?.[0] ?? row.id
}

/** Every copy behind the row (bulk actions act on all of them). */
export function allCopyIds(row: Pick<PrintingRowResponse, 'id' | 'copyIds'>): number[] {
  return row.copyIds && row.copyIds.length > 0 ? row.copyIds : [row.id]
}

const ITEM = 'min-h-9 px-2'

export function CopyRowActions({
  row,
  kind,
  binders,
}: {
  row: PrintingRowResponse
  kind: BinderKind
  binders: readonly OverviewLocation[]
}) {
  const [open, setOpen] = useState(false)
  const copyId = firstCopyId(row)
  const actions = useCopyActions()
  const assign = useAssignCopy(row.cardName, copyId)
  const busy = actions.isPending || assign.isPending
  const many = allCopyIds(row).length > 1

  const binderItems = (onPick: (locationId: number) => void) =>
    binders.length === 0
      ? <DropdownMenuItem className={ITEM} disabled>No binders yet</DropdownMenuItem>
      : binders.map((b) => (
          <DropdownMenuItem key={b.id} className={ITEM} onClick={() => onPick(b.id)}>
            <span
              className="size-2.5 shrink-0 rounded-full border border-muted-foreground"
              style={b.color ? { backgroundColor: b.color, borderColor: b.color } : undefined}
              aria-hidden="true"
            />
            {b.name}
          </DropdownMenuItem>
        ))

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        aria-label={`More actions for ${row.cardName}`}
        disabled={busy}
        className="rounded p-1 text-[rgba(255,255,255,0.5)] transition-colors hover:bg-[rgba(255,255,255,0.05)] hover:text-white"
      >
        <MoreVertical className="size-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {many && <DropdownMenuLabel className="text-[length:var(--fs-xs)] font-normal text-muted-foreground">Acts on one copy</DropdownMenuLabel>}
        {kind === 'missing' ? (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className={ITEM}>Found it…</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-48">
              <DropdownMenuItem className={ITEM} onClick={() => actions.mutate({ action: 'found', copyIds: [copyId], to: { kind: 'in_hand' } })}>
                In your hand
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {binderItems((locationId) => actions.mutate({ action: 'found', copyIds: [copyId], to: { kind: 'location', locationId } }))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ) : (
          <>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className={ITEM}>{kind === 'hand' ? 'Put in…' : 'Move to…'}</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-48">
                {binderItems((locationId) => actions.mutate({ action: 'move', copyIds: [copyId], locationId }))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            {kind !== 'hand' && <AssignSubmenu cardName={row.cardName} enabled={open} onPick={(deck) => assign.mutate(deck)} />}
            {kind !== 'hand' && (
              <DropdownMenuItem className={ITEM} onClick={() => actions.mutate({ action: 'pull', copyIds: [copyId] })}>
                Pull (into your hand)
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem className={ITEM} onClick={() => actions.mutate({ action: 'lost', copyIds: [copyId] })}>
              Lost (mark Missing)
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function AssignSubmenu({ cardName, enabled, onPick }: { cardName: string; enabled: boolean; onPick: (deck: ValidDeck) => void }) {
  const { data, isLoading } = useQuery<ValidDeck[]>({
    queryKey: ['valid-decks', cardName],
    queryFn: async () => {
      const res = await fetch(`/api/allocation/valid-decks?cardName=${encodeURIComponent(cardName)}`)
      if (!res.ok) return []
      return res.json()
    },
    staleTime: 60 * 1000,
    enabled,
  })
  const decks = data ?? []
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className={ITEM}>Assign to deck…</DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="max-h-72 w-56 overflow-y-auto">
        {isLoading ? (
          <DropdownMenuItem className={ITEM} disabled>Loading decks…</DropdownMenuItem>
        ) : decks.length === 0 ? (
          <DropdownMenuItem className={ITEM} disabled>No deck needs this card</DropdownMenuItem>
        ) : (
          decks.map((d) => (
            <DropdownMenuItem key={d.deckId} className={ITEM} onClick={() => onPick(d)}>
              {d.deckName}
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}

/** Assign one copy to a deck: move it from another deck if it is in one, otherwise fill an open slot. */
function useAssignCopy(cardName: string, physicalCopyId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (deck: ValidDeck) => {
      const post = (url: string) =>
        fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ physicalCopyId, targetDeckId: deck.deckId, cardName }),
        })
      const res = await post('/api/allocation/reassign-to-deck')
      if (res.ok) return deck
      const err = (await res.json().catch(() => ({}))) as { error?: string }
      if (!err.error?.includes('not currently assigned')) throw new Error(err.error || 'Assign failed')
      const slotRes = await post('/api/allocation/assign-free-copy')
      if (!slotRes.ok) {
        const slotErr = (await slotRes.json().catch(() => ({}))) as { error?: string }
        throw new Error(slotErr.error || 'Assign failed')
      }
      return deck
    },
    onSuccess: (deck) => {
      void queryClient.invalidateQueries({ queryKey: ['storage'] })
      void queryClient.invalidateQueries({ queryKey: ['collection'] })
      toast.success(`Assigned ${cardName} to ${deck.deckName}`)
    },
    onError: (err: Error) => toast.error(err.message),
  })
}
