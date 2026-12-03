'use client'

/**
 * Binder contents in the same table as the deck List view (shared CardListSection + row class).
 * Sections are card types, in the same order as the deck list. One row per physical copy, so
 * per-copy actions (Assign to a deck, Add to Picklist) keep acting on a real copy id.
 * Deck-only parts of the deck row (status chip, categories, remove) are left out.
 */
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CardListSection, CARD_LIST_ROW_CLASS, CARD_LIST_STACK_CLASS } from '@/components/card-list/CardListSection'
import { useCardHoverPreview, hideCardPreview } from '@/components/CardHoverPreview'
import { MobileCardPreview } from '@/components/MobileCardPreview'
import { ManaCost } from '@/components/ManaCost'
import { DeckPickerPopover, type ValidDeck } from '@/components/DeckPickerPopover'
import { AddOneButton } from '@/components/AddToPicklist'
import { useIsMobile } from '@/hooks/useIsMobile'
import { formatPrice } from '@/lib/collection-printing-utils'
import { parseTypeLine, primaryType, typeGroupRank } from '@/lib/type-line'
import type { StorageCopy } from '@/lib/storage/copies'

/** Group copies into type sections (deck list order), names A–Z inside each section. */
export function groupCopiesByType(copies: readonly StorageCopy[]): [string, StorageCopy[]][] {
  const groups = new Map<string, StorageCopy[]>()
  for (const c of copies) {
    const type = primaryType(parseTypeLine(c.typeLine))
    const list = groups.get(type) ?? []
    list.push(c)
    groups.set(type, list)
  }
  for (const list of groups.values()) list.sort((a, b) => a.cardName.localeCompare(b.cardName))
  return [...groups.entries()].sort(([a], [b]) => typeGroupRank(a) - typeGroupRank(b))
}

export function BinderCardTable({ copies, showAddToPicklist = false }: { copies: readonly StorageCopy[]; showAddToPicklist?: boolean }) {
  const groups = groupCopiesByType(copies)
  return (
    <div className={CARD_LIST_STACK_CLASS} data-testid="binder-card-table">
      {groups.map(([type, list]) => (
        <CardListSection key={type} title={type} count={list.length} idPrefix="binder-type">
          {list.map((copy) => (
            <BinderCardRow key={copy.physicalCopyId} copy={copy} showAddToPicklist={showAddToPicklist} />
          ))}
        </CardListSection>
      ))}
    </div>
  )
}

function BinderCardRow({ copy, showAddToPicklist }: { copy: StorageCopy; showAddToPicklist: boolean }) {
  const isMobile = useIsMobile()
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false)
  const { triggerProps } = useCardHoverPreview({ scryfallId: copy.scryfallPrintingId, cardName: copy.cardName })
  const condition = copy.condition ? copy.condition.replace('_', ' ') : null

  return (
    <>
      <div role="listitem" className={CARD_LIST_ROW_CLASS}>
        <span className="w-4 shrink-0 text-right text-[length:var(--fs-xs)] text-muted-foreground">1</span>

        <button
          type="button"
          className="min-w-0 flex-1 truncate text-left text-[length:var(--fs-sm)] cursor-pointer hover:underline focus-visible:underline max-sm:min-h-11"
          onClick={() => { hideCardPreview(); if (isMobile) setMobilePreviewOpen(true) }}
          {...(isMobile ? {} : triggerProps)}
        >
          {copy.cardName}
        </button>

        <span className="hidden md:inline-flex shrink-0 items-center gap-1 text-[length:var(--fs-xs)] text-muted-foreground" style={{ width: 160 }}>
          {copy.setCode && (
            <i className={`ss ss-${copy.setCode.toLowerCase()} ss-fw ss-${copy.rarity || 'common'} ss-grad`} style={{ fontSize: '14px' }} aria-hidden="true" />
          )}
          <span className="truncate">{copy.setName || copy.setCode?.toUpperCase()}</span>
        </span>

        <span className="hidden lg:inline shrink-0 truncate text-[length:var(--fs-xs)] capitalize text-muted-foreground" style={{ width: 72 }}>
          {condition}
        </span>

        <span className="hidden sm:flex shrink-0 justify-end">
          <ManaCost cost={copy.manaCost} />
        </span>

        <span className="hidden md:inline shrink-0 text-[length:var(--fs-xs)] tabular-nums text-muted-foreground" style={{ width: 56, textAlign: 'right' }}>
          {formatPrice(copy.priceUsd)}
        </span>

        {/* Copy markers sit where the deck row shows its status chip */}
        <span className="flex w-[72px] shrink-0 items-center justify-end gap-1">
          {copy.isFoil && (
            <span className="rounded-full px-1.5 py-0.5 text-[length:var(--fs-xs)] font-medium text-muted-foreground" style={{ background: 'rgba(255,255,255,0.06)' }}>
              Foil
            </span>
          )}
          {copy.isProxy && (
            <span className="rounded-full px-1.5 py-0.5 text-[length:var(--fs-xs)] font-medium" style={{ background: 'rgba(113,56,204,0.15)', color: 'var(--accent-primary-text)' }}>
              Proxy
            </span>
          )}
        </span>

        {showAddToPicklist && <AddOneButton card={{ copyId: copy.physicalCopyId, cardName: copy.cardName }} />}
        <StorageCopyAssignButton cardName={copy.cardName} physicalCopyId={copy.physicalCopyId} />
      </div>

      <MobileCardPreview
        cardName={copy.cardName}
        scryfallId={copy.scryfallPrintingId}
        isOpen={mobilePreviewOpen}
        onClose={() => setMobilePreviewOpen(false)}
      />
    </>
  )
}

/** Assign this copy to a deck. Fetches valid decks when the picker opens. */
function StorageCopyAssignButton({ cardName, physicalCopyId }: { cardName: string; physicalCopyId: number }) {
  const queryClient = useQueryClient()
  const [opened, setOpened] = useState(false)

  const { data: validDecks, isLoading } = useQuery<ValidDeck[]>({
    queryKey: ['valid-decks', cardName],
    queryFn: async () => {
      const res = await fetch(`/api/allocation/valid-decks?cardName=${encodeURIComponent(cardName)}`)
      if (!res.ok) return []
      return res.json()
    },
    staleTime: 60 * 1000,
    enabled: opened,
  })

  const assignMutation = useMutation({
    mutationFn: async (targetDeckId: number) => {
      const actionsRes = await fetch(`/api/decks/${targetDeckId}/card-actions/${encodeURIComponent(cardName)}`)
      if (!actionsRes.ok) throw new Error('Could not check target deck')

      const res = await fetch('/api/allocation/reassign-to-deck', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ physicalCopyId, targetDeckId, cardName }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        if (err.error?.includes('not currently assigned')) {
          const slotRes = await fetch('/api/allocation/assign-free-copy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ physicalCopyId, targetDeckId, cardName }),
          })
          if (!slotRes.ok) {
            const slotErr = await slotRes.json().catch(() => ({}))
            throw new Error(slotErr.error || 'Assign failed')
          }
          return slotRes.json()
        }
        throw new Error(err.error || 'Assign failed')
      }
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['storage'] })
      queryClient.invalidateQueries({ queryKey: ['collection'] })
      toast.success(`Assigned ${cardName} to deck`)
    },
    onError: (err) => toast.error(err.message),
  })

  return (
    <DeckPickerPopover
      validDecks={validDecks ?? []}
      isLoading={isLoading}
      onOpenChange={(o) => { if (o) setOpened(true) }}
      onSelect={(deck) => assignMutation.mutate(deck.deckId)}
      disabled={assignMutation.isPending}
      label="Assign"
    />
  )
}
