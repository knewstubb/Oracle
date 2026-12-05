'use client'
// Links from the deck rail to the deck's other pages (Picklist, Combos, Analysis), which used to be tabs above the cards.
import Link from 'next/link'
import { ChevronRight, ClipboardList } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { picklistQueryOptions } from '@/components/PicklistV2'
import { BAR_CONTROL_CLASS } from '@/components/collection/CollectionToolbar'
import { cardsToPick, deckViewHref, type DeckView } from '@/lib/deck-view'
import { cn } from '@/lib/utils'

/** Small accent link at the right of a rail section label, or under a section ("Full analysis"). */
export function RailViewLink({ deckId, view, active, children, label }: { deckId: number; view: DeckView; active?: boolean; children: React.ReactNode; label?: string }) {
  return (
    <Link
      href={deckViewHref(deckId, view)}
      scroll={false}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className="inline-flex items-center gap-0.5 rounded-sm px-1 py-1 text-[10px] font-medium text-[var(--accent-primary-text)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
    >
      {children}
      <ChevronRight className="size-3" aria-hidden="true" />
    </Link>
  )
}

/** "Picklist · N to pick" in the Cards section. Shown only while there are cards to pick. */
export function RailPicklistButton({ deckId, active }: { deckId: number; active?: boolean }) {
  const { data } = useQuery(picklistQueryOptions(deckId))
  const n = cardsToPick(data)
  if (n <= 0) return null
  return (
    <Link
      href={deckViewHref(deckId, 'picklist')}
      scroll={false}
      aria-current={active ? 'page' : undefined}
      data-testid="rail-picklist-button"
      className={cn(BAR_CONTROL_CLASS, 'w-full text-[var(--text-primary)]', active && 'border-[rgba(113,56,204,0.4)] bg-[rgba(113,56,204,0.1)]')}
    >
      <ClipboardList className="size-3.5" aria-hidden="true" />
      <span className="flex-1">Picklist</span>
      <span className="tabular-nums text-[var(--text-secondary)]">{n} to pick</span>
      <ChevronRight className="size-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
    </Link>
  )
}
