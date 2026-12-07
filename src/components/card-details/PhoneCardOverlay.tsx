'use client'
/**
 * Phone-only card details: a panel over the deck page. The card art is a swipeable row; the details
 * for the card in view sit underneath. Swipe order is a snapshot taken when the overlay opened.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { toast } from 'sonner'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { Check, Plus, RefreshCw, Ellipsis, Heart, Pencil, Trash2, X, ArrowRightLeft } from 'lucide-react'
import { DialogPortal } from '@/components/ui/dialog'
import { BottomSheet, SheetRow } from '@/components/layout/BottomSheet'
import { CardSlotBadge } from '@/components/CardSlotBadge'
import { CardImage } from '@/components/CardImage'
import { RemoveCardDialog } from '@/components/RemoveCardDialog'
import { useWishlist } from '@/hooks/useWishlist'
import { formatPrice } from '@/lib/collection-printing-utils'
import { CARD_DETAILS_LABELS as L } from '@/lib/card-details/labels'
import { indexAfterRemoval } from '@/lib/card-details/swipe-order'
import { parseCategoriesCapped, type StructuredCategories } from '@/lib/categoryUtils'
import type { CardDetails as CardDetailsData } from '@/lib/card-details/load'
import type { DeckCard } from '@/components/CardGrid'
import type { CardSlotStatus, DeckCardLifecycle } from '@/lib/card-status'
import { InThisDeck } from './OverviewTab'
import { PrintingsTab } from './PrintingsTab'
import { CopiesTab } from './CopiesTab'
import { RulingsTab } from './RulingsTab'
import { finishSuffix, setLabel } from './shared'
import { usePhonePreload } from './usePhonePreload'
import { useDeckCollection, useDeckOverview, useDeckRulings } from './useCardDetailsData'

const STATUS_LABEL: Partial<Record<CardSlotStatus, string>> = { original: 'Original', proxy: 'Proxy', available: 'Available', alternate: 'Alternate', claimed: 'In decks', unowned: 'Unowned', in_hand: 'In your hand' }

export interface EditInstanceDialogProps {
  card: DeckCard
  deckId: number
  onClose: () => void
}

export interface PhoneCardOverlayProps {
  deckId: number
  /** Card ids in swipe order (a snapshot; cards removed in the overlay are dropped from it). */
  order: number[]
  /** Index in `order` where the Maybeboard starts, or null when there is none. */
  maybeboardFrom: number | null
  startId: number
  startName: string
  cards: DeckCard[]
  statusMap: Map<number, CardSlotStatus>
  lifecycleMap: Map<number, DeckCardLifecycle>
  availableCategories: string[]
  onSaveCategories: (cardId: number, categories: StructuredCategories) => Promise<unknown>
  EditInstanceDialog?: ComponentType<EditInstanceDialogProps>
  onClose: () => void
}

export function PhoneCardOverlay(props: PhoneCardOverlayProps) {
  const { deckId, cards, statusMap, lifecycleMap, availableCategories, onSaveCategories, EditInstanceDialog, onClose } = props
  const [order, setOrder] = useState(props.order)
  const [maybeFrom, setMaybeFrom] = useState(props.maybeboardFrom)
  const [names] = useState<Record<number, string>>(() => {
    const n: Record<number, string> = { [props.startId]: props.startName }
    for (const id of props.order) { const c = props.cards.find((x) => x.id === id); if (c) n[id] = c.card_name }
    return n
  })
  const startIndex = Math.max(0, order.indexOf(props.startId))
  const [index, setIndex] = useState(startIndex)
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const scroller = useRef<HTMLDivElement>(null)
  const [sheet, setSheet] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [preview, setPreview] = useState<{ id: number; sid: string | null } | null>(null)
  const wishlist = useWishlist()
  const [flip, setFlip] = useState<{ id: number; back: boolean }>({ id: -1, back: false })
  const [resync, setResync] = useState(0)

  const cardId = order[index]
  const flipped = flip.id === cardId && flip.back
  const previewId = preview?.id === cardId ? preview.sid : null
  const card = cards.find((c) => c.id === cardId)
  const inMaybe = maybeFrom != null && index >= maybeFrom

  const scrollToIndex = useCallback((i: number, smooth: boolean) => {
    const el = scroller.current
    const slide = el?.children[i] as HTMLElement | undefined
    if (!el || !slide) return
    el.scrollTo({ left: slide.offsetLeft - (el.clientWidth - slide.clientWidth) / 2, behavior: smooth ? 'smooth' : 'instant' })
  }, [])

  useEffect(() => {
    scrollToIndex(startIndex, false)
    const raf = requestAnimationFrame(() => scrollToIndex(startIndex, false))
    return () => cancelAnimationFrame(raf)
  }, [startIndex, scrollToIndex])

  // After a removal the slides shift; put the new current card back in the middle.
  useEffect(() => {
    if (resync === 0) return
    scrollToIndex(index, false)
    const raf = requestAnimationFrame(() => scrollToIndex(index, false))
    return () => cancelAnimationFrame(raf)
  }, [resync]) // eslint-disable-line react-hooks/exhaustive-deps

  // Warm every card's details and images in the background so swiping never waits.
  usePhonePreload(deckId, order, index, (id) => cards.find((c) => c.id === id)?.scryfall_id)

  // Follow the scroll position directly so the focused card and the details update as soon as another card is nearest.
  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    const mid = el.scrollLeft + el.clientWidth / 2
    let best = index
    let bestDist = Infinity
    for (let i = Math.max(0, index - 3); i <= Math.min(el.children.length - 1, index + 3); i++) {
      const s = el.children[i] as HTMLElement
      const d = Math.abs(s.offsetLeft + s.clientWidth / 2 - mid)
      if (d < bestDist) { best = i; bestDist = d }
    }
    if (best !== index) setIndex(best)
  }

  const overviewQuery = useDeckOverview(deckId, cardId)
  const overview = overviewQuery.data
  const noOracle = !!overview && !overview.oracleId
  const collectionQuery = useDeckCollection(deckId, cardId, overview?.oracleId, !!overview)
  const rulingsQuery = useDeckRulings(deckId, cardId, overview?.oracleId, !!overview)
  const collection = noOracle ? { printings: [], copies: [] } : collectionQuery.data
  const rulings = noOracle ? [] : rulingsQuery.data?.rulings
  const name = overview?.cardName ?? card?.card_name ?? names[cardId] ?? ''
  const data: CardDetailsData | undefined = overview && {
    ...overview,
    printings: collection?.printings ?? overview.slotPrintings,
    copies: collection?.copies ?? [],
    rulings: rulings ?? [],
  }
  const slotRows = overview?.slotPrintings ?? []
  const slotRow = slotRows.find((p) => p.finish === (overview?.slot.finish ?? 'nonfoil')) ?? slotRows[0]
  const isDfc = ['transform', 'modal_dfc', 'double_faced_token', 'reversible_card'].includes(overview?.facts?.layout ?? '')
  const priceKnown = !!overview
  const status = (statusMap.get(cardId) === 'generic_land' ? 'original' : statusMap.get(cardId)) ?? 'available'
  const lifecycle = lifecycleMap.get(cardId) ?? 'planned'
  const showBadge = !!card && (lifecycle === 'planned' || status === 'proxy' || status === 'failed')
  type Tab = 'overview' | 'printings' | 'copies' | 'rulings'
  const [tabState, setTabState] = useState<{ id: number; tab: Tab }>({ id: cardId, tab: 'overview' })
  const tab: Tab = tabState.id === cardId ? tabState.tab : 'overview'
  const setTab = (t: Tab) => setTabState({ id: cardId, tab: t })
  const detailsRef = useRef<HTMLDivElement>(null)
  const [popupEl, setPopupEl] = useState<HTMLDivElement | null>(null)
  const scrimRef = useRef<HTMLDivElement>(null)

  // Drag down to close: the whole overlay follows the finger and the scrim fades with it.
  useEffect(() => {
    const el = popupEl
    if (!el) return
    let start: { x: number; y: number; t: number } | null = null
    let dragging = false
    let dy = 0
    let lastY = 0
    let lastT = 0
    let velocity = 0
    const apply = (y: number, animate: boolean) => {
      el.style.transition = animate && !reduce ? 'transform 240ms cubic-bezier(0.32, 0.72, 0, 1)' : 'none'
      el.style.transform = y ? `translateY(${y}px)` : ''
      if (scrimRef.current) {
        scrimRef.current.style.transition = animate && !reduce ? 'opacity 240ms ease-out' : 'none'
        scrimRef.current.style.opacity = String(Math.max(0, 1 - y / (window.innerHeight * 0.6)))
      }
    }
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0]
      const inDetails = detailsRef.current?.contains(e.target as Node)
      start = inDetails && (detailsRef.current?.scrollTop ?? 0) > 0 ? null : { x: t.clientX, y: t.clientY, t: e.timeStamp }
      dragging = false
      dy = 0
      lastY = t.clientY
      lastT = e.timeStamp
      velocity = 0
    }
    const onMove = (e: TouchEvent) => {
      if (!start) return
      const t = e.touches[0]
      const mx = t.clientX - start.x
      const my = t.clientY - start.y
      if (!dragging) {
        if (Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my)) { start = null; return }
        if (my > 10 && my > Math.abs(mx)) dragging = true
        else return
      }
      if (e.cancelable) e.preventDefault()
      dy = Math.max(0, my)
      const dt = e.timeStamp - lastT
      if (dt > 0) velocity = (t.clientY - lastY) / dt
      lastY = t.clientY
      lastT = e.timeStamp
      apply(dy, false)
    }
    const onEnd = (e: TouchEvent) => {
      const wasDragging = dragging
      start = null
      dragging = false
      if (!wasDragging) return
      if (e.type === 'touchend' && (dy > 120 || (velocity > 0.5 && dy > 40))) {
        apply(window.innerHeight, true)
        window.setTimeout(onClose, reduce ? 0 : 220)
      } else {
        apply(0, true)
      }
    }
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    el.addEventListener('touchcancel', onEnd)
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
    }
  }, [onClose, reduce, popupEl])
  const [catState, setCatState] = useState<{ id: number; open: boolean }>({ id: cardId, open: false })
  const categoryOpen = catState.id === cardId && catState.open
  const setCategoryOpen = (open: boolean) => setCatState({ id: cardId, open })

  const parsed = card ? parseCategoriesCapped(card.categories) : null
  const wished = wishlist.has(name)

  const moveTo = async (primary: string, text: string) => {
    if (!card) return
    setSheet(false)
    try {
      await onSaveCategories(card.id, { primary_category: primary, additional_categories: [] })
      toast.success(text)
    } catch {
      toast.error('Couldn’t move the card. Nothing was changed.')
    }
  }

  const afterRemoved = (removedId: number) => {
    const i = order.indexOf(removedId)
    const next = indexAfterRemoval(order.length, i)
    if (next == null) { onClose(); return }
    const nextOrder = order.filter((id) => id !== removedId)
    if (maybeFrom != null) setMaybeFrom(i < maybeFrom ? maybeFrom - 1 : maybeFrom)
    setOrder(nextOrder)
    setIndex(next)
    setResync((n) => n + 1)
  }

  const slides = useMemo(() => order, [order])
  const border = { borderColor: 'var(--border-default)' }

  return (
    <>
    <DialogPrimitive.Root open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogPortal>
        <DialogPrimitive.Backdrop ref={scrimRef} data-testid="phone-card-scrim" className="fixed inset-0 z-50 bg-neutral-500/35 backdrop-blur-md" />
        <DialogPrimitive.Popup
          data-testid="phone-card-overlay"
          aria-label={`Details for ${name}`}
          ref={setPopupEl}
          className="fixed inset-0 z-50 flex flex-col text-foreground outline-none"
        >
          <DialogPrimitive.Title className="sr-only">{`Details for ${name}`}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">Swipe sideways to see the next card in this deck, or down to go back to the list.</DialogPrimitive.Description>
          <div className="grid shrink-0 grid-cols-[44px_1fr_44px] items-center px-1 pt-[env(safe-area-inset-top)]" style={{ minHeight: 47 }}>
            <button type="button" aria-label="Close" onClick={onClose} className="flex size-11 items-center justify-center rounded-full text-white/80">
              <X className="size-5" aria-hidden="true" />
            </button>
            <div className="text-center">
              <span className="sr-only" data-testid="phone-card-position">
                {index + 1} / {order.length}
                {inMaybe && ' Maybeboard'}
              </span>
              {inMaybe && <span className="rounded-full border border-dashed border-white/50 px-2 py-0.5 text-[length:var(--fs-xs)] text-white/80">Maybeboard</span>}
            </div>
            <button type="button" aria-label="More actions" disabled={!card} onClick={() => setSheet(true)} className="flex size-11 items-center justify-center rounded-full text-white/80 disabled:opacity-40">
              <Ellipsis className="size-5" aria-hidden="true" />
            </button>
          </div>

          <div
            ref={scroller}
            onScroll={onScroll}
            data-testid="phone-card-carousel"
            className="relative flex shrink-0 snap-x snap-mandatory gap-3 overflow-x-auto pb-0 pt-2.5 [scrollbar-width:none] motion-reduce:scroll-auto [&::-webkit-scrollbar]:hidden"
            style={{ containerType: 'inline-size', paddingInline: 'calc((100vw - min(calc(100vw - 56px), calc(46dvh * 5 / 7))) / 2)' }}
          >
            {slides.map((id, i) => {
              const c = cards.find((x) => x.id === id)
              const near = Math.abs(i - index) <= 2
              const sid = i === index ? (previewId ?? overview?.slot.scryfallId ?? c?.scryfall_id) : c?.scryfall_id
              return (
                <div
                  key={id}
                  data-testid="phone-card-slide"
                  aria-hidden={i !== index}
                  className="relative aspect-[5/7] snap-center snap-always overflow-hidden rounded-xl bg-muted"
                  style={{ flex: '0 0 min(calc(100vw - 56px), calc(46dvh * 5 / 7))' }}
                >
                  {near && sid && (i === index && isDfc ? (
                    <div className="relative size-full [perspective:1200px]">
                      <div
                        data-testid="phone-card-flipper"
                        data-flipped={flipped}
                        className="relative size-full transition-transform duration-[400ms] [transform-style:preserve-3d] motion-reduce:transition-none"
                        style={{ transform: flipped ? 'rotateY(180deg)' : 'none' }}
                      >
                        <div className="absolute inset-0 [backface-visibility:hidden] motion-reduce:transition-opacity motion-reduce:duration-150" style={reduce ? { opacity: flipped ? 0 : 1 } : undefined}>
                          <CardImage scryfallId={sid} alt={c?.card_name ?? ''} width={488} height={680} className="h-full w-full" noPreview priority />
                        </div>
                        <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)] motion-reduce:[transform:none] motion-reduce:transition-opacity motion-reduce:duration-150" style={reduce ? { opacity: flipped ? 1 : 0 } : undefined}>
                          <CardImage scryfallId={sid} face="back" alt={`${c?.card_name ?? ''} (back)`} width={488} height={680} className="h-full w-full" noPreview />
                        </div>
                      </div>
                      <button type="button" aria-label={flipped ? 'Show front face' : 'Show other face'} onClick={() => setFlip({ id: cardId, back: !flipped })} className="absolute bottom-2 right-2 flex size-11 items-center justify-center rounded-full bg-black/60 text-white">
                        <RefreshCw className="size-5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <CardImage scryfallId={sid} alt={c?.card_name ?? names[id] ?? ''} width={488} height={680} className="h-full w-full" noPreview priority={i === index} />
                  ))}
                  {i !== index && <div data-testid="phone-card-muted" aria-hidden="true" className="absolute inset-0 bg-background/60" />}
                </div>
              )
            })}
          </div>

          <div className="relative mt-2 flex min-h-0 flex-1 flex-col overscroll-contain rounded-t-2xl border border-b-0 bg-background pb-[env(safe-area-inset-bottom)]" style={border}>
          <div aria-hidden="true" className="mx-auto mt-2 h-[5px] w-9 shrink-0 rounded-full bg-muted-foreground/40" />
          <div ref={detailsRef} className="min-h-0 flex-1 overflow-y-auto pt-1.5" key={cardId} data-testid="phone-card-details">
            {!card ? (
              <p data-testid="card-details-gone" className="px-4 py-6 text-center text-[length:var(--fs-sm)] text-muted-foreground">
                {name ? `${name} isn’t in this deck any more.` : 'This card isn’t in this deck any more.'} Swipe to see the others.
              </p>
            ) : (
              <>
                {tab === 'overview' && (
                  <>
                    <div className="px-4 pb-3">
                      <h2 className="text-[length:var(--fs-xl)] font-semibold leading-tight">
                        {name}
                        {card.quantity > 1 && <span className="ml-1.5 font-normal text-muted-foreground">×{card.quantity}</span>}
                      </h2>
                      <div data-testid="phone-card-printing" className="mt-1.5 flex min-w-0 items-center gap-1.5 text-[length:var(--fs-sm)] text-muted-foreground">
                        {(slotRow?.setCode ?? overview?.slot.setCode ?? card.set_code) && <i className={`ss ss-${(slotRow?.setCode ?? overview?.slot.setCode ?? card.set_code ?? '').toLowerCase()} ss-fw ss-${slotRow?.rarity || 'common'} ss-grad`} aria-hidden="true" />}
                        <span className="min-w-0">{slotRow ? `${slotRow.setName} · ${setLabel(slotRow.setCode, slotRow.collectorNumber)}${finishSuffix(slotRow.finish)}` : setLabel(overview?.slot.setCode ?? card.set_code, null)}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[length:var(--fs-sm)]">
                        {showBadge ? <CardSlotBadge status={status} lifecycle={lifecycle} variant="badge" /> : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1">
                            <span className="size-2 rounded-full" style={{ background: status === 'original' ? 'var(--signal-success)' : 'var(--text-secondary)' }} aria-hidden="true" />
                            {STATUS_LABEL[status] ?? 'Available'}
                          </span>
                        )}
                        <span className="rounded-full border px-3 py-1" style={border} data-testid="phone-card-price">
                          <span className="text-muted-foreground">Price </span>
                          {priceKnown ? (slotRow?.priceUsd == null ? '—' : <span className="font-semibold">{formatPrice(slotRow.priceUsd)}</span>) : <span className="inline-block h-3.5 w-10 animate-pulse rounded bg-muted align-middle motion-reduce:animate-none" aria-hidden="true" />}
                        </span>
                      </div>
                    </div>

                    {data?.why?.trim() && (
                      <div className="px-4 pb-3" data-testid="phone-card-why">
                        <p className="text-[length:var(--fs-xs)] text-muted-foreground">Role</p>
                        <p className="mt-1 whitespace-pre-wrap text-[length:var(--fs-md)]">{data.why}</p>
                      </div>
                    )}

                    <div className="px-4 pb-3">
                      <p className="text-[length:var(--fs-xs)] text-muted-foreground">Category</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[length:var(--fs-sm)]">
                        {parsed && [parsed.primary_category, ...parsed.additional_categories].map((c, i) => (
                          <span key={c} className={`rounded-full border px-3.5 py-1.5 ${i === 0 ? 'bg-emerald-500/15 text-emerald-400' : ''}`} style={border}>{c}</span>
                        ))}
                        <button type="button" aria-label={categoryOpen ? 'Done editing categories' : 'Edit categories'} aria-expanded={categoryOpen} onClick={() => setCategoryOpen(!categoryOpen)} className="flex size-8 items-center justify-center rounded-full border" style={border}>
                          {categoryOpen ? <Check className="size-4" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
                        </button>
                      </div>
                    </div>
                    {categoryOpen && data && (
                      <div className="px-4 pb-3">
                        <InThisDeck deckId={deckId} card={card} data={data} availableCategories={availableCategories} onSaveCategories={onSaveCategories} onGoToCopies={() => setTab('copies')} hideWhy hideHint />
                      </div>
                    )}
                  </>
                )}

                {tab !== 'overview' && data && (
                  <div className="px-4 pb-3 pt-1" data-testid={`phone-card-tab-${tab}`}>
                    {tab === 'copies' && <CopiesTab deckId={deckId} cardId={cardId} data={data} />}
                    {tab === 'printings' && <PrintingsTab deckId={deckId} cardId={cardId} data={data} onPreview={(sid) => setPreview({ id: cardId, sid })} />}
                    {tab === 'rulings' && <RulingsTab data={data} />}
                  </div>
                )}
                {!data && overviewQuery.isError && (
                  <p role="alert" className="px-4 py-3 text-[length:var(--fs-sm)] text-muted-foreground">
                    Couldn’t load this card’s details. <button type="button" className="underline" onClick={() => void overviewQuery.refetch()}>Try again</button>
                  </p>
                )}
              </>
            )}
          </div>

          <div role="tablist" aria-label="Card sections" data-testid="phone-card-tabs" className="mx-5 mb-4 mt-2 flex shrink-0 items-center justify-between rounded-full border bg-card p-1 shadow-lg" style={border}>
            {([['overview', 'Overview', null], ['printings', 'Printings', collection ? new Set(collection.printings.map((p) => p.scryfallId)).size : null], ['copies', 'Copies', collection ? collection.copies.length : null], ['rulings', 'Rulings', rulings ? rulings.length : null]] as const).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={`min-h-11 flex-1 rounded-full px-2 text-[length:var(--fs-sm)] font-medium ${tab === key ? 'bg-[#34343c] text-foreground' : 'text-muted-foreground'}`}
              >
                {label}{count != null && <span className="ml-1 text-[length:var(--fs-xs)] opacity-70">{count}</span>}
              </button>
            ))}
          </div>
          </div>
        </DialogPrimitive.Popup>
      </DialogPortal>
    </DialogPrimitive.Root>

      {card && (
        <BottomSheet open={sheet} onOpenChange={setSheet} title={name}>
          {EditInstanceDialog && <SheetRow icon={<Pencil className="size-5" />} onClick={() => { setSheet(false); setEditing(true) }}>Edit card instance</SheetRow>}
          <SheetRow icon={<Heart className="size-5" />} onClick={() => { setSheet(false); wishlist.toggle(name, deckId) }}>
            {wished ? 'Remove from wishlist' : 'Add to wishlist'}
          </SheetRow>
          {parsed?.primary_category === 'Maybeboard' ? (
            <SheetRow icon={<ArrowRightLeft className="size-5" />} onClick={() => void moveTo('Other', `Moved ${name} to deck`)}>Move to deck</SheetRow>
          ) : (
            <SheetRow icon={<ArrowRightLeft className="size-5" />} onClick={() => void moveTo('Maybeboard', `Moved ${name} to Maybeboard`)}>Move to Maybeboard</SheetRow>
          )}
          <SheetRow icon={<Trash2 className="size-5" />} danger onClick={() => { setSheet(false); setRemoving(true) }}>{L.removeFromDeck}</SheetRow>
        </BottomSheet>
      )}
      {card && (
        <RemoveCardDialog deckId={deckId} card={card} open={removing} onOpenChange={setRemoving} onRemoved={() => afterRemoved(card.id)} />
      )}
      {card && editing && EditInstanceDialog && <EditInstanceDialog card={card} deckId={deckId} onClose={() => setEditing(false)} />}
    </>
  )
}
