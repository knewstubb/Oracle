'use client'

/**
 * CardGroupSection — Unified grouped card list used by both the List view
 * (single column) and Groups view (3-column masonry). One component, one
 * set of row behaviors, two layout modes.
 *
 * Features combined from both previous implementations:
 * - Collapsible sections (from List view)
 * - Header with separator line and section title (from Groups view)
 * - Card count/quantity on left (from Groups view)
 * - Hover card preview (from List view CardRow)
 * - Kebab menu with Remove (from List view CardRow)
 * - Status chip popover (both)
 * - Category tag editor (from List view)
 * - Basic land grouping (from List view)
 * - Health bar indicators (from List view)
 */

import { useState, useCallback, useMemo, useRef, useEffect } from 'react'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { applyStatusPatch, type StatusPatch } from '@/lib/generic-status-patch'
import { Tags, MoreVertical, Trash2, GripVertical, Sparkles, Check, AlertCircle, Crown, Pencil, Info, Heart } from 'lucide-react'
import { useWishlist } from '@/hooks/useWishlist'
import { useCommanderActions } from '@/hooks/useCommanderActions'
import { actionLabel } from '@/lib/commander-card-actions'
import { toast } from 'sonner'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { CardHoverPreview, useCardHoverPreview, showCardPreview, updateCardPreviewPosition, hideCardPreview } from '@/components/CardHoverPreview'
import { PrintingPicker } from '@/components/PrintingPicker'
import { GenericArtPicker } from '@/components/GenericArtPicker'
import { StatusChipPopover } from '@/components/StatusChipPopover'
import { CardSlotBadge } from '@/components/CardSlotBadge'
import { MovedSlotNote, useMovedSlots } from '@/components/connector/MovedSlotNote'
import { CategoryTagEditor } from '@/components/CategoryTagEditor'
import { MobileCardPreview } from '@/components/MobileCardPreview'
import { useCardDetails } from '@/components/card-details/CardDetailsProvider'
import { parseCategoriesCapped, MAX_ADDITIONAL_CATEGORIES } from '@/lib/categoryUtils'
import { deckKeys, createDeckInvalidators } from '@/hooks/useDeckQueryKeys'
import { useIsMobile } from '@/hooks/useIsMobile'
import { BottomSheet, SheetRow } from '@/components/layout/BottomSheet'
import { SwipeRow } from '@/components/layout/SwipeRow'
import type { StructuredCategories } from '@/lib/categoryUtils'
import type { DeckCard } from '@/components/CardGrid'
import type { CardSlotStatus, DeckCardLifecycle } from '@/lib/card-status'
import { isBasicLand, isGenericSlot, isGenericSleeved, getBasicLandDefaultScryfallId } from '@/lib/basic-lands'
import { parseLandCount } from '@/lib/generic-land-count'
import { ManaCost } from '@/components/ManaCost'
import { formatPrice } from '@/lib/collection-printing-utils'
import { CardListSection, CARD_LIST_ROW_CLASS } from '@/components/card-list/CardListSection'
import { Switch } from '@/components/ui/switch'
import { useRollUpBasics } from '@/hooks/useRollUpBasics'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CardGroupSectionProps {
  groupName: string
  groupCards: DeckCard[]
  statusMap: Map<number, CardSlotStatus>
  lifecycleMap: Map<number, DeckCardLifecycle>
  deckId: number
  physicalCopyMap: Map<number, number | null>
  /** Available categories for the tag editor */
  availableCategories?: string[]
  /** Callback for category changes */
  onCategoryChange?: (cardId: number, categories: StructuredCategories) => void
  /** Whether the section starts collapsed */
  defaultCollapsed?: boolean
  /** Compact mode hides set name, price, and category editor (used in groups/masonry view) */
  compact?: boolean
  /** Maximum copies per card allowed by the format (null = no limit, 1 = singleton). Defaults to 1. */
  maxCopies?: number | null
  /** Selected card IDs for bulk operations */
  selectedIds?: Set<number>
  /** Callback when card selection changes */
  onSelectionChange?: (cardId: number, selected: boolean) => void
}

// ---------------------------------------------------------------------------
// CardGroupSection
// ---------------------------------------------------------------------------

export function CardGroupSection({
  groupName,
  groupCards,
  statusMap,
  lifecycleMap,
  deckId,
  physicalCopyMap,
  availableCategories = [],
  onCategoryChange,
  defaultCollapsed = false,
  compact = false,
  maxCopies = 1,
  selectedIds,
  onSelectionChange,
}: CardGroupSectionProps) {
  const count = groupCards.reduce((sum, c) => sum + (c.quantity || 1), 0)

  // Separate generic lands and group same-printing lands, other cards render individually
  const normalCards: DeckCard[] = []
  const genericLandCounts = new Map<string, { count: number; cards: DeckCard[] }>()
  // Group specific-printing basic lands by scryfall_id (same printing = one row with qty)
  const specificLandGroups = new Map<string, { count: number; cards: DeckCard[]; card: DeckCard }>()

  for (const card of groupCards) {
    if (isGenericSlot(card)) {
      // Generic land (explicit is_generic flag) — one line per basic type, never merged with a printing line
      const existing = genericLandCounts.get(card.card_name) ?? { count: 0, cards: [] }
      existing.count += card.quantity || 1
      existing.cards.push(card)
      genericLandCounts.set(card.card_name, existing)
    } else if (isBasicLand(card.card_name) && card.scryfall_id) {
      // Specific-printing land — group by scryfall_id
      const key = card.scryfall_id
      const existing = specificLandGroups.get(key) ?? { count: 0, cards: [], card }
      existing.count += card.quantity || 1
      existing.cards.push(card)
      specificLandGroups.set(key, existing)
    } else {
      // Normal card — render individually
      normalCards.push(card)
    }
  }

  const isLandGroup = groupName.toLowerCase() === 'land' || groupName.toLowerCase() === 'lands'
  const hasBasics = genericLandCounts.size > 0 || specificLandGroups.size > 0
  const [rollUpBasics, setRollUpBasics] = useRollUpBasics()
  const rolledUp = isLandGroup && rollUpBasics

  // Roll up basics: every printing (and the generic line) of one basic land name becomes one row.
  const rolledBasics = useMemo(() => {
    if (!rolledUp) return []
    const byName = new Map<string, { count: number; cards: DeckCard[]; printings: Set<string>; generic: number; sleeved: number }>()
    const add = (name: string) => {
      const row = byName.get(name) ?? { count: 0, cards: [], printings: new Set<string>(), generic: 0, sleeved: 0 }
      byName.set(name, row)
      return row
    }
    for (const [name, g] of genericLandCounts) {
      const row = add(name)
      row.count += g.count
      row.generic += g.count
      if (g.cards.every((c) => isGenericSleeved(c))) row.sleeved += g.count
      row.cards.push(...g.cards)
    }
    for (const [scryfallId, g] of specificLandGroups) {
      const row = add(g.card.card_name)
      row.count += g.count
      row.printings.add(scryfallId)
      for (const c of g.cards) {
        const status = (statusMap.get(c.id) === 'generic_land' ? 'original' : statusMap.get(c.id)) ?? 'available'
        const lifecycle = lifecycleMap.get(c.id) ?? (status === 'original' || status === 'proxy' ? 'sleeved' : 'planned')
        if (lifecycle === 'sleeved') row.sleeved += c.quantity || 1
      }
      row.cards.push(...g.cards)
    }
    return Array.from(byName.entries())
    // genericLandCounts/specificLandGroups are rebuilt from groupCards every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rolledUp, groupCards, statusMap, lifecycleMap])

  return (
    <CardListSection
      title={groupName}
      count={count}
      defaultCollapsed={defaultCollapsed}
      headerControls={isLandGroup && hasBasics ? (
        <label
          className={`flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] transition-colors ${
            rollUpBasics ? 'text-[var(--accent-primary-text)]' : 'text-[rgba(255,255,255,0.35)]'
          }`}
          title={rollUpBasics ? 'Show each printing on its own row' : 'One row per basic land name'}
        >
          <Switch size="sm" checked={rollUpBasics} onCheckedChange={setRollUpBasics} />
          Roll up basics
        </label>
      ) : undefined}
    >
          {rolledUp && rolledBasics.map(([landName, row]) => (
            <RolledUpBasicRow
              key={`basic-${landName}`}
              landName={landName}
              count={row.count}
              printings={row.printings.size}
              generic={row.generic}
              sleeved={row.sleeved}
              price={rolledUpPrice(row.cards)}
              compact={compact}
              cardIds={row.cards.map((c) => c.id)}
              scryfallId={row.cards.find((c) => c.scryfall_id)?.scryfall_id ?? null}
              selectedIds={selectedIds}
              onSelectionChange={onSelectionChange}
            />
          ))}

          {/* Generic land rows */}
          {!rolledUp && Array.from(genericLandCounts.entries()).map(([landName, { count, cards: landCards }]) => (
            <GenericLandRow
              key={`generic-${landName}`}
              landName={landName}
              count={count}
              deckId={deckId}
              cardIds={landCards.map(c => c.id)}
              cards={landCards}
              selectedIds={selectedIds}
              onSelectionChange={onSelectionChange}
            />
          ))}

          {/* Specific-printing land rows (grouped by printing) */}
          {!rolledUp && Array.from(specificLandGroups.entries()).map(([scryfallId, { count, cards: landCards, card }]) => {
            const displayName = card.set_code
              ? `${card.card_name} (${card.set_code.toUpperCase()})`
              : card.card_name
            const status = (statusMap.get(card.id) === 'generic_land' ? 'original' : statusMap.get(card.id)) ?? 'available'
            const lifecycle = lifecycleMap.get(card.id) ?? (status === 'original' || status === 'proxy' ? 'sleeved' : 'planned')
            return (
              <SpecificLandRow
                key={`land-${scryfallId}`}
                displayName={displayName}
                count={count}
                status={status}
                lifecycle={lifecycle}
                deckId={deckId}
                cardIds={landCards.map(c => c.id)}
                scryfallId={card.scryfall_id ?? null}
                selectedIds={selectedIds}
                onSelectionChange={onSelectionChange}
              />
            )
          })}

          {/* Normal card rows */}
          {normalCards.map((card) => {
            const status = (statusMap.get(card.id) === 'generic_land' ? 'original' : statusMap.get(card.id)) ?? 'available'
            const lifecycle = lifecycleMap.get(card.id) ?? (status === 'original' || status === 'proxy' ? 'sleeved' : 'planned')
            return (
              <UnifiedCardRow
                key={card.id}
                card={card}
                status={status}
                lifecycle={lifecycle}
                deckId={deckId}
                physicalCopyId={physicalCopyMap.get(card.id) ?? null}
                availableCategories={availableCategories}
                onCategoryChange={onCategoryChange}
                compact={compact}
                maxCopies={maxCopies}
                isSelected={selectedIds?.has(card.id) ?? false}
                onSelectionChange={onSelectionChange}
              />
            )
          })}
    </CardListSection>
  )
}

// ---------------------------------------------------------------------------
// UnifiedCardRow — quantity + name (hover preview) + category + status + kebab
// ---------------------------------------------------------------------------

function UnifiedCardRow({
  card,
  status,
  lifecycle,
  deckId,
  physicalCopyId,
  availableCategories,
  onCategoryChange,
  compact = false,
  maxCopies = 1,
  isSelected = false,
  onSelectionChange,
}: {
  card: DeckCard
  status: CardSlotStatus
  lifecycle: DeckCardLifecycle
  deckId: number
  physicalCopyId: number | null
  availableCategories: string[]
  onCategoryChange?: (cardId: number, categories: StructuredCategories) => void
  compact?: boolean
  maxCopies?: number | null
  isSelected?: boolean
  onSelectionChange?: (cardId: number, selected: boolean) => void
}) {
  const [popoverOpen, setPopoverOpen] = useState(false)
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [editInstanceOpen, setEditInstanceOpen] = useState(false)
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false)
  const queryClient = useQueryClient()
  const isMobile = useIsMobile()
  // Phones (under 768px): tapping a row opens a card sheet (price, actions); rows swipe for Wishlist / Remove.
  const isPhone = useIsMobile(768)
  const [sheetOpen, setSheetOpen] = useState(false)
  const cardWindow = useCardDetails()
  const movedSlot = useMovedSlots(deckId).get(card.id)
  const wishlist = useWishlist()
  const wished = wishlist.has(card.card_name)

  const { triggerProps } = useCardHoverPreview({
    scryfallId: card.scryfall_id,
    cardName: card.card_name,
  })

  const parsed = parseCategoriesCapped(card.categories)

  const { invalidateDeck } = createDeckInvalidators(queryClient)

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/decks/${deckId}/cards/${card.id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Delete failed')
      return res.json()
    },
    onMutate: async () => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ queryKey: deckKeys.detail(deckId) })
      
      // Snapshot previous value
      const previousDeck = queryClient.getQueryData(deckKeys.detail(deckId))
      
      // Optimistically remove the card
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      queryClient.setQueryData(deckKeys.detail(deckId), (old: any) => {
        if (!old) return old
        return {
          ...old,
          cards: old.cards.filter((c: DeckCard) => c.id !== card.id),
        }
      })
      
      // Show toast immediately
      toast.success(`Removed ${card.card_name}`)
      setDeleteDialogOpen(false)
      
      return { previousDeck }
    },
    onError: (_err, _vars, context) => {
      // Rollback on error
      if (context?.previousDeck) {
        queryClient.setQueryData(deckKeys.detail(deckId), context.previousDeck)
      }
      toast.error('Failed to remove card')
    },
    onSettled: () => {
      // Always refetch to sync with server
      invalidateDeck(deckId)
    },
  })

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    setContextMenuPos({ x: e.clientX, y: e.clientY })
  }

  const handleDeleteClick = () => {
    setContextMenuPos(null)
    setDeleteDialogOpen(true)
  }

  // Click or tap on the name opens the card window (hover preview stays on computer).
  // Without a card window above the list, a phone tap still opens the picture as before.
  // Hovering a name for a moment starts reading its details, so the window fills faster on the click.
  const prefetchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const schedulePrefetch = () => {
    clearTimeout(prefetchTimer.current)
    prefetchTimer.current = setTimeout(() => cardWindow?.prefetch(card.id), 120)
  }
  useEffect(() => () => clearTimeout(prefetchTimer.current), [])
  const openCardDetails = () => {
    hideCardPreview()
    if (cardWindow) cardWindow.open(card.id, card.card_name)
    else if (isMobile) setMobilePreviewOpen(true)
  }

  const rowEl = (
      <div
        role="listitem"
        className={CARD_LIST_ROW_CLASS}
        onContextMenu={handleContextMenu}
    >
      {/* Drag handle — hidden on mobile, visible on hover on desktop */}
      <GripVertical className="hidden sm:block absolute left-0.5 size-3 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-40 transition-opacity cursor-grab" aria-hidden="true" />

      {/* Checkbox — hidden on mobile for cleaner compact view */}
      <input
        type="checkbox"
        checked={isSelected}
        onChange={(e) => onSelectionChange?.(card.id, e.target.checked)}
        className="hidden sm:block size-3.5 shrink-0 rounded border-[rgba(255,255,255,0.1)] bg-transparent opacity-30 checked:opacity-100 hover:opacity-60 transition-opacity accent-[var(--accent-primary)]"
        aria-label={`Select ${card.card_name}`}
      />

      {/* Quantity */}
      <span className="w-4 shrink-0 text-right text-[length:var(--fs-xs)] text-muted-foreground">
        {card.quantity || 1}
      </span>

      {/* Card name — click or tap opens the card window; on desktop the hover preview stays */}
      <button
        type="button"
        data-testid="card-name-button"
        className="min-w-0 flex-1 truncate text-left text-[length:var(--fs-sm)] cursor-pointer hover:underline focus-visible:underline max-md:min-h-11"
        onClick={isPhone ? undefined : openCardDetails}
        {...(isMobile ? {} : triggerProps)}
        onMouseEnter={(e) => { if (!isMobile) triggerProps.onMouseEnter(e); schedulePrefetch() }}
        onMouseLeave={() => { if (!isMobile) triggerProps.onMouseLeave(); clearTimeout(prefetchTimer.current) }}
        onFocus={() => { clearTimeout(prefetchTimer.current); cardWindow?.prefetch(card.id) }}
      >
        {card.card_name}
      </button>

      {/* Set icon (with rarity colour) + set name — desktop only, hidden on mobile */}
      {!compact && (
        <span className="hidden md:inline-flex shrink-0 items-center gap-1 text-[length:var(--fs-xs)] text-muted-foreground" style={{ width: 160 }}>
          {card.set_code && (
            <>
              <i className={`ss ss-${card.set_code.toLowerCase()} ss-fw ss-${card.rarity || 'common'} ss-grad`} style={{ fontSize: '14px' }} aria-hidden="true" />
              <span className="truncate">{card.edition_name || card.set_code.toUpperCase()}</span>
            </>
          )}
        </span>
      )}

      {/* Mana cost pips — hidden on mobile for compact view */}
      <span className="hidden sm:flex shrink-0 justify-end">
        <ManaCost cost={card.mana_cost} />
      </span>

      {/* Price — hidden on mobile */}
      {compact ? (
        <span className="hidden md:inline shrink-0 text-[length:var(--fs-xs)] tabular-nums text-muted-foreground" style={{ minWidth: 36, textAlign: 'right' }}>
          {card.price_usd != null ? formatPrice(card.price_usd) : ''}
        </span>
      ) : (
        <span className="hidden md:inline shrink-0 text-[length:var(--fs-xs)] tabular-nums text-muted-foreground" style={{ width: 56, textAlign: 'right' }}>
          {formatPrice(card.price_usd ?? null)}
        </span>
      )}

      {wished && (
        <Heart className="size-3.5 shrink-0 text-[#E8C14A]" fill="#E8C14A" aria-label="On your wishlist">
          <title>On your wishlist</title>
        </Heart>
      )}

      {/* Status indicator — simple dot on mobile, full chip on desktop */}
      {isMobile ? (
        <MobileStatusDot status={status} />
      ) : (
        <StatusChipPopover
          status={status}
          lifecycle={lifecycle}
          cardName={card.card_name}
          deckId={deckId}
          deckCardsId={card.id}
          physicalCopyId={physicalCopyId}
          scryfallId={card.scryfall_id ?? null}
          variant={compact ? 'icon' : 'icon'}
          className="shrink-0"
        />
      )}

      {/* Category edit trigger — hidden on mobile and compact mode */}
      {!compact && !isMobile && onCategoryChange && (
        <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
          <PopoverTrigger
            className="inline-flex items-center justify-center size-6 rounded-[min(var(--radius-md),10px)] opacity-0 transition-opacity group-hover:opacity-100 text-muted-foreground hover:text-foreground hover:bg-white/[0.06]"
            aria-label={`Edit categories for ${card.card_name}`}
          >
            <Tags className="size-3" />
          </PopoverTrigger>
          <PopoverContent className="w-64" align="end">
            <CategoryTagEditor
              primaryCategory={parsed.primary_category}
              additionalCategories={parsed.additional_categories}
              availableCategories={availableCategories}
              onChange={(updated) => {
                onCategoryChange(card.id, updated)
                setPopoverOpen(false)
              }}
            />
          </PopoverContent>
        </Popover>
      )}

      {/* Kebab menu — hidden on phones (the card sheet has the same actions) */}
      {!isPhone && (
        <CardRowKebab
          deckCardsId={card.id}
          deckId={deckId}
          cardName={card.card_name}
          quantity={card.quantity || 1}
          maxCopies={maxCopies}
          currentCategories={card.categories}
          onCategoryChange={onCategoryChange}
          card={card}
          onEditInstance={() => setEditInstanceOpen(true)}
          onOpenDetails={cardWindow ? openCardDetails : undefined}
        />
      )}

      {/* Right-click context menu — desktop only */}
      {!isPhone && contextMenuPos && (
        <div
          className="fixed z-50 w-max whitespace-nowrap min-w-[140px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 shadow-lg"
          style={{ top: contextMenuPos.y, left: contextMenuPos.x }}
          onMouseLeave={() => setContextMenuPos(null)}
        >
          {cardWindow && (
            <button
              type="button"
              onClick={() => { setContextMenuPos(null); openCardDetails() }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] text-foreground transition-colors hover:bg-white/[0.05]"
            >
              <Info className="size-3" />
              Card details
            </button>
          )}
          <button
            type="button"
            onClick={() => { setContextMenuPos(null); setEditInstanceOpen(true) }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] text-foreground transition-colors hover:bg-white/[0.05]"
          >
            <Pencil className="size-3" />
            Edit card instance
          </button>
          <button
            type="button"
            onClick={() => { setContextMenuPos(null); wishlist.toggle(card.card_name, deckId) }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] text-foreground transition-colors hover:bg-white/[0.05]"
          >
            <Heart className="size-3" />
            {wished ? 'Remove from wishlist' : 'Add to wishlist'}
          </button>
          <button
            type="button"
            onClick={handleDeleteClick}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] transition-colors hover:bg-[rgba(226,75,74,0.1)]"
            style={{ color: 'rgba(226,75,74,0.9)' }}
          >
            <Trash2 className="size-3" />
            Remove from deck
          </button>
        </div>
      )}
    </div>
  )

  const inMaybeboard = parsed.primary_category === 'Maybeboard'
  const moveCategory = () => {
    if (!onCategoryChange) return
    onCategoryChange(card.id, { primary_category: inMaybeboard ? 'Other' : 'Maybeboard', additional_categories: [] })
    toast.success(inMaybeboard ? `Moved ${card.card_name} to deck` : `Moved ${card.card_name} to Maybeboard`)
  }
  const closeThen = (fn: () => void) => () => { setSheetOpen(false); fn() }

  return (
    <>
    {isPhone ? (
      <SwipeRow
        onTap={() => setSheetOpen(true)}
        actions={[
          { label: wished ? 'Unwish' : 'Wishlist', onAction: () => wishlist.toggle(card.card_name, deckId), tone: 'primary' },
          { label: 'Remove', onAction: () => setDeleteDialogOpen(true), tone: 'danger' },
        ]}
      >
        {rowEl}
      </SwipeRow>
    ) : rowEl}

    {isPhone && (
      <BottomSheet open={sheetOpen} onOpenChange={setSheetOpen} title={card.card_name}>
        <div data-testid="deck-card-sheet">
          <p className="mb-2 text-[length:var(--fs-sm)] text-muted-foreground">
            {card.price_usd != null ? `${formatPrice(card.price_usd)} each` : 'No price yet'}
            {(card.quantity || 1) > 1 ? ` · ×${card.quantity}` : ''}
          </p>
          {cardWindow && <SheetRow icon={<Info className="size-4" />} onClick={closeThen(openCardDetails)}>Card details</SheetRow>}
          <SheetRow icon={<Pencil className="size-4" />} onClick={closeThen(() => setEditInstanceOpen(true))}>Edit card instance</SheetRow>
          <SheetRow icon={<Heart className="size-4" />} onClick={closeThen(() => wishlist.toggle(card.card_name, deckId))}>
            {wished ? 'Remove from wishlist' : 'Add to wishlist'}
          </SheetRow>
          {onCategoryChange && (
            <SheetRow onClick={closeThen(moveCategory)}>{inMaybeboard ? 'Move to deck' : 'Move to Maybeboard'}</SheetRow>
          )}
          <SheetRow icon={<Trash2 className="size-4" />} danger onClick={closeThen(() => setDeleteDialogOpen(true))}>Remove from deck</SheetRow>
        </div>
      </BottomSheet>
    )}

    {/* Moved by Claude: planned slot stays, with the history line (CC-04b) */}
    {movedSlot && <MovedSlotNote slot={movedSlot} />}

    {/* Delete confirmation dialog */}
    <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
      <DialogContent className="sm:max-w-[400px]" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Remove card?</DialogTitle>
          <DialogDescription>
            Are you sure you want to remove <strong>{card.card_name}</strong> from this deck?
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            Cancel
          </DialogClose>
          <Button
            variant="destructive"
            onClick={() => deleteMutation.mutate()}
            disabled={deleteMutation.isPending}
          >
            {deleteMutation.isPending ? 'Removing...' : 'Remove'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    {/* Edit card instance dialog */}
    {editInstanceOpen && (
      <EditCardInstanceDialog
        card={card}
        deckId={deckId}
        onClose={() => setEditInstanceOpen(false)}
      />
    )}

    {/* Mobile card preview modal */}
    <MobileCardPreview
      cardName={card.card_name}
      scryfallId={card.scryfall_id}
      isOpen={mobilePreviewOpen}
      onClose={() => setMobilePreviewOpen(false)}
    />
    </>
  )
}

// ---------------------------------------------------------------------------
// EditCardInstanceDialog — change printing, finish, or language of a deck card
// ---------------------------------------------------------------------------

const FINISH_OPTIONS = [
  { value: 'nonfoil', label: 'Normal' },
  { value: 'foil', label: 'Foil' },
  { value: 'etched', label: 'Etched' },
]

const LANGUAGE_OPTIONS = [
  { value: 'en', label: 'English' },
  { value: 'ja', label: 'Japanese' },
  { value: 'de', label: 'German' },
  { value: 'fr', label: 'French' },
  { value: 'it', label: 'Italian' },
  { value: 'es', label: 'Spanish' },
  { value: 'pt', label: 'Portuguese' },
  { value: 'ko', label: 'Korean' },
  { value: 'ru', label: 'Russian' },
  { value: 'zhs', label: 'Chinese (Simplified)' },
  { value: 'zht', label: 'Chinese (Traditional)' },
]

function EditCardInstanceDialog({
  card,
  deckId,
  onClose,
}: {
  card: DeckCard
  deckId: number
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { invalidateDeck } = createDeckInvalidators(queryClient)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [printing, setPrinting] = useState<{ scryfallId: string; setCode: string; setName: string } | null>(null)
  const [finishEdit, setFinishEdit] = useState<string | null>(null)
  const [languageEdit, setLanguageEdit] = useState<string | null>(null)

  const currentFinish = card.finish ?? 'nonfoil'
  const currentLanguage = card.language ?? null

  const finish = finishEdit ?? currentFinish
  const language = languageEdit ?? currentLanguage ?? ''
  const finishChanged = finish !== currentFinish
  const languageChanged = currentLanguage !== null && language !== currentLanguage
  const hasChanges = printing !== null || finishChanged || languageChanged
  const languageOptions = LANGUAGE_OPTIONS.some((o) => o.value === language) || !language
    ? LANGUAGE_OPTIONS
    : [...LANGUAGE_OPTIONS, { value: language, label: language.toUpperCase() }]

  const saveMutation = useMutation({
    mutationFn: async () => {
      const body: Record<string, string> = {}
      if (printing) {
        body.scryfall_id = printing.scryfallId
        body.set_code = printing.setCode
      }
      if (finishChanged) body.finish = finish
      if (languageChanged) body.language = language
      const res = await fetch(`/api/decks/${deckId}/cards/${card.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error ?? 'Failed to update card')
      }
      return res.json()
    },
    onSuccess: () => {
      toast.success(`Updated ${card.card_name}`)
      invalidateDeck(deckId)
      onClose()
    },
    onError: (err: Error) => {
      toast.error(err.message)
    },
  })

  const selectClass =
    'h-8 w-full rounded-md border border-[var(--border-default)] bg-transparent px-2 text-[length:var(--fs-sm)] text-foreground'

  return (
    <>
      <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
        <DialogContent className="sm:max-w-[400px]" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Edit card instance</DialogTitle>
            <DialogDescription>
              Change the printing, finish, or language of <strong>{card.card_name}</strong> in this deck.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-[length:var(--fs-xs)] text-muted-foreground">Printing</span>
              <Button variant="outline" onClick={() => setPickerOpen(true)}>
                {printing
                  ? printing.setName
                  : card.edition_name || card.set_code?.toUpperCase() || 'Choose printing'}
              </Button>
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-[length:var(--fs-xs)] text-muted-foreground">Finish</span>
              <select className={selectClass} value={finish} onChange={(e) => setFinishEdit(e.target.value)}>
                {FINISH_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[length:var(--fs-xs)] text-muted-foreground">Language</span>
              <select
                className={selectClass}
                value={language}
                disabled={currentLanguage === null}
                onChange={(e) => setLanguageEdit(e.target.value)}
              >
                {currentLanguage === null && <option value="">No copy assigned</option>}
                {languageOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={!hasChanges || saveMutation.isPending}
            >
              {saveMutation.isPending ? 'Saving...' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PrintingPickerWithOwned
        open={pickerOpen}
        cardName={card.card_name}
        deckCardsId={card.id}
        deckId={deckId}
        onSelect={(p) => {
          setPrinting({ scryfallId: p.scryfallId, setCode: p.setCode, setName: p.setName })
          setPickerOpen(false)
        }}
        onClose={() => setPickerOpen(false)}
      />
    </>
  )
}

// ---------------------------------------------------------------------------
// MobileStatusDot — Simple ●/◐/○ status indicator for mobile
// ---------------------------------------------------------------------------

function MobileStatusDot({ status }: { status: CardSlotStatus }) {
  // Map status to simple dot indicator
  const config: Record<CardSlotStatus, { color: string; label: string; filled: 'full' | 'half' | 'empty' }> = {
    original: { color: 'var(--signal-success)', label: 'Original', filled: 'full' },
    proxy: { color: 'var(--signal-info)', label: 'Proxy', filled: 'full' },
    in_hand: { color: '#9D8DF1', label: 'Planned · In your hand', filled: 'half' },
    available: { color: 'var(--signal-success)', label: 'Planned · Available', filled: 'half' },
    alternate: { color: 'var(--text-secondary)', label: 'Planned · Alternate', filled: 'half' },
    claimed: { color: 'var(--signal-warning)', label: 'Planned · Claimed', filled: 'half' },
    unowned: { color: 'var(--signal-error)', label: 'Planned · Unowned', filled: 'empty' },
    generic_land: { color: 'var(--signal-success)', label: 'Land', filled: 'full' },
    failed: { color: 'var(--signal-critical)', label: "Couldn't check", filled: 'empty' },
  }

  const { color, label, filled } = config[status] ?? config.available

  return (
    <span
      className="shrink-0 flex items-center justify-center size-5"
      title={label}
      aria-label={label}
    >
      {filled === 'full' && (
        <span
          className="size-2.5 rounded-full"
          style={{ backgroundColor: color }}
        />
      )}
      {filled === 'half' && (
        <span
          className="size-2.5 rounded-full border-2"
          style={{ borderColor: color, backgroundColor: 'transparent' }}
        />
      )}
      {filled === 'empty' && (
        <span
          className="size-2.5 rounded-full border"
          style={{ borderColor: color, borderStyle: 'dashed', backgroundColor: 'transparent' }}
        />
      )}
    </span>
  )
}

// ---------------------------------------------------------------------------
// GenericLandRow — simple row for generic (untracked) basic lands
// ---------------------------------------------------------------------------

function patchStatusCounts(queryClient: QueryClient, deckId: number, patch: StatusPatch) {
  queryClient.setQueryData(deckKeys.cardStatuses(deckId), (old: { counts?: Record<string, unknown> } | undefined) =>
    applyStatusPatch(old, patch)
  )
}

export function GenericLandRow({ landName, count, deckId, cardIds, cards, selectedIds, onSelectionChange }: { 
  landName: string
  count: number
  deckId: number
  cardIds: number[]
  cards: DeckCard[]
  selectedIds?: Set<number>
  onSelectionChange?: (cardId: number, selected: boolean) => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [artOpen, setArtOpen] = useState(false)
  const queryClient = useQueryClient()

  // Optimistic values shown instantly; cleared once the server's answer has been refetched.
  const [countOverride, setCountOverride] = useState<number | null>(null)
  const [sleevedOverride, setSleevedOverride] = useState<boolean | null>(null)
  const countRef = useRef<number | null>(null)
  const versionRef = useRef(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Unsleeved wins: the line is Sleeved only if every row is.
  const serverSleeved = cards.every((c) => isGenericSleeved(c))
  const sleeved = sleevedOverride ?? serverSleeved
  const shownCount = countOverride ?? count
  const artId = cards[0]?.scryfall_id || null
  const finish = cards[0]?.requested_finish ?? null
  const pending = false

  const hoverArtId = artId || getBasicLandDefaultScryfallId(landName)
  const { triggerProps: nameHover } = useCardHoverPreview({ scryfallId: hoverArtId, cardName: landName })

  const refreshDeck = async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: deckKeys.detail(deckId), exact: true }),
      queryClient.invalidateQueries({ queryKey: deckKeys.cardStatuses(deckId), exact: true }),
      queryClient.invalidateQueries({ queryKey: deckKeys.picklist(deckId), exact: true }),
    ])
  }

  const send = async (method: 'POST' | 'PATCH', body: Record<string, unknown>, failMsg: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/decks/${deckId}/generic-basics`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cardName: landName, ...body }),
      })
      if (!res.ok) throw new Error(failMsg)
      return true
    } catch {
      toast.error(failMsg)
      return false
    }
  }

  /** Instant +/- : update the number and the deck totals now, send one request when clicks pause. */
  const changeCount = (delta: number) => {
    const from = countRef.current ?? count
    const next = Math.max(0, from + delta)
    if (next === from) return
    countRef.current = next
    setCountOverride(next)
    patchStatusCounts(queryClient, deckId, { size: next - from, generic: next - from, sleeved })
    const version = ++versionRef.current
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(async () => {
      const target = countRef.current as number
      const ok = await send('POST', { count: target }, `Couldn't change the generic ${landName} count`)
      if (ok) await refreshDeck()
      else await queryClient.invalidateQueries({ queryKey: deckKeys.cardStatuses(deckId), exact: true })
      if (versionRef.current === version) {
        countRef.current = null
        setCountOverride(null)
      }
    }, 350)
  }

  const handleRemoveAll = () => {
    setMenuOpen(false)
    changeCount(-(countRef.current ?? count))
  }

  // Inline count edit: click the number, type a new one. Enter or leaving the box saves, Escape cancels.
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const cancelledRef = useRef(false)
  const startEdit = () => {
    cancelledRef.current = false
    setDraft(String(shownCount))
    setEditing(true)
  }
  const commitEdit = () => {
    if (cancelledRef.current) return // already saved or cancelled (Enter then blur, Escape then blur)
    cancelledRef.current = true
    setEditing(false)
    const target = parseLandCount(draft)
    if (target === null) {
      toast.error(`Enter a whole number, 0 or more, for ${landName}`)
      return
    }
    changeCount(target - (countRef.current ?? count))
  }
  const cancelEdit = () => {
    cancelledRef.current = true
    setEditing(false)
  }
  const handleSleeved = async (next: boolean) => {
    setSleevedOverride(next)
    patchStatusCounts(queryClient, deckId, { unsleeveFlip: next ? 'sleeve' : 'unsleeve', amount: shownCount, name: landName })
    const ok = await send('PATCH', { sleeved: next }, `Couldn't change sleeving for ${landName}`)
    await (ok ? refreshDeck() : queryClient.invalidateQueries({ queryKey: deckKeys.cardStatuses(deckId), exact: true }))
    setSleevedOverride(null)
  }
  const handleArt = async (p: { scryfallId: string } | null) => {
    setArtOpen(false)
    if (p) {
      const ok = await send('PATCH', { scryfallId: p.scryfallId }, `Couldn't change the art for ${landName}`)
      if (ok) await refreshDeck()
    }
  }

  // Check if all cards in this group are selected
  const allSelected = cardIds.length > 0 && cardIds.every(id => selectedIds?.has(id))
  const someSelected = cardIds.some(id => selectedIds?.has(id))

  const handleSelectAll = (checked: boolean) => {
    cardIds.forEach(id => onSelectionChange?.(id, checked))
  }

  return (
    <div role="listitem" className="border-b border-[rgba(255,255,255,0.04)] last:border-b-0">
      <div className="group flex min-h-[calc(var(--card-list-row-h)-1px)] items-center gap-2 px-3 transition-colors hover:bg-white/[0.03]">
        {/* Drag handle */}
        <GripVertical className="size-3 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-40 transition-opacity cursor-grab" aria-hidden="true" />

        {/* Checkbox */}
        <input
          type="checkbox"
          checked={allSelected}
          ref={(el) => { if (el) el.indeterminate = someSelected && !allSelected }}
          onChange={(e) => handleSelectAll(e.target.checked)}
          className="size-3.5 shrink-0 rounded border-[rgba(255,255,255,0.1)] bg-transparent opacity-30 checked:opacity-100 hover:opacity-60 transition-opacity accent-[var(--accent-primary)]"
          aria-label={`Select ${landName}`}
        />

        {/* Count: same column as the other rows; click it to type a new number */}
        {editing ? (
          <input
            type="text"
            inputMode="numeric"
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={commitEdit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); commitEdit() }
              else if (e.key === 'Escape') { e.preventDefault(); cancelEdit() }
            }}
            aria-label={`Number of generic ${landName}`}
            data-testid="generic-count-input"
            className="-my-0.5 -ml-2 h-5 w-6 shrink-0 rounded border border-[var(--accent-primary)] bg-transparent px-0.5 text-right text-[length:var(--fs-xs)] tabular-nums text-foreground outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={startEdit}
            aria-label={`${shownCount} generic ${landName}. Click to change the number`}
            title="Click to change the number"
            data-testid="generic-count"
            className="w-4 shrink-0 cursor-text rounded text-right text-[length:var(--fs-xs)] tabular-nums text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"
          >
            {shownCount}
          </button>
        )}

        {/* Land name */}
        <span className="min-w-0 flex-1 truncate text-[length:var(--fs-sm)]" {...nameHover}>
          {landName} <span className="text-muted-foreground">(generic)</span>
        </span>

        {/* Visible Change art button */}
        <button
          type="button"
          onClick={() => setArtOpen(true)}
          className="shrink-0 rounded px-2 py-0.5 text-[length:var(--fs-xs)] text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground"
        >
          Change art…
        </button>

        {/* Sleeved / Unsleeved state for the whole line */}
        <button
          type="button"
          onClick={() => handleSleeved(!sleeved)}
          aria-pressed={!sleeved}
          aria-label={`${landName} generics are ${sleeved ? 'in deck' : 'planned'}. Click to mark ${sleeved ? 'planned' : 'in deck'}`}
          className="inline-flex items-center gap-1 shrink-0 rounded-full px-2 py-0.5 text-[length:var(--fs-xs)] font-medium disabled:opacity-40"
          style={sleeved
            ? { color: 'var(--signal-success)', backgroundColor: 'rgba(29, 158, 117, 0.12)' }
            : { color: 'var(--signal-warning, #EF9F27)', backgroundColor: 'rgba(239, 159, 39, 0.14)' }}
        >
          {sleeved ? 'In deck' : '◇ Planned'}
        </button>

        {/* Kebab menu with quantity picker */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            className="rounded p-1 text-[var(--text-tertiary)] opacity-0 transition-all group-hover:opacity-100 hover:bg-[rgba(255,255,255,0.05)] hover:text-[var(--text-secondary)]"
            aria-label="More actions"
          >
            <MoreVertical className="size-3.5" />
          </button>
          {menuOpen && (
            <div
              className="absolute right-0 top-7 z-20 w-max whitespace-nowrap min-w-[140px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 px-3 shadow-lg"
              onMouseLeave={() => setMenuOpen(false)}
            >
              <button
                type="button"
                onClick={() => { setMenuOpen(false); setArtOpen(true) }}
                className="flex w-full items-center gap-2 rounded px-1 py-1 text-[length:var(--fs-xs)] text-muted-foreground transition-colors hover:bg-white/[0.05] hover:text-foreground"
              >
                Change art…
              </button>
              <button
                type="button"
                onClick={handleRemoveAll}
                disabled={pending}
                className="flex w-full items-center gap-2 rounded px-1 py-1 text-[length:var(--fs-xs)] transition-colors hover:bg-[rgba(226,75,74,0.1)] disabled:opacity-40"
                style={{ color: 'rgba(226,75,74,0.8)' }}
              >
                <Trash2 className="size-3" />
                Remove all
              </button>
            </div>
          )}
        </div>
      </div>
      <GenericArtPicker
        open={artOpen}
        cardName={landName}
        currentScryfallId={artId}
        finish={finish}
        onSelect={handleArt}
        onClose={() => setArtOpen(false)}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// CardRowKebab — hover-revealed menu with Remove action
// ---------------------------------------------------------------------------

interface CardRowKebabProps {
  deckCardsId: number
  deckId: number
  cardName: string
  quantity?: number
  maxCopies?: number | null
  /** Current categories (JSON string from DeckCard) for pre-populating suggestions */
  currentCategories?: string
  /** Callback when categories are updated via suggestion */
  onCategoryChange?: (cardId: number, categories: StructuredCategories) => void
  /** The deck row, so commander actions (Add as commander / partner / background / companion, Remove as commander) can be offered. */
  card?: DeckCard
  /** Opens the edit-card-instance dialog */
  onEditInstance?: () => void
  /** Opens the card window ("Card details") */
  onOpenDetails?: () => void
}

function CardRowKebab({
  deckCardsId,
  deckId,
  cardName,
  quantity = 1,
  maxCopies = 1,
  currentCategories,
  onCategoryChange,
  card,
  onEditInstance,
  onOpenDetails,
}: CardRowKebabProps) {
  const [open, setOpen] = useState(false)
  const wishlist = useWishlist()
  const commanderActions = useCommanderActions()
  const offered = card && commanderActions ? commanderActions.actionsFor(card) : []
  const [printingPickerOpen, setPrintingPickerOpen] = useState(false)
  const [suggestionsOpen, setSuggestionsOpen] = useState(false)
  const [optimisticQty, setOptimisticQty] = useState(quantity)
  const queryClient = useQueryClient()
  const allowMultiple = maxCopies === null || maxCopies > 1

  const { invalidateDeck } = createDeckInvalidators(queryClient)

  // Parse current category to determine if card is in Maybeboard
  const parsed = parseCategoriesCapped(currentCategories)
  const isInMaybeboard = parsed.primary_category === 'Maybeboard'

  // Handle moving card between deck and maybeboard
  const handleMoveToMaybeboard = () => {
    if (onCategoryChange) {
      onCategoryChange(deckCardsId, {
        primary_category: 'Maybeboard',
        additional_categories: [],
      })
      toast.success(`Moved ${cardName} to Maybeboard`)
    }
    setOpen(false)
  }

  const handleMoveToDeck = () => {
    if (onCategoryChange) {
      // Move to "Other" as a sensible default when returning from Maybeboard
      onCategoryChange(deckCardsId, {
        primary_category: 'Other',
        additional_categories: [],
      })
      toast.success(`Moved ${cardName} to deck`)
    }
    setOpen(false)
  }

  const removeMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/decks/${deckId}/cards/${deckCardsId}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Remove failed')
      return res.json()
    },
    onMutate: async () => {
      // Cancel any outgoing refetches so they don't overwrite our optimistic update
      await queryClient.cancelQueries({ queryKey: deckKeys.detail(deckId) })

      // Snapshot the previous value
      const previousDeck = queryClient.getQueryData(deckKeys.detail(deckId))

      // Optimistically remove the card from the cache
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      queryClient.setQueryData(deckKeys.detail(deckId), (old: any) => {
        if (!old) return old
        return {
          ...old,
          cards: old.cards.filter((c: DeckCard) => c.id !== deckCardsId),
        }
      })

      // Show toast immediately for snappy feedback
      toast.success(`Removed ${cardName}`)

      // Return context with the snapshotted value
      return { previousDeck }
    },
    onError: (_err, _variables, context) => {
      // Rollback to the previous value on error
      if (context?.previousDeck) {
        queryClient.setQueryData(deckKeys.detail(deckId), context.previousDeck)
      }
      toast.error('Failed to remove card')
    },
    onSettled: () => {
      // Always refetch after error or success to ensure server state
      invalidateDeck(deckId)
    },
  })

  const addCopyMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/decks/${deckId}/cards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cardName }),
      })
      if (!res.ok) throw new Error('Failed to add copy')
      return res.json()
    },
    onSuccess: () => {
      invalidateDeck(deckId)
      toast.success(`Added copy of ${cardName}`)
    },
    onError: () => {
      setOptimisticQty(q => q - 1)
      toast.error('Failed to add copy')
    },
  })

  const removeCopyMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/decks/${deckId}/cards/${deckCardsId}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Failed to remove copy')
      return res.json()
    },
    onSuccess: () => {
      invalidateDeck(deckId)
    },
    onError: () => {
      setOptimisticQty(q => q + 1)
      toast.error('Failed to remove copy')
    },
  })

  const handleAddCopy = () => {
    if (maxCopies !== null && optimisticQty >= maxCopies) return
    setOptimisticQty(q => q + 1)
    addCopyMutation.mutate()
  }

  const handleRemoveCopy = () => {
    if (optimisticQty <= 1) return
    setOptimisticQty(q => q - 1)
    removeCopyMutation.mutate()
  }

  const handleSuggestCategory = () => {
    setOpen(false)
    setSuggestionsOpen(true)
  }

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="rounded p-1 text-[var(--text-tertiary)] opacity-0 transition-all group-hover:opacity-100 hover:bg-[rgba(255,255,255,0.05)] hover:text-[var(--text-secondary)]"
        aria-label="More actions"
        aria-expanded={open}
      >
        <MoreVertical className="size-3.5" />
      </button>
      {open && (
        <div
          className="absolute right-0 top-7 z-20 w-max whitespace-nowrap min-w-[160px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 shadow-lg"
          onMouseLeave={() => setOpen(false)}
        >
          {/* Qty adjuster — shown for non-singleton formats */}
          {allowMultiple && (
            <div className="flex items-center gap-2 px-3 py-1.5 border-b border-[var(--border-subtle)]">
              <span className="text-[length:var(--fs-xs)] text-muted-foreground">Qty:</span>
              <button
                type="button"
                onClick={handleRemoveCopy}
                disabled={optimisticQty <= 1 || removeCopyMutation.isPending}
                className="flex size-6 items-center justify-center rounded border border-[var(--border-default)] text-[length:var(--fs-sm)] text-foreground hover:bg-white/[0.05] disabled:opacity-40"
              >
                −
              </button>
              <span className="w-6 text-center text-[length:var(--fs-sm)] text-foreground tabular-nums">{optimisticQty}</span>
              <button
                type="button"
                onClick={handleAddCopy}
                disabled={(maxCopies !== null && optimisticQty >= maxCopies) || addCopyMutation.isPending}
                className="flex size-6 items-center justify-center rounded border border-[var(--border-default)] text-[length:var(--fs-sm)] text-foreground hover:bg-white/[0.05] disabled:opacity-40"
              >
                +
              </button>
            </div>
          )}
          {/* Suggest Category — only show if callback provided */}
          {onCategoryChange && (
            <button
              type="button"
              onClick={handleSuggestCategory}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] text-foreground transition-colors hover:bg-white/[0.05]"
            >
              <Sparkles className="size-3" />
              Suggest category
            </button>
          )}
          {/* Move to Maybeboard / Move to Deck — context-aware */}
          {onCategoryChange && (
            isInMaybeboard ? (
              <button
                type="button"
                onClick={handleMoveToDeck}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] text-foreground transition-colors hover:bg-white/[0.05]"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '14px' }} aria-hidden="true">arrow_back</span>
                Move to deck
              </button>
            ) : (
              <button
                type="button"
                onClick={handleMoveToMaybeboard}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] text-foreground transition-colors hover:bg-white/[0.05]"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '14px' }} aria-hidden="true">bookmark_add</span>
                Move to Maybeboard
              </button>
            )
          )}
          {offered.map((action) => (
            <button
              key={action.kind === 'add-commander' ? `add-${action.as}` : action.kind}
              type="button"
              onClick={() => { setOpen(false); void commanderActions?.run(card!, action) }}
              disabled={commanderActions?.busyId === card?.id}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] text-foreground transition-colors hover:bg-white/[0.05] disabled:opacity-40"
            >
              <Crown className="size-3" aria-hidden="true" />
              {actionLabel(action)}
            </button>
          ))}
          {onOpenDetails && (
            <button
              type="button"
              onClick={() => { setOpen(false); onOpenDetails() }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] text-foreground transition-colors hover:bg-white/[0.05]"
            >
              <Info className="size-3" />
              Card details
            </button>
          )}
          {onEditInstance && (
            <button
              type="button"
              onClick={() => { setOpen(false); onEditInstance() }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] text-foreground transition-colors hover:bg-white/[0.05]"
            >
              <Pencil className="size-3" />
              Edit card instance
            </button>
          )}
          <button
            type="button"
            onClick={() => { setOpen(false); wishlist.toggle(cardName, deckId) }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] text-foreground transition-colors hover:bg-white/[0.05]"
          >
            <Heart className="size-3" />
            {wishlist.has(cardName) ? 'Remove from wishlist' : 'Add to wishlist'}
          </button>
          <button
            type="button"
            onClick={() => { setPrintingPickerOpen(true); setOpen(false) }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] text-foreground transition-colors hover:bg-white/[0.05]"
          >
            <span className="material-symbols-outlined" style={{ fontSize: '14px' }} aria-hidden="true">swap_horiz</span>
            Change printing
          </button>
          <button
            type="button"
            onClick={() => { removeMutation.mutate(); setOpen(false) }}
            disabled={removeMutation.isPending}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] transition-colors hover:bg-[rgba(226,75,74,0.1)] disabled:opacity-40"
            style={{ color: 'rgba(226,75,74,0.8)' }}
          >
            <Trash2 className="size-3" />
            Remove{allowMultiple ? ' all' : ''}
          </button>
        </div>
      )}

      {/* Category Suggestions Dialog */}
      <CategorySuggestionsDialog
        key={`${cardName}-${suggestionsOpen ? 'open' : 'closed'}`}
        open={suggestionsOpen}
        cardName={cardName}
        deckCardsId={deckCardsId}
        deckId={deckId}
        currentCategories={currentCategories}
        onApply={(categories) => {
          if (onCategoryChange) {
            onCategoryChange(deckCardsId, categories)
          }
          setSuggestionsOpen(false)
        }}
        onClose={() => setSuggestionsOpen(false)}
      />

      {/* Printing Picker Modal */}
      <PrintingPickerWithOwned
        open={printingPickerOpen}
        cardName={cardName}
        deckCardsId={deckCardsId}
        deckId={deckId}
        onSelect={async (printing) => {
          const res = await fetch('/api/cards/update-printing', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              target: 'deck_card',
              targetId: deckCardsId,
              scryfallId: printing.scryfallId,
              setCode: printing.setCode,
              collectorNumber: printing.collectorNumber,
            }),
          })
          if (res.ok) {
            toast.success(`Changed to ${printing.setName} printing`)
            invalidateDeck(deckId)
          } else {
            toast.error('Failed to change printing')
          }
          setPrintingPickerOpen(false)
        }}
        onClose={() => setPrintingPickerOpen(false)}
      />
    </div>
  )
}


// ---------------------------------------------------------------------------
// PrintingPickerWithOwned — wraps PrintingPicker with owned-printings query
// ---------------------------------------------------------------------------

function PrintingPickerWithOwned({
  open,
  cardName,
  deckCardsId,
  deckId,
  onSelect,
  onClose,
}: {
  open: boolean
  cardName: string
  deckCardsId: number
  deckId: number
  onSelect: (printing: { scryfallId: string; setCode: string; collectorNumber: string; setName: string }) => void
  onClose: () => void
}) {
  const { data: ownedData } = useQuery<{ printingIds: string[]; printings?: Array<{ scryfallPrintingId: string; location: string }> }>({
    queryKey: ['owned-printings', cardName],
    queryFn: () => fetch(`/api/cards/owned-printings?cardName=${encodeURIComponent(cardName)}`).then(r => r.json()),
    enabled: open,
    staleTime: 60 * 1000,
  })

  const ownedSet = useMemo(() => new Set(ownedData?.printingIds ?? []), [ownedData])
  const ownedLocations = useMemo(() => {
    const map = new Map<string, string>()
    for (const p of ownedData?.printings ?? []) {
      map.set(p.scryfallPrintingId, p.location)
    }
    return map
  }, [ownedData])

  return (
    <PrintingPicker
      open={open}
      cardName={cardName}
      ownedPrintingIds={ownedSet}
      ownedLocations={ownedLocations}
      onSelect={onSelect}
      onClose={onClose}
    />
  )
}

// ---------------------------------------------------------------------------
// RolledUpBasicRow — one row per basic land name when "Roll up basics" is on (read-only summary)
// ---------------------------------------------------------------------------

function RolledUpBasicRow({
  landName,
  count,
  printings,
  generic,
  sleeved,
  price,
  compact = false,
  cardIds,
  scryfallId,
  selectedIds,
  onSelectionChange,
}: {
  landName: string
  count: number
  printings: number
  generic: number
  sleeved: number
  price: number | null
  compact?: boolean
  cardIds: number[]
  scryfallId: string | null
  selectedIds?: Set<number>
  onSelectionChange?: (cardId: number, selected: boolean) => void
}) {
  const { triggerProps: hover } = useCardHoverPreview({
    scryfallId: scryfallId || getBasicLandDefaultScryfallId(landName),
    cardName: landName,
  })
  const allSelected = cardIds.length > 0 && cardIds.every((id) => selectedIds?.has(id))
  const someSelected = cardIds.some((id) => selectedIds?.has(id))
  const detail = [
    printings > 0 ? `${printings} printing${printings === 1 ? '' : 's'}` : null,
    generic > 0 ? `${generic} generic` : null,
  ].filter(Boolean).join(' · ')

  return (
    <div role="listitem" data-testid="rolled-up-basic" className={CARD_LIST_ROW_CLASS}>
      <input
        type="checkbox"
        checked={allSelected}
        ref={(el) => { if (el) el.indeterminate = someSelected && !allSelected }}
        onChange={(e) => cardIds.forEach((id) => onSelectionChange?.(id, e.target.checked))}
        className="size-3.5 shrink-0 rounded border-[rgba(255,255,255,0.1)] bg-transparent opacity-30 checked:opacity-100 hover:opacity-60 transition-opacity accent-[var(--accent-primary)]"
        aria-label={`Select all ${landName}`}
      />
      <span className="w-4 shrink-0 text-right text-[length:var(--fs-xs)] text-muted-foreground tabular-nums">{count}</span>
      <span className="min-w-0 flex-1 truncate text-[length:var(--fs-sm)]" title={`${detail}. Turn off Roll up basics to change these.`} {...hover}>{landName}</span>
      {/* Same price column as other rows: total value of every rolled-up copy */}
      {compact ? (
        <span data-testid="rolled-up-price" className="hidden md:inline shrink-0 text-[length:var(--fs-xs)] tabular-nums text-muted-foreground" style={{ minWidth: 36, textAlign: 'right' }}>
          {price != null ? formatPrice(price) : ''}
        </span>
      ) : (
        <span data-testid="rolled-up-price" className="hidden md:inline shrink-0 text-[length:var(--fs-xs)] tabular-nums text-muted-foreground" style={{ width: 56, textAlign: 'right' }}>
          {formatPrice(price)}
        </span>
      )}
      <RolledUpSleevedBadge sleeved={Math.min(sleeved, count)} total={count} />
      {/* Keeps the status icon in line with rows that have an actions button here */}
      <span aria-hidden="true" className="hidden sm:block w-[22px] shrink-0" />
    </div>
  )
}

/** Total value of rolled-up copies (price x quantity); null when none has a price. */
export function rolledUpPrice(cards: { price_usd?: number | null; quantity?: number | null }[]): number | null {
  let total: number | null = null
  for (const c of cards) {
    if (c.price_usd == null) continue
    total = (total ?? 0) + c.price_usd * (c.quantity || 1)
  }
  return total
}

/** Sleeved state for a rolled-up basic: all, none, or some of the copies. */
export function RolledUpSleevedBadge({ sleeved, total }: { sleeved: number; total: number }) {
  const state = sleeved >= total ? 'all' : sleeved === 0 ? 'none' : 'partial'
  const label = state === 'all' ? `All ${total} sleeved` : state === 'none' ? 'None sleeved (planned)' : `${sleeved} of ${total} sleeved`
  const color = state === 'all' ? 'var(--signal-success)' : 'var(--signal-warning, #EF9F27)'
  return (
    <span
      data-testid="rolled-up-sleeved"
      data-state={state}
      role="img"
      title={label}
      aria-label={label}
      className="grid size-[18px] shrink-0 place-items-center rounded-full"
      style={{
        border: `0.5px solid ${color}`,
        background: state === 'all' ? color : state === 'partial' ? `linear-gradient(90deg, ${color} 50%, #1a1a1a 50%)` : '#1a1a1a',
      }}
    >
      {state === 'all' && (
        <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: 12, lineHeight: '12px', color: '#1a1a1a', fontVariationSettings: "'FILL' 0, 'wght' 500, 'opsz' 24" }}>
          check
        </span>
      )}
      {state === 'none' && <span aria-hidden="true" className="text-[9px] leading-none" style={{ color }}>◇</span>}
    </span>
  )
}

// ---------------------------------------------------------------------------
// SpecificLandRow — grouped row for same-printing basic lands with status + qty
// ---------------------------------------------------------------------------

function SpecificLandRow({
  displayName,
  count,
  status,
  lifecycle,
  deckId,
  cardIds,
  scryfallId,
  selectedIds,
  onSelectionChange,
}: {
  displayName: string
  count: number
  status: CardSlotStatus
  lifecycle: DeckCardLifecycle
  deckId: number
  cardIds: number[]
  scryfallId: string | null
  selectedIds?: Set<number>
  onSelectionChange?: (cardId: number, selected: boolean) => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const wishlist = useWishlist()
  const queryClient = useQueryClient()
  const { triggerProps: specificHover } = useCardHoverPreview({ scryfallId, cardName: displayName })

  // Check if all cards in this group are selected
  const allSelected = cardIds.length > 0 && cardIds.every(id => selectedIds?.has(id))
  const someSelected = cardIds.some(id => selectedIds?.has(id))

  const handleSelectAll = (checked: boolean) => {
    cardIds.forEach(id => onSelectionChange?.(id, checked))
  }

  const updateQtyMutation = useMutation({
    mutationFn: async (newQty: number) => {
      if (newQty > cardIds.length) {
        // Can't add more of a specific printing from here — user should use Add Card
        throw new Error('Use "Add card" to add more copies of this printing')
      } else if (newQty < cardIds.length) {
        const toRemove = cardIds.slice(newQty)
        for (const id of toRemove) {
          const res = await fetch(`/api/decks/${deckId}/cards/${id}`, { method: 'DELETE' })
          if (!res.ok) throw new Error('Failed to remove')
        }
      }
    },
    onSuccess: (_data, newQty) => {
      queryClient.invalidateQueries({ queryKey: ['decks', String(deckId)] })
      queryClient.invalidateQueries({ queryKey: ['decks', deckId] })
      queryClient.invalidateQueries({ queryKey: ['decks', String(deckId), 'card-statuses'] })
      queryClient.invalidateQueries({ queryKey: ['decks', deckId, 'card-statuses'] })
      queryClient.invalidateQueries({ queryKey: ['decks', String(deckId), 'health'] })
      queryClient.invalidateQueries({ queryKey: ['decks', deckId, 'health'] })
      queryClient.invalidateQueries({ queryKey: ['picklist', deckId] })
      queryClient.invalidateQueries({ queryKey: ['picklist', String(deckId)] })
      toast.success(`Updated to ${newQty} copies`)
      setMenuOpen(false)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <div role="listitem" className="border-b border-[rgba(255,255,255,0.04)] last:border-b-0">
      <div className="group flex min-h-[calc(var(--card-list-row-h)-1px)] items-center gap-2 px-3 transition-colors hover:bg-white/[0.03]">
        <GripVertical className="size-3 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-40 transition-opacity cursor-grab" aria-hidden="true" />
        <input 
          type="checkbox" 
          checked={allSelected}
          ref={(el) => { if (el) el.indeterminate = someSelected && !allSelected }}
          onChange={(e) => handleSelectAll(e.target.checked)}
          className="size-3.5 shrink-0 rounded border-[rgba(255,255,255,0.1)] bg-transparent opacity-30 checked:opacity-100 hover:opacity-60 transition-opacity accent-[var(--accent-primary)]" 
          aria-label={`Select ${displayName}`} 
        />

        <span className="w-4 shrink-0 text-right text-[length:var(--fs-xs)] text-muted-foreground">{count}</span>
        <span className="min-w-0 flex-1 truncate text-[length:var(--fs-sm)]" {...specificHover}>{displayName}</span>

        {wishlist.has(displayName) && (
          <Heart className="size-3.5 shrink-0 text-[#E8C14A]" fill="#E8C14A" aria-label="On your wishlist">
            <title>On your wishlist</title>
          </Heart>
        )}

        {/* Status chip */}
        <CardSlotBadge status={status} lifecycle={lifecycle} variant="icon" />

        {/* Kebab menu */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            className="rounded p-1 text-[var(--text-tertiary)] opacity-0 transition-all group-hover:opacity-100 hover:bg-[rgba(255,255,255,0.05)] hover:text-[var(--text-secondary)]"
            aria-label="More actions"
          >
            <MoreVertical className="size-3.5" />
          </button>
          {menuOpen && (
            <div
              className="absolute right-0 top-7 z-20 w-max whitespace-nowrap min-w-[140px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 px-3 shadow-lg"
              onMouseLeave={() => setMenuOpen(false)}
            >
              <div className="flex items-center gap-2 mb-2">
                <span className="text-[length:var(--fs-xs)] text-muted-foreground">Qty:</span>
                <button
                  type="button"
                  onClick={() => { if (count > 1) updateQtyMutation.mutate(count - 1) }}
                  disabled={count <= 1 || updateQtyMutation.isPending}
                  className="flex size-6 items-center justify-center rounded border border-[var(--border-default)] text-[length:var(--fs-sm)] text-foreground hover:bg-white/[0.05] disabled:opacity-40"
                >
                  −
                </button>
                <span className="w-6 text-center text-[length:var(--fs-sm)] text-foreground tabular-nums">{count}</span>
                <button
                  type="button"
                  disabled={true}
                  className="flex size-6 items-center justify-center rounded border border-[var(--border-default)] text-[length:var(--fs-sm)] text-foreground opacity-40"
                  title="Use Add Card to add more copies"
                >
                  +
                </button>
              </div>
              <button
                type="button"
                onClick={() => { setMenuOpen(false); wishlist.toggle(displayName, deckId) }}
                className="mb-1 flex w-full items-center gap-2 rounded px-1 py-1 text-[length:var(--fs-xs)] text-foreground transition-colors hover:bg-white/[0.05]"
              >
                <Heart className="size-3" />
                {wishlist.has(displayName) ? 'Remove from wishlist' : 'Add to wishlist'}
              </button>
              <button
                type="button"
                onClick={() => updateQtyMutation.mutate(0)}
                disabled={updateQtyMutation.isPending}
                className="flex w-full items-center gap-2 rounded px-1 py-1 text-[length:var(--fs-xs)] transition-colors hover:bg-[rgba(226,75,74,0.1)] disabled:opacity-40"
                style={{ color: 'rgba(226,75,74,0.8)' }}
              >
                <Trash2 className="size-3" />
                Remove all
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// CategorySuggestionsDialog — fetches and displays category suggestions
// ---------------------------------------------------------------------------

interface CategorySuggestion {
  category: string
  confidence: 'high' | 'medium' | 'low'
  source: 'tag' | 'archetype' | 'theme'
  sourceValue: string
}

interface CategorySuggestionsDialogProps {
  open: boolean
  cardName: string
  deckCardsId: number
  deckId: number
  currentCategories?: string
  onApply: (categories: StructuredCategories) => void
  onClose: () => void
}

function CategorySuggestionsDialog({
  open,
  cardName,
  deckCardsId,
  deckId,
  currentCategories,
  onApply,
  onClose,
}: CategorySuggestionsDialogProps) {
  const [selectedPrimary, setSelectedPrimary] = useState<string | null>(null)
  const [selectedSecondary, setSelectedSecondary] = useState<string[]>([])

  // Parse current categories to show what's already set
  const parsed = useMemo(() => parseCategoriesCapped(currentCategories || '[]'), [currentCategories])

  // Fetch suggestions from API
  const { data, isLoading, error } = useQuery<{
    cardName: string
    suggestions: CategorySuggestion[]
    tags: string[]
  }>({
    queryKey: ['category-suggestions', cardName],
    queryFn: async () => {
      const res = await fetch(`/api/cards/suggest-categories?cardName=${encodeURIComponent(cardName)}`)
      if (!res.ok) throw new Error('Failed to fetch suggestions')
      return res.json()
    },
    enabled: open,
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
  })

  // Default primary category from the highest-confidence suggestion. Held as a
  // derived value rather than state so no setState is needed when data arrives.
  const defaultPrimary = open && data?.suggestions
    ? (data.suggestions.find(s => s.confidence === 'high')?.category ?? data.suggestions[0]?.category ?? null)
    : null
  const activePrimary = selectedPrimary ?? defaultPrimary

  const handleApply = () => {
    if (!activePrimary) return
    onApply({
      primary_category: activePrimary,
      additional_categories: selectedSecondary.slice(0, MAX_ADDITIONAL_CATEGORIES), // 5 in all
    })
  }

  const toggleSecondary = (category: string) => {
    if (category === activePrimary) return // Can't add primary as secondary
    setSelectedSecondary(prev => {
      if (prev.includes(category)) {
        return prev.filter(c => c !== category)
      }
      if (prev.length >= MAX_ADDITIONAL_CATEGORIES) {
        return [...prev.slice(1), category] // Replace oldest
      }
      return [...prev, category]
    })
  }

  const confidenceColors = {
    high: 'text-emerald-500 bg-emerald-500/10',
    medium: 'text-amber-500 bg-amber-500/10',
    low: 'text-muted-foreground bg-white/5',
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-[400px]" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-amber-400" />
            Category Suggestions
          </DialogTitle>
          <DialogDescription>
            Suggestions for <strong>{cardName}</strong> based on Scryfall tags.
            {parsed.primary_category && (
              <span className="block mt-1 text-muted-foreground">
                Current: {parsed.primary_category}
                {parsed.additional_categories.length > 0 && ` + ${parsed.additional_categories.join(', ')}`}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          {isLoading && (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
              <span className="animate-pulse">Loading suggestions...</span>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 py-4 text-amber-500">
              <AlertCircle className="size-4" />
              <span>No tags found for this card</span>
            </div>
          )}

          {data && data.suggestions.length === 0 && (
            <div className="flex items-center gap-2 py-4 text-muted-foreground">
              <AlertCircle className="size-4" />
              <span>No category suggestions available</span>
            </div>
          )}

          {data && data.suggestions.length > 0 && (
            <div className="space-y-3">
              {/* Primary category selection */}
              <div>
                <label className="text-[length:var(--fs-xs)] font-medium text-muted-foreground uppercase tracking-wide">
                  Primary Category
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {data.suggestions.slice(0, 6).map((suggestion) => (
                    <button
                      key={suggestion.category}
                      type="button"
                      onClick={() => {
                        setSelectedPrimary(suggestion.category)
                        // Remove from secondary if it was there
                        setSelectedSecondary(prev => prev.filter(c => c !== suggestion.category))
                      }}
                      className={`
                        inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[length:var(--fs-xs)] font-medium
                        transition-all border
                        ${activePrimary === suggestion.category
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 text-[var(--accent-primary-text)]'
                          : 'border-[var(--border-default)] hover:border-[var(--border-subtle)] hover:bg-white/5'
                        }
                      `}
                    >
                      {activePrimary === suggestion.category && <Check className="size-3" />}
                      {suggestion.category}
                      <span className={`ml-1 rounded px-1 py-0.5 text-[10px] ${confidenceColors[suggestion.confidence]}`}>
                        {suggestion.confidence}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Secondary categories */}
              {data.suggestions.length > 1 && (
                <div>
                  <label className="text-[length:var(--fs-xs)] font-medium text-muted-foreground uppercase tracking-wide">
                    Secondary (up to 2)
                  </label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {data.suggestions
                      .filter(s => s.category !== activePrimary)
                      .slice(0, 8)
                      .map((suggestion) => (
                        <button
                          key={suggestion.category}
                          type="button"
                          onClick={() => toggleSecondary(suggestion.category)}
                          className={`
                            inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[length:var(--fs-xs)] font-medium
                            transition-all border
                            ${selectedSecondary.includes(suggestion.category)
                              ? 'border-[var(--accent-secondary)] bg-[var(--accent-secondary)]/10 text-[var(--accent-secondary)]'
                              : 'border-[var(--border-default)] hover:border-[var(--border-subtle)] hover:bg-white/5'
                            }
                          `}
                        >
                          {selectedSecondary.includes(suggestion.category) && <Check className="size-3" />}
                          {suggestion.category}
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {/* Source tags for context */}
              {data.tags.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-subtle)]">
                  <label className="text-[length:var(--fs-xs)] text-muted-foreground">
                    Based on tags: {data.tags.slice(0, 5).join(', ')}
                    {data.tags.length > 5 && ` +${data.tags.length - 5} more`}
                  </label>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            Cancel
          </DialogClose>
          <Button
            onClick={handleApply}
            disabled={!activePrimary || isLoading}
          >
            Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
