import { isBasicLand, isGenericSlot } from '@/lib/basic-lands'

interface OrderCard {
  id: number
  card_name: string
  scryfall_id?: string | null
  is_generic?: boolean | null
}

/** Basic land rows (generic, one printing, rolled up) are not stops: the list shows them as their own row kinds. */
export function isSwipeStop(card: OrderCard): boolean {
  if (isGenericSlot(card)) return false
  if (isBasicLand(card.card_name) && card.scryfall_id) return false
  return true
}

export interface SwipeOrder {
  ids: number[]
  /** Index of the first Maybeboard card, or null when there is none. */
  maybeboardFrom: number | null
}

/**
 * The cards in the order the phone list shows them: each group in turn, then the Maybeboard.
 * Same inputs as the list renders from, so the overlay and the list cannot drift apart.
 */
export function buildSwipeOrder(groups: [string, OrderCard[]][], maybeboard: OrderCard[]): SwipeOrder {
  const ids: number[] = []
  const seen = new Set<number>()
  const add = (c: OrderCard) => {
    if (!isSwipeStop(c) || seen.has(c.id)) return
    seen.add(c.id)
    ids.push(c.id)
  }
  for (const [, cards] of groups) cards.forEach(add)
  const before = ids.length
  maybeboard.forEach(add)
  return { ids, maybeboardFrom: ids.length > before ? before : null }
}

/** Where to go after removing the card at `index`: the next one, or the previous at the end; null when none is left. */
export function indexAfterRemoval(length: number, index: number): number | null {
  if (length <= 1) return null
  return index < length - 1 ? index : index - 1
}
