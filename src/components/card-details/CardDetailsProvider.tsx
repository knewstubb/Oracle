'use client'
/**
 * The card details modal is hosted above the card list because changing a category moves the card to another
 * group, which unmounts the row that opened it. Rows ask the host to open it with open(cardId, cardName).
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { StructuredCategories } from '@/lib/categoryUtils'
import type { DeckCard } from '@/components/CardGrid'
import type { CardSlotStatus, DeckCardLifecycle } from '@/lib/card-status'
import { CardDetails } from './CardDetails'
import { prefetchDeckOverview } from './useCardDetailsData'
import { PhoneCardOverlay, type EditInstanceDialogProps } from './PhoneCardOverlay'
import { useIsMobile } from '@/hooks/useIsMobile'
import type { SwipeOrder } from '@/lib/card-details/swipe-order'

interface CardDetailsApi {
  /** The name is kept so the modal can still say which card it was if the card leaves the deck. */
  open: (cardId: number, cardName: string) => void
  /** Start reading the Overview before the click (hover or focus on a card name). */
  prefetch: (cardId: number) => void
}
const CardDetailsContext = createContext<CardDetailsApi | null>(null)

/** Null outside a card list that hosts the modal (the row then keeps its old behaviour). */
export function useCardDetails(): CardDetailsApi | null {
  return useContext(CardDetailsContext)
}

export interface CardDetailsProviderProps {
  deckId: number
  /** The deck's live cards. The modal reads its card from here, so an edit shows at once. */
  cards: DeckCard[]
  statusMap: Map<number, CardSlotStatus>
  lifecycleMap: Map<number, DeckCardLifecycle>
  availableCategories: string[]
  /** The list's existing category save. Rejects when the save fails. */
  onSaveCategories: (cardId: number, categories: StructuredCategories) => Promise<unknown>
  /** The list as displayed (groups, sort, filter, then Maybeboard). The phone overlay snapshots it when it opens. */
  swipeOrder?: SwipeOrder
  /** The row's own edit-printing dialog, for the phone overlay's ⋯ sheet. */
  EditInstanceDialog?: ComponentType<EditInstanceDialogProps>
  children: ReactNode
}

export function CardDetailsProvider({ deckId, cards, statusMap, lifecycleMap, availableCategories, onSaveCategories, swipeOrder, EditInstanceDialog, children }: CardDetailsProviderProps) {
  const [opened, setOpened] = useState<{ id: number; name: string; order: SwipeOrder } | null>(null)
  const isPhone = useIsMobile(768)
  const orderRef = useRef(swipeOrder)
  useEffect(() => { orderRef.current = swipeOrder }, [swipeOrder])
  const queryClient = useQueryClient()
  const api = useMemo<CardDetailsApi>(
    () => ({ open: (id, name) => setOpened({ id, name, order: orderRef.current ?? { ids: [id], maybeboardFrom: null } }), prefetch: (id) => prefetchDeckOverview(queryClient, deckId, id) }),
    [queryClient, deckId],
  )
  const openId = opened?.id ?? null
  const card = openId == null ? undefined : cards.find((c) => c.id === openId)
  return (
    <CardDetailsContext.Provider value={api}>
      {children}
      {openId != null && isPhone && opened && (
        <PhoneCardOverlay
          deckId={deckId}
          order={opened.order.ids.includes(openId) ? opened.order.ids : [openId]}
          maybeboardFrom={opened.order.ids.includes(openId) ? opened.order.maybeboardFrom : null}
          startId={openId}
          startName={opened.name}
          cards={cards}
          statusMap={statusMap}
          lifecycleMap={lifecycleMap}
          availableCategories={availableCategories}
          onSaveCategories={onSaveCategories}
          EditInstanceDialog={EditInstanceDialog}
          onClose={() => setOpened(null)}
        />
      )}
      {openId != null && !isPhone && (
        <CardDetails
          deckId={deckId}
          cardId={openId}
          card={card}
          lastName={opened?.name ?? ''}
          status={(statusMap.get(openId) === 'generic_land' ? 'original' : statusMap.get(openId)) ?? 'available'}
          lifecycle={lifecycleMap.get(openId) ?? 'planned'}
          availableCategories={availableCategories}
          onSaveCategories={onSaveCategories}
          onClose={() => setOpened(null)}
        />
      )}
    </CardDetailsContext.Provider>
  )
}
