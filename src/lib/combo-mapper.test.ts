import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { mapSpellbookAnswer, SAVED_PER_SECTION_MAX } from './combo-mapper'
import type { SpellbookAnswer, SpellbookVariant } from './spellbook-client'

const raw = JSON.parse(readFileSync(join(__dirname, '__fixtures__', 'spellbook', 'find-my-combos-basalt-sol-ring.json'), 'utf8'))
const answer: SpellbookAnswer = { included: raw.results.included, almostIncluded: raw.results.almostIncluded }
const BASALT = '6b8cf2a0-b045-4d91-9d91-c602d40c6237'
const deck = new Set([BASALT])

describe('mapSpellbookAnswer on the recorded answer', () => {
  const m = mapSpellbookAnswer(answer, deck)

  it('reads card names from uses[].card.name (never blank) and ids from uses[].card.oracleId', () => {
    expect(m.oneAway).toHaveLength(4)
    for (const c of m.oneAway) {
      for (const card of [...c.cards, c.missing!]) {
        expect(card.name.trim()).not.toBe('')
        expect(card.oracleId).toMatch(/^[0-9a-f-]{36}$/)
      }
    }
    expect(m.oneAway[0].cards.map((c) => c.name)).toEqual(['Basalt Monolith'])
    expect(m.oneAway[0].missing?.name).toBe('Forsaken Monument')
  })

  it('sorts most popular first, not least popular first', () => {
    const pops = m.oneAway.map((c) => c.popularity!)
    expect(pops).toEqual([...pops].sort((a, b) => b - a))
    expect(pops[0]).toBeGreaterThan(pops[pops.length - 1])
    // The recorded answer is already in Spellbook's order; reversing the input must not change ours.
    const rev = mapSpellbookAnswer({ included: [], almostIncluded: [...answer.almostIncluded].reverse() }, deck)
    expect(rev.oneAway.map((c) => c.variantId)).toEqual(m.oneAway.map((c) => c.variantId))
  })

  it('states the result in plain words from produced features, not the step-by-step description', () => {
    expect(m.oneAway[0].result).toBe('Infinite colorless mana')
    expect(m.oneAway[0].produces).toEqual(['Infinite colorless mana'])
    expect(m.oneAway[0].result).not.toContain('Activate')
  })

  it('has exactly one missing card per one-away combo and keeps count, bracket tag and totals', () => {
    for (const c of m.oneAway) {
      expect(c.missing).toBeDefined()
      expect(c.cards.length + 1).toBe(c.cardCount)
    }
    expect(m.oneAway[0].bracketTag).toBe('R')
    expect(m.oneAwayTotal).toBe(4)
    expect(m.inDeck).toEqual([])
    expect(m.inDeckTotal).toBe(0)
  })

  it('splits a two-faced card into front name and backName', () => {
    const two = raw.results.almostIncludedByAddingColors.find((v: SpellbookVariant) => v.uses.some((u) => u.card.name.includes(' // ')))
    const out = mapSpellbookAnswer({ included: [], almostIncluded: [two] }, deck)
    expect(out.oneAway[0].missing).toMatchObject({ name: 'The Enigma Jewel', backName: 'Locus of Enlightenment' })
  })
})

describe('mapSpellbookAnswer rules', () => {
  const v = (id: string, popularity: number | null, names: string[]): SpellbookVariant => ({
    id,
    popularity,
    uses: names.map((n) => ({ card: { name: n, oracleId: `id-${n}` } })),
    produces: [{ feature: { name: 'Win' } }, { feature: { name: 'Infinite mana' } }],
  })

  it('puts combos with every card in the deck under inDeck, joins results with " and ", breaks ties by variant id', () => {
    const m = mapSpellbookAnswer(
      { included: [v('2-b', 5, ['A', 'B']), v('1-a', 5, ['A', 'C']), v('9-z', 50, ['B', 'C'])], almostIncluded: [] },
      new Set(['id-A', 'id-B', 'id-C']),
    )
    expect(m.inDeck.map((c) => c.variantId)).toEqual(['9-z', '1-a', '2-b'])
    expect(m.inDeck[0].result).toBe('Win and Infinite mana')
    expect(m.inDeck[0].missing).toBeUndefined()
  })

  it('skips a one-away combo that is not exactly one card short', () => {
    const m = mapSpellbookAnswer({ included: [], almostIncluded: [v('x', 1, ['A', 'B', 'C'])] }, new Set(['id-A']))
    expect(m.oneAway).toEqual([])
    expect(m.oneAwayTotal).toBe(0)
  })

  it('caps each list at 200 and keeps the true total', () => {
    const many = Array.from({ length: 250 }, (_, i) => v(`v${String(i).padStart(3, '0')}`, i, ['A']))
    const m = mapSpellbookAnswer({ included: many, almostIncluded: [] }, new Set(['id-A']))
    expect(m.inDeck).toHaveLength(SAVED_PER_SECTION_MAX)
    expect(m.inDeckTotal).toBe(250)
    expect(m.inDeck[0].popularity).toBe(249)
  })

  it('uses null popularity and sorts it last', () => {
    const m = mapSpellbookAnswer({ included: [v('a', null, ['A']), v('b', 3, ['A'])], almostIncluded: [] }, new Set(['id-A']))
    expect(m.inDeck.map((c) => c.variantId)).toEqual(['b', 'a'])
  })
})
