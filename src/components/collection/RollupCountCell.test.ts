import { describe, it, expect } from 'vitest'
import { groupCopyLocations, popoverLines } from './RollupCountCell'
import type { CollectionMainDetails } from '@/lib/card-details/load-collection'

const copy = (copyId: number, extra: Record<string, unknown>) =>
  ({ copyId, isProxy: false, storage: { id: null, name: null }, assigned: null, state: 'open', ...extra }) as unknown as CollectionMainDetails['copies'][number]

const data = {
  copies: [
    copy(1, { storage: { id: 1, name: 'Trade binder' } }),
    copy(2, { assigned: { deckId: 9, deckName: 'Korvold', deckState: 'playable', deckCardsId: 5 }, state: 'in_deck' }),
    copy(3, { isProxy: true, assigned: { deckId: 9, deckName: 'Korvold', deckState: 'playable', deckCardsId: 6 }, state: 'in_deck' }),
    copy(4, { state: 'missing' }),
  ],
  waitingDecks: [{ deckId: 3, deckName: 'Prosper', deckCardsId: 1, deckState: 'brewing' }],
} as unknown as CollectionMainDetails

describe('roll up count popovers', () => {
  it('lists where owned copies are, leaving proxies and missing copies out', () => {
    expect(popoverLines('owned', data)).toEqual([{ label: 'In Korvold', count: 1 }, { label: 'Trade binder', count: 1 }])
  })
  it('lists proxies, allocated copies and waiting decks', () => {
    expect(popoverLines('proxy', data)).toEqual([{ label: 'In Korvold', count: 1 }])
    expect(popoverLines('allocated', data)).toEqual([{ label: 'In Korvold', count: 2 }])
    expect(popoverLines('short', data)).toEqual([{ label: 'Prosper', count: null }])
  })
  it('names unplaced copies', () => {
    expect(groupCopyLocations([copy(7, {})])).toEqual([{ label: 'Not stored', count: 1 }])
  })
})
