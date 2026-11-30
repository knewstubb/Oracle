import { describe, it, expect, beforeEach, vi } from 'vitest'
import { fakeDb } from './test-db'
import { loadDeckSnapshot } from './deck-snapshot'
import { getCombosView, resetComboCooldownsForTests, runComboCheck } from './service'
import { SpellbookError, type SpellbookAnswer } from '../spellbook-client'
const U = 'user-1'
const NOW = Date.parse('2026-11-22T12:00:00.000Z')
const names = ['Sol Ring', 'Basalt', 'Thassa']
function tables(savedRow?: Record<string, unknown>, slotOver: Record<string, unknown>[] = []) {
  return {
    decks: [{ id: 1, user_id: U, name: 'Prosper' }, { id: 9, user_id: 'user-2', name: 'Theirs' }],
    ref_printings: [...names, 'Newcomer'].map((n) => ({ scryfall_id: `sf-${n}`, oracle_id: `o-${n}` })),
    deck_cards: [
      ...names.map((n, i) => ({ id: i + 1, deck_id: 1, user_id: U, card_name: n, quantity: 1, categories: '["Ramp"]', copy_id: null, ownership_status: null, scryfall_id: `sf-${n}`, is_generic: false, is_commander: false, command_zone_role: null })),
      ...slotOver,
    ],
    user_cards: [],
    user_copies: [],
    deck_combo_checks: savedRow ? [savedRow] : [],
  }
}
const answer = (): SpellbookAnswer => ({
  included: [{ id: 'v1', popularity: 10, uses: [{ card: { name: 'Sol Ring', oracleId: 'o-Sol Ring' } }, { card: { name: 'Basalt', oracleId: 'o-Basalt' } }], produces: [{ feature: { name: 'Infinite colorless mana' } }] }],
  almostIncluded: [{ id: 'v2', popularity: 5, uses: [{ card: { name: 'Sol Ring', oracleId: 'o-Sol Ring' } }, { card: { name: 'Mana Crypt', oracleId: 'o-Mana Crypt' } }], produces: [{ feature: { name: 'Infinite mana' } }] }],
})
async function savedRow(over: Record<string, unknown> = {}, t = tables()) {
  const snap = await loadDeckSnapshot(fakeDb(t as never), U, 1)
  return { deck_id: 1, user_id: U, deck_fingerprint: snap.fingerprint, shape_version: 1, checked_at: new Date(NOW - 3 * 3600_000).toISOString(), in_deck: [], one_away: [], in_deck_total: 0, one_away_total: 0, ...over }
}
function deps(t: ReturnType<typeof tables>, o: { ask?: () => Promise<SpellbookAnswer>; save?: () => Promise<string> } = {}) {
  const ask = vi.fn(o.ask ?? (async () => answer()))
  const save = vi.fn(o.save ?? (async () => new Date(NOW).toISOString()))
  return { ask, save, d: { client: fakeDb(t as never), findMyCombos: ask, save, now: () => NOW } }
}
beforeEach(() => resetComboCooldownsForTests())
describe('runComboCheck', () => {
  it('never checked: asks Spellbook once, saves, and returns the list', async () => {
    const { ask, save, d } = deps(tables())
    const r = await runComboCheck(d, U, 1)
    expect(ask).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledTimes(1)
    expect((save.mock.calls[0] as unknown as [object])[0]).toMatchObject({ userId: U, deckId: 1, inDeckTotal: 1, oneAwayTotal: 1 })
    expect(r).toMatchObject({ ok: true, called: true })
    if (r.ok) expect(r.combos).toMatchObject({ status: 'fresh', inDeck: { total: 1 }, oneAway: { total: 1 } })
  })
  it('sends main-list names only (never Maybeboard cards)', async () => {
    const { ask, d } = deps(tables(undefined, [{ id: 20, deck_id: 1, user_id: U, card_name: 'Newcomer', quantity: 1, categories: '["Maybeboard"]', copy_id: null, scryfall_id: 'sf-Newcomer', is_generic: false, is_commander: false, command_zone_role: null }]))
    await runComboCheck(d, U, 1)
    expect((ask.mock.calls[0] as unknown as [{ main: { name: string }[] }])[0].main.map((m) => m.name)).toEqual(names)
  })
  it('saved and the deck is unchanged: no request, even when the check is old (no time expiry)', async () => {
    const t = tables(await savedRow())
    const { ask, d } = deps(t)
    const r = await runComboCheck(d, U, 1)
    expect(ask).not.toHaveBeenCalled()
    expect(r).toMatchObject({ ok: true, called: false })
    if (r.ok) expect(r.combos.status).toBe('fresh')
  })
  it('deck changed: one request, and the new list replaces the old', async () => {
    const t = tables(await savedRow({ deck_fingerprint: 'v1:' + 'a'.repeat(64) }))
    const { ask, save, d } = deps(t)
    const r = await runComboCheck(d, U, 1)
    expect(ask).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledTimes(1)
    expect(r).toMatchObject({ ok: true, called: true })
  })
  it('force asks again; a second force inside 60 seconds does not ask', async () => {
    const t = tables(await savedRow())
    const { ask, d } = deps(t)
    expect(await runComboCheck(d, U, 1, { force: true })).toMatchObject({ ok: true, called: true })
    expect(await runComboCheck(d, U, 1, { force: true })).toMatchObject({ ok: true, called: false })
    expect(ask).toHaveBeenCalledTimes(1)
  })
  it('deck changed within 60 seconds of the last check: no request, saved list kept as stale (source_busy)', async () => {
    const t = tables(await savedRow({ deck_fingerprint: 'v1:' + 'a'.repeat(64), checked_at: new Date(NOW - 10_000).toISOString() }))
    const { ask, d } = deps(t)
    const r = await runComboCheck(d, U, 1)
    expect(ask).not.toHaveBeenCalled()
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.error.code).toBe('SOURCE_BUSY')
      expect(r.combos).toMatchObject({ status: 'stale', staleReason: 'source_busy' })
    }
  })
  it('Spellbook down with a saved list: error, nothing saved, saved list kept and marked stale', async () => {
    const t = tables(await savedRow({ deck_fingerprint: 'v1:' + 'a'.repeat(64) }))
    const { save, d } = deps(t, { ask: async () => { throw new SpellbookError('SOURCE_UNAVAILABLE', 'down') } })
    const r = await runComboCheck(d, U, 1)
    expect(save).not.toHaveBeenCalled()
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.error).toMatchObject({ code: 'SOURCE_UNAVAILABLE', retryable: true })
      expect(r.combos).toMatchObject({ status: 'stale', staleReason: 'source_unreachable' })
    }
  })
  it('Spellbook down with nothing saved: an error, never an empty list', async () => {
    const { d } = deps(tables(), { ask: async () => { throw new SpellbookError('SOURCE_UNAVAILABLE', 'down') } })
    const r = await runComboCheck(d, U, 1)
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.error.code).toBe('SOURCE_UNAVAILABLE')
      expect(r.combos).toBeUndefined()
    }
  })
  it('Spellbook answers 429 (busy): SOURCE_BUSY with the saved list stale', async () => {
    const t = tables(await savedRow({ deck_fingerprint: 'v1:' + 'a'.repeat(64) }))
    const { d } = deps(t, { ask: async () => { throw new SpellbookError('SOURCE_BUSY', 'busy') } })
    const r = await runComboCheck(d, U, 1)
    expect(r.ok === false && r.error.code).toBe('SOURCE_BUSY')
    if (!r.ok) expect(r.combos?.staleReason).toBe('source_busy')
  })
  it('our own save failing still returns the new list', async () => {
    const { d } = deps(tables(), { save: async () => { throw new Error('db') } })
    const r = await runComboCheck(d, U, 1)
    expect(r).toMatchObject({ ok: true, called: true, saveFailed: true })
    if (r.ok) expect(r.combos.inDeck.total).toBe(1)
  })
  it('a deck card with no oracle_id: no request, DECK_NOT_RESOLVED', async () => {
    const { ask, d } = deps(tables(undefined, [{ id: 30, deck_id: 1, user_id: U, card_name: 'Mystery', quantity: 1, categories: '["Ramp"]', copy_id: null, scryfall_id: null, is_generic: false, is_commander: false, command_zone_role: null }]))
    const r = await runComboCheck(d, U, 1)
    expect(ask).not.toHaveBeenCalled()
    expect(r.ok === false && r.error.code).toBe('DECK_NOT_RESOLVED')
  })
  it('a read failure is LOOKUP_FAILED, not "no combos"', async () => {
    const t = tables()
    const ask = vi.fn(async () => answer())
    const r = await runComboCheck({ client: fakeDb(t as never, { failTables: ['deck_cards'] }), findMyCombos: ask, now: () => NOW }, U, 1)
    expect(ask).not.toHaveBeenCalled()
    expect(r.ok === false && r.error.code).toBe('LOOKUP_FAILED')
  })
})
describe('getCombosView', () => {
  it('never calls Spellbook and ignores another user\'s saved row', async () => {
    const t = tables({ deck_id: 1, user_id: 'user-2', deck_fingerprint: 'v1:' + 'b'.repeat(64), shape_version: 1, checked_at: new Date(NOW).toISOString(), in_deck: [], one_away: [], in_deck_total: 0, one_away_total: 0 })
    const ask = vi.fn(async () => answer())
    const v = await getCombosView({ client: fakeDb(t as never), findMyCombos: ask }, U, 1)
    expect(ask).not.toHaveBeenCalled()
    expect(v.status).toBe('none')
  })
})
