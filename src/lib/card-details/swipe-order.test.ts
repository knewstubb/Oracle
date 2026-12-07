import { describe, it, expect } from 'vitest'
import { buildSwipeOrder, indexAfterRemoval, isSwipeStop } from './swipe-order'

const c = (id: number, card_name: string, extra: Record<string, unknown> = {}) => ({ id, card_name, ...extra })

describe('buildSwipeOrder', () => {
  it('follows the groups as displayed, then the Maybeboard', () => {
    const order = buildSwipeOrder(
      [['Ramp', [c(3, 'Sol Ring'), c(1, 'Arcane Signet')]], ['Draw', [c(2, 'Rhystic Study')]]],
      [c(9, 'Mana Crypt'), c(8, 'Mox Diamond')],
    )
    expect(order.ids).toEqual([3, 1, 2, 9, 8])
    expect(order.maybeboardFrom).toBe(3)
  })

  it('skips basic land rows but keeps non-basic lands', () => {
    const order = buildSwipeOrder(
      [['Lands', [
        c(1, 'Command Tower'),
        c(2, 'Island', { scryfall_id: 'x' }),
        c(3, 'Island', { is_generic: true }),
        c(4, 'Reliquary Tower'),
      ]]],
      [],
    )
    expect(order.ids).toEqual([1, 4])
    expect(order.maybeboardFrom).toBeNull()
  })

  it('includes cards in folded groups (order does not depend on folding) and never repeats an id', () => {
    const order = buildSwipeOrder([['A', [c(1, 'One')]], ['B', [c(1, 'One'), c(2, 'Two')]]], [])
    expect(order.ids).toEqual([1, 2])
  })

  it('has no Maybeboard marker when the Maybeboard only holds basic land rows', () => {
    const order = buildSwipeOrder([['A', [c(1, 'One')]]], [c(5, 'Forest', { scryfall_id: 'y' })])
    expect(order).toEqual({ ids: [1], maybeboardFrom: null })
  })
})

describe('isSwipeStop', () => {
  it('treats a basic land name without a printing as a normal row', () => {
    expect(isSwipeStop(c(1, 'Forest'))).toBe(true)
  })
})

describe('indexAfterRemoval (end stops)', () => {
  it('moves to the next card, or the previous at the end, or closes when none is left', () => {
    expect(indexAfterRemoval(5, 2)).toBe(2)
    expect(indexAfterRemoval(5, 4)).toBe(3)
    expect(indexAfterRemoval(1, 0)).toBeNull()
  })
})
