'use client'

// Expandable rows for the merged Wishlist (mockup: docs/oracle/mockups/wishlist-merged-reconcile.html).
import { useState, type KeyboardEvent } from 'react'
import { Ban, ChevronRight, Drama, Heart, Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatNzd } from '@/lib/wishlist/pricing'
import type { ShortStatus } from '@/lib/reconcile-overuse'
import type { ShortInDecksCard } from '@/app/api/wishlist/short/route'

export const STATUS_LABEL: Record<ShortStatus, string> = { inuse: 'In use in another deck', proxy: 'Proxy', unowned: 'Unowned' }
export const STATUS_SHORT: Record<ShortStatus, string> = { inuse: 'In use', proxy: 'Proxy', unowned: 'Unowned' }
const STATUS_COLOR: Record<ShortStatus, string> = { inuse: 'text-[var(--signal-warning)]', proxy: 'text-[#4A93A0]', unowned: 'text-[#E85A9B]' }

export function StatusIcon({ status }: { status: ShortStatus }) {
  const Icon = status === 'inuse' ? Lock : status === 'proxy' ? Drama : Ban
  return (
    <span role="img" aria-label={STATUS_LABEL[status]} title={STATUS_LABEL[status]} className={cn('inline-flex size-4 shrink-0', STATUS_COLOR[status])}>
      <Icon className="size-4" aria-hidden="true" />
    </span>
  )
}

const ROW_HEAD = 'flex w-full cursor-pointer flex-wrap items-center gap-x-2.5 gap-y-0.5 px-3 py-2 text-left hover:bg-white/[0.04] max-md:min-h-14 md:min-h-11 md:flex-nowrap md:py-1.5 md:pr-2'
const COUNT = 'w-[22px] shrink-0 text-right text-[length:var(--fs-md)] font-semibold tabular-nums'
const NAME = 'min-w-0 flex-1 truncate font-medium'
const DECK_SUMMARY = 'min-w-0 truncate text-[length:var(--fs-sm)] text-muted-foreground'
const PRICE = 'w-[72px] shrink-0 text-right text-[length:var(--fs-sm)] tabular-nums'

function Chevron({ open }: { open: boolean }) {
  return <ChevronRight className={cn('size-3.5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} aria-hidden="true" />
}

function onActivate(toggle: () => void) {
  return (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle() }
  }
}

export interface DeckNames { [deckId: number]: { shortName: string; deckName: string } }

export function ShortRow({ card, decks, wanted, onToggleWanted }: {
  card: ShortInDecksCard
  decks: DeckNames
  wanted: boolean
  onToggleWanted: () => void
}) {
  const [open, setOpen] = useState(false)
  const toggle = () => setOpen((v) => !v)
  const deckIds = [...new Set(card.entries.map((e) => e.deckId))]
  const kinds = [...new Set(card.entries.map((e) => e.status))]
  const summary = deckIds.length === 1 ? decks[deckIds[0]]?.shortName ?? '' : `${deckIds.length} decks`
  const heartLabel = wanted ? 'Remove from Wanted' : 'Add to Wanted'
  return (
    <div data-testid="short-row" className="border-t border-[var(--border-subtle)] first:border-t-0">
      <div role="button" tabIndex={0} aria-expanded={open} onClick={toggle} onKeyDown={onActivate(toggle)} className={ROW_HEAD}>
        <Chevron open={open} />
        <span className={cn(COUNT, 'text-[var(--signal-warning)]')} aria-label={`${card.shortBy} needed`}>{card.shortBy}</span>
        <span className={NAME}>{card.cardName}</span>
        <span className={cn('flex items-center gap-2.5 max-md:order-last max-md:basis-full max-md:pl-[50px] md:w-[320px] md:shrink md:grow-0', open && 'max-md:hidden md:invisible')}>
          <span className={cn(DECK_SUMMARY, 'flex-1')}>{summary}</span>
          <span className="flex w-9 shrink-0 justify-end gap-1 max-md:w-auto">{kinds.map((k) => <StatusIcon key={k} status={k} />)}</span>
        </span>
        <span className={cn(PRICE, card.priceCents == null && 'text-muted-foreground')}>{card.priceCents == null ? '—' : formatNzd(card.priceCents)}</span>
        <button
          type="button"
          aria-pressed={wanted}
          aria-label={heartLabel}
          title={heartLabel}
          onClick={(e) => { e.stopPropagation(); onToggleWanted() }}
          className={cn('flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-white/[0.06] max-md:size-11', wanted ? 'text-[#E8C14A]' : 'text-muted-foreground hover:text-foreground')}
        >
          <Heart className="size-[18px]" fill={wanted ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      </div>
      {open && (
        <div className="px-3 pb-3 pt-1 md:pl-9">
          <ul className="rounded-lg border border-[var(--border-subtle)]">
            {card.entries.map((e, i) => {
              const d = decks[e.deckId]
              return (
                <li key={i} className="flex items-start gap-3 border-t border-[var(--border-subtle)] px-2.5 py-2 text-[length:var(--fs-sm)] first:border-t-0">
                  <span className="line-clamp-2 min-w-0 flex-1" title={d?.deckName}>
                    {d?.shortName}<small className="ml-1.5 text-muted-foreground">{d?.deckName}</small>
                  </span>
                  <StatusIcon status={e.status} />
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

export interface WantedItem {
  id: number; card_name: string; quantity: number; deck_id: number | null; deck_name: string | null; deck_short_name?: string | null
  note: string | null; added_by: string
  price: { state: 'auckland' | 'elsewhere' | 'none'; cents: number | null; storeName: string | null; cheaperElsewhereCents: number | null; freshness: 'fresh' | 'dated' | 'stale' | 'none' }
}

export function WantedRow({ item, onQuantity, onNote, onRemove }: {
  item: WantedItem
  onQuantity: (q: number) => void
  onNote: (note: string) => void
  onRemove: () => void
}) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState(item.note ?? '')
  const toggle = () => setOpen((v) => !v)
  const p = item.price
  const line = p.cents == null ? null : item.quantity > 1 ? `${formatNzd(p.cents * item.quantity)} (${formatNzd(p.cents)} each)` : formatNzd(p.cents)
  const BTN = 'inline-flex h-8 items-center justify-center rounded-md border border-[var(--border-default)] px-3 text-[length:var(--fs-sm)] max-md:h-11 max-md:flex-1'
  return (
    <div data-testid="wanted-row" className="border-t border-[var(--border-subtle)] first:border-t-0">
      <div role="button" tabIndex={0} aria-expanded={open} onClick={toggle} onKeyDown={onActivate(toggle)} className={ROW_HEAD}>
        <Chevron open={open} />
        <span className={cn(COUNT, 'font-medium text-muted-foreground')}>{item.quantity}</span>
        <span className={NAME}>{item.card_name}</span>
        <span className={cn(DECK_SUMMARY, 'max-md:order-last max-md:basis-full max-md:pl-[50px] md:w-[260px] md:shrink md:grow-0', open && 'max-md:hidden md:invisible')}>
          {item.deck_id ? item.deck_short_name ?? item.deck_name : 'No deck'}
        </span>
        <span className={cn(PRICE, p.cents == null && 'text-muted-foreground', p.freshness === 'stale' && 'opacity-50')}>{p.cents == null ? '—' : formatNzd(p.cents * item.quantity)}</span>
      </div>
      {open && (
        <div className="px-3 pb-3 pt-1 md:pl-9">
          <dl className="mb-2.5 grid grid-cols-[72px_1fr] gap-x-3 gap-y-1 text-[length:var(--fs-sm)]">
            <dt className="text-muted-foreground">Deck</dt>
            <dd className="min-w-0 break-words">{item.deck_id ? <>{item.deck_short_name ?? item.deck_name}<span className="text-muted-foreground"> · {item.deck_name}</span></> : 'No deck'}</dd>
            <dt className="text-muted-foreground">Price</dt>
            <dd>{line ? <>{line} · {p.storeName}{p.state === 'elsewhere' && ' · Not in Auckland'}{p.cheaperElsewhereCents != null && ` · Cheaper elsewhere (${formatNzd(p.cheaperElsewhereCents)})`}</> : 'No price yet'}</dd>
            <dt className="text-muted-foreground">Added by</dt>
            <dd>{item.added_by === 'claude' ? 'Claude' : 'You'}</dd>
            {item.note && !editing && (<><dt className="text-muted-foreground">Note</dt><dd className="break-words">{item.note}</dd></>)}
          </dl>
          {editing && (
            <form className="mb-2.5 flex gap-2" onSubmit={(e) => { e.preventDefault(); onNote(note); setEditing(false) }}>
              <input autoFocus aria-label="Note" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className="h-8 min-w-0 flex-1 rounded-md border border-[var(--border-default)] bg-white/[0.05] px-2.5 text-[length:var(--fs-sm)] max-md:h-11" />
              <button className={BTN}>Save</button>
            </form>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md border border-[var(--border-default)]">
              <button aria-label="Fewer" disabled={item.quantity <= 1} onClick={() => onQuantity(item.quantity - 1)} className="size-8 disabled:opacity-40 max-md:size-11">−</button>
              <span className="w-7 text-center tabular-nums">{item.quantity}</span>
              <button aria-label="More" disabled={item.quantity >= 99} onClick={() => onQuantity(item.quantity + 1)} className="size-8 disabled:opacity-40 max-md:size-11">+</button>
            </span>
            <button className={BTN} onClick={() => { setNote(item.note ?? ''); setEditing((v) => !v) }}>Edit note</button>
            <button className={cn(BTN, 'text-[#e5484d]')} aria-label={`Remove ${item.card_name}`} onClick={onRemove}>Remove</button>
          </div>
        </div>
      )}
    </div>
  )
}
