import { describe, it, expect } from 'vitest'
import { cardsToPick, comboSizeRows, deckView, deckViewHref } from './deck-view'

describe('deckView', () => {
  it('reads known views and falls back to cards', () => {
    expect(deckView('picklist')).toBe('picklist')
    expect(deckView('analysis')).toBe('analysis')
    expect(deckView('nope')).toBe('cards')
    expect(deckView(null)).toBe('cards')
    expect(deckViewHref(7, 'cards')).toBe('/decks/7')
    expect(deckViewHref(7, 'combos')).toBe('/decks/7?view=combos')
  })
})

describe('cardsToPick', () => {
  it('counts available, needs moving and in hand, but not unowned', () => {
    expect(cardsToPick({ progress: { resolved: 0, total: 20 }, groups: { available: 3, needsMoving: 2, unowned: 9, inHand: 1 } })).toBe(6)
  })
  it('falls back to unresolved cards, and is 0 for nothing or a bad answer', () => {
    expect(cardsToPick({ progress: { resolved: 4, total: 10 } })).toBe(6)
    expect(cardsToPick(undefined)).toBe(0)
    expect(cardsToPick({} as never)).toBe(0)
  })
})

describe('comboSizeRows', () => {
  it('groups combos by card count with 4 or more together, smallest first', () => {
    const rows = comboSizeRows([{ cardCount: 2 }, { cardCount: 2 }, { cardCount: 5 }], [{ cardCount: 3 }, { cardCount: 4 }])
    expect(rows).toEqual([
      { size: 2, inDeck: 2, oneAway: 0 },
      { size: 3, inDeck: 0, oneAway: 1 },
      { size: 4, inDeck: 1, oneAway: 1 },
    ])
  })
})
