import { describe, expect, it } from 'vitest'
import { buildOveruse, type OveruseDeck, type OveruseSlot } from './reconcile-overuse'

const decks: OveruseDeck[] = [
  { deckId: 1, deckName: 'Blight Curse Clone', shortName: 'Clone', isActive: true },
  { deckId: 2, deckName: 'Blight Curse Original', shortName: 'Original', isActive: true },
  { deckId: 3, deckName: 'Keen Engineering', shortName: 'Keen', isActive: false },
]

function slot(o: Partial<OveruseSlot>): OveruseSlot {
  return { cardName: 'Arcane Signet', deckId: 1, scryfallId: 'id-1', copyId: null, ownershipStatus: null, quantity: 1, categories: null, ...o }
}
const proxy = (o: Partial<OveruseSlot>) => slot({ copyId: 99, ownershipStatus: 'proxy', ...o })
const real = (o: Partial<OveruseSlot>) => slot({ copyId: 10, ownershipStatus: 'original', ...o })
const owned = (n: number, name = 'Arcane Signet') => new Map([[name, n]])
const summary = (r: ReturnType<typeof buildOveruse>) => r.cards.map((c) => [c.cardName, c.shortBy, c.entries.map((e) => `${e.deckId}:${e.status}`)])

describe('buildOveruse (short in decks, D-037)', () => {
  it('marks the deck without the real copy as In use', () => {
    const r = buildOveruse([real({ deckId: 1 }), slot({ deckId: 2 })], decks, owned(1))
    expect(summary(r)).toEqual([['Arcane Signet', 1, ['2:inuse']]])
  })

  it('counts a proxy-filled slot as short, even when the original is owned', () => {
    const r = buildOveruse([real({ deckId: 1 }), proxy({ deckId: 2 })], decks, owned(1))
    expect(summary(r)).toEqual([['Arcane Signet', 1, ['2:proxy']]])
  })

  it('lists a card with no original owned as Unowned or Proxy', () => {
    const r = buildOveruse([slot({ deckId: 1 }), proxy({ deckId: 2 })], decks, owned(0))
    expect(summary(r)).toEqual([['Arcane Signet', 2, ['1:unowned', '2:proxy']]])
  })

  it('lets a spare original cover an empty slot before a proxy slot', () => {
    const r = buildOveruse([slot({ deckId: 1 }), proxy({ deckId: 2 }), proxy({ deckId: 3 })], decks, owned(1))
    expect(summary(r)).toEqual([['Arcane Signet', 2, ['3:proxy', '2:proxy']]])
  })

  it('leaves out cards that originals cover, maybeboard cards and basic lands', () => {
    const r = buildOveruse(
      [
        real({ deckId: 1 }), real({ deckId: 2 }),
        slot({ cardName: 'Sol Ring', deckId: 1, categories: '["Maybeboard"]' }),
        slot({ cardName: 'Forest', deckId: 1 }), slot({ cardName: 'Forest', deckId: 2 }),
      ],
      decks,
      owned(2)
    )
    expect(r.cards).toEqual([])
  })

  it('counts quantity and only returns decks that have something short', () => {
    const r = buildOveruse([slot({ cardName: 'Rhystic Study', deckId: 1, quantity: 2 }), real({ cardName: 'Rhystic Study', deckId: 2 })], decks, owned(1, 'Rhystic Study'))
    expect(r.cards[0]).toMatchObject({ cardName: 'Rhystic Study', shortBy: 2, originalsOwned: 1 })
    expect(r.decks.map((d) => d.deckId)).toEqual([1])
  })
})
