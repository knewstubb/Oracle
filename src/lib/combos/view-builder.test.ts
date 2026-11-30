import { describe, it, expect } from 'vitest'
import { fakeDb } from './test-db'
import { loadDeckSnapshot } from './deck-snapshot'
import { buildDeckCombosView } from './view-builder'
import type { SavedCombo, SavedComboCheck } from '../../../docs/oracle/contracts/combos-and-edhrec-scores.types'
const U = 'user-1'
const OTHER = 'user-2'
const O = (n: string) => `oracle-${n}`
const ref = (n: string) => ({ oracleId: O(n), name: n })
function combo(id: string, have: string[], missing: string | null, popularity: number | null): SavedCombo {
  return { variantId: id, result: `Result ${id}`, produces: [`Result ${id}`], popularity, bracketTag: null, cardCount: have.length + (missing ? 1 : 0), cards: have.map(ref), ...(missing ? { missing: ref(missing) } : {}) }
}
function slot(id: number, name: string, over: Record<string, unknown> = {}) {
  return { id, deck_id: 1, user_id: U, card_name: name, quantity: 1, categories: '["Ramp"]', copy_id: null, ownership_status: null, scryfall_id: `sf-${name}`, is_generic: false, is_commander: false, command_zone_role: null, ...over }
}
function world(extra: { slots?: Record<string, unknown>[]; copies?: Record<string, unknown>[]; cards?: Record<string, unknown>[]; holds?: Record<string, unknown>[] } = {}) {
  const names = ['Sol Ring', 'Basalt', 'Mana Crypt', 'Dockside', 'Thassa', 'Isochron', 'Reveillark', 'Kiki', 'Zealous']
  return {
    decks: [{ id: 1, user_id: U, name: 'Prosper' }, { id: 2, user_id: U, name: 'Korvold' }, { id: 9, user_id: OTHER, name: 'Theirs' }],
    ref_printings: names.map((n) => ({ scryfall_id: `sf-${n}`, oracle_id: O(n) })),
    deck_cards: [
      slot(1, 'Sol Ring', { copy_id: 11, ownership_status: 'original' }),
      slot(2, 'Basalt', { copy_id: 12, ownership_status: 'proxy' }),
      slot(3, 'Thassa'), // Planned: no copy
      ...(extra.slots ?? []),
      ...(extra.holds ?? []),
    ],
    user_cards: extra.cards ?? [],
    user_copies: extra.copies ?? [],
  }
}
const saved = (fingerprint: string, inDeck: SavedCombo[], oneAway: SavedCombo[]): SavedComboCheck => ({ deckId: 1, deckFingerprint: fingerprint, shapeVersion: 1, checkedAt: '2026-11-20T10:00:00.000Z', inDeck, oneAway, inDeckTotal: inDeck.length, oneAwayTotal: oneAway.length })
async function view(tables: ReturnType<typeof world>, s: (fp: string) => SavedComboCheck | null, opts: { failTables?: string[] } = {}) {
  const client = fakeDb(tables as never, opts)
  const snapshot = await loadDeckSnapshot(fakeDb(tables as never), U, 1)
  return { v: await buildDeckCombosView({ client, userId: U, snapshot, saved: s(snapshot.fingerprint!) }), snapshot }
}
describe('buildDeckCombosView', () => {
  it('shows status none when nothing is saved', async () => {
    const { v } = await view(world(), () => null)
    expect(v.status).toBe('none')
    expect(v.checkedAt).toBeNull()
    expect(v.inDeck.items).toEqual([])
  })
  it('gives every card in the deck a status: original, proxy, or planned (no copy). A Planned card counts as in the deck', async () => {
    const { v } = await view(world(), (fp) => saved(fp, [combo('a', ['Sol Ring', 'Basalt', 'Thassa'], null, 5)], []))
    expect(v.status).toBe('fresh')
    expect(v.inDeck.items).toHaveLength(1)
    expect(v.inDeck.items[0].cards.map((c) => [c.name, c.status])).toEqual([['Sol Ring', 'original'], ['Basalt', 'proxy'], ['Thassa', 'planned']])
  })
  it('reads ownership fresh per missing card: open, proxy, claimed (with the deck name), unowned', async () => {
    const tables = world({
      cards: [{ id: 1, user_id: U, oracle_id: O('Mana Crypt') }, { id: 2, user_id: U, oracle_id: O('Dockside') }, { id: 3, user_id: U, oracle_id: O('Isochron') }],
      copies: [
        { id: 21, user_id: U, card_id: 1, is_proxy: false, missing: false, in_hand: false },
        { id: 22, user_id: U, card_id: 2, is_proxy: true, missing: false, in_hand: false },
        { id: 23, user_id: U, card_id: 3, is_proxy: false, missing: false, in_hand: false },
      ],
      holds: [{ id: 50, deck_id: 2, user_id: U, card_name: 'Isochron', copy_id: 23, scryfall_id: null, categories: '["Ramp"]' }],
    })
    const { v } = await view(tables, (fp) =>
      saved(fp, [], [combo('o', ['Sol Ring'], 'Mana Crypt', 9), combo('p', ['Sol Ring'], 'Dockside', 8), combo('c', ['Sol Ring'], 'Isochron', 7), combo('u', ['Sol Ring'], 'Reveillark', 6)]),
    )
    const by = Object.fromEntries(v.oneAway.items.map((i) => [i.missing.name, i.missing]))
    expect(by['Mana Crypt'].ownership).toBe('open')
    expect(by['Dockside'].ownership).toBe('proxy')
    expect(by['Isochron']).toMatchObject({ ownership: 'claimed', claimedByDeckName: 'Korvold' })
    expect(by['Reveillark'].ownership).toBe('unowned')
    expect(v.oneAway.items.map((i) => i.variantId)).toEqual(['o', 'p', 'c', 'u']) // most played first, one list
  })
  it('never counts another user\'s copies, and a copy marked Missing or In your hand is not free', async () => {
    const tables = world({
      cards: [{ id: 1, user_id: OTHER, oracle_id: O('Mana Crypt') }, { id: 2, user_id: U, oracle_id: O('Dockside') }],
      copies: [
        { id: 21, user_id: OTHER, card_id: 1, is_proxy: false, missing: false, in_hand: false },
        { id: 22, user_id: U, card_id: 2, is_proxy: false, missing: true, in_hand: false },
      ],
    })
    const { v } = await view(tables, (fp) => saved(fp, [], [combo('o', ['Sol Ring'], 'Mana Crypt', 2), combo('p', ['Sol Ring'], 'Dockside', 1)]))
    expect(v.oneAway.items.map((i) => i.missing.ownership)).toEqual(['unowned', 'unowned'])
  })
  it('a failed ownership read is unknown, never unowned', async () => {
    const { v } = await view(world(), (fp) => saved(fp, [], [combo('o', ['Sol Ring'], 'Mana Crypt', 2)]), { failTables: [] })
    // Reading with a failing table (separate client so the deck itself still loads):
    const tables = world()
    const snapshot = await loadDeckSnapshot(fakeDb(tables as never), U, 1)
    const broken = await buildDeckCombosView({ client: fakeDb(tables as never, { failTables: ['user_cards'] }), userId: U, snapshot, saved: saved(snapshot.fingerprint!, [], [combo('o', ['Sol Ring'], 'Mana Crypt', 2)]) })
    expect(broken.ownershipUnavailable).toBe(true)
    expect(broken.oneAway.items[0].missing.ownership).toBe('unknown')
    expect(v.ownershipUnavailable).toBe(false)
  })
  it('flags a missing card on this deck\'s Maybeboard and does not count it as in the deck', async () => {
    const tables = world({
      slots: [slot(7, 'Mana Crypt', { categories: '["Maybeboard"]' })],
      cards: [{ id: 1, user_id: U, oracle_id: O('Mana Crypt') }],
      copies: [{ id: 21, user_id: U, card_id: 1, is_proxy: false, missing: false, in_hand: false }],
    })
    const { v, snapshot } = await view(tables, (fp) => saved(fp, [], [combo('o', ['Sol Ring'], 'Mana Crypt', 2)]))
    expect(snapshot.inDeck.has(O('Mana Crypt'))).toBe(false)
    expect(v.inDeck.items).toHaveLength(0)
    expect(v.oneAway.items[0].missing).toMatchObject({ onMaybeboard: true, maybeboardCardId: 7, ownership: 'open' })
  })
  it('moves a one-away combo to "in your deck" as soon as the missing card is Planned in the deck (after Add to deck)', async () => {
    const tables = world({ slots: [slot(8, 'Mana Crypt')] })
    const { v } = await view(tables, (fp) => saved(fp, [], [combo('o', ['Sol Ring'], 'Mana Crypt', 2)]))
    expect(v.oneAway.items).toHaveLength(0)
    expect(v.inDeck.items[0].cards.map((c) => [c.name, c.status])).toEqual([['Sol Ring', 'original'], ['Mana Crypt', 'planned']])
  })
  it('says stale/deck_changed when the deck differs from the saved fingerprint, fresh when equal', async () => {
    const { v: same } = await view(world(), (fp) => saved(fp, [], []))
    expect(same).toMatchObject({ status: 'fresh', staleReason: null })
    const { v: changed } = await view(world(), () => saved('v1:' + '0'.repeat(64), [], []))
    expect(changed).toMatchObject({ status: 'stale', staleReason: 'deck_changed', checkedAt: '2026-11-20T10:00:00.000Z' })
  })
  it('keeps true totals when the saved list was cut', async () => {
    const { v } = await view(world(), (fp) => ({ ...saved(fp, [combo('a', ['Sol Ring'], null, 1)], []), inDeckTotal: 250 }))
    expect(v.inDeck.total).toBe(250)
    expect(v.savedListCut).toBe(true)
  })
})
describe('loadDeckSnapshot', () => {
  it('reports a counted card with no oracle_id and then has no fingerprint', async () => {
    const s = await loadDeckSnapshot(fakeDb(world({ slots: [slot(9, 'Mystery', { scryfall_id: null })] }) as never), U, 1)
    expect(s.unresolved).toEqual(['Mystery'])
    expect(s.fingerprint).toBeNull()
  })
  it('refuses a deck that is not the user\'s', async () => {
    await expect(loadDeckSnapshot(fakeDb(world() as never), U, 9)).rejects.toThrow()
  })
})
