import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { mockDb, hasEq, type RecordedQuery } from './mock-db'
import type { EditContext } from '../user-client'
import type { Gateway } from '../write-types'
import { loadDeckSnapshot } from '../../combos/deck-snapshot'
import { resetComboCooldownsForTests } from '../../combos/service'
import { lookupClientFor } from '../tools/combos-shared'
import { byteLength, MAX_RESPONSE_BYTES } from '../limits'

const findMyCombos = vi.hoisted(() => vi.fn())
vi.mock('../../spellbook-client', async (orig) => ({ ...(await orig<typeof import('../../spellbook-client')>()), findMyCombos }))
import { SpellbookError } from '../../spellbook-client'
import { getDeckCombos } from '../tools/get-deck-combos'
import { checkDeckCombos } from '../tools/check-deck-combos'
import * as cacheStore from '../cache-store'

const U = 'user-1'
const NOW = Date.parse('2026-11-22T12:00:00.000Z')
type Row = Record<string, unknown>
const names = ['Sol Ring', 'Basalt', 'Thassa']
const slot = (id: number, n: string, extra: Row = {}): Row => ({ id, deck_id: 1, user_id: U, card_name: n, quantity: 1, categories: '["Ramp"]', copy_id: null, ownership_status: null, scryfall_id: `sf-${n}`, is_generic: false, is_commander: false, command_zone_role: null, ...extra })
function tables(extra: Partial<Record<string, Row[]>> = {}): Record<string, Row[]> {
  return {
    decks: [{ id: 1, user_id: U, name: 'Prosper' }, { id: 2, user_id: U, name: 'Korvold' }, { id: 9, user_id: 'user-2', name: 'Theirs' }],
    ref_printings: [...names, 'Mana Crypt'].map((n) => ({ scryfall_id: `sf-${n}`, oracle_id: `o-${n}` })),
    deck_cards: names.map((n, i) => slot(i + 1, n)),
    user_cards: [],
    user_copies: [],
    deck_combo_checks: [],
    ...extra,
  }
}
/** The read-only handle over in-memory tables: applies eq / in / limit like the real one, and records every query. */
function dbOver(t: Record<string, Row[]>) {
  return mockDb((q: RecordedQuery) => {
    let rows = t[q.table] ?? []
    for (const f of q.filters) {
      if (f.op === 'eq') rows = rows.filter((r) => r[f.args[0] as string] === f.args[1])
      if (f.op === 'in') rows = rows.filter((r) => (f.args[1] as unknown[]).includes(r[f.args[0] as string]))
      if (f.op === 'limit') rows = rows.slice(0, f.args[0] as number)
    }
    return { data: rows, error: null }
  })
}
const gateway = {} as Gateway
function ctxFor(t: Record<string, Row[]>, save?: ReturnType<typeof vi.fn>) {
  const { db, queries } = dbOver(t)
  const saveFn = save ?? vi.fn(async () => new Date(NOW).toISOString())
  const ctx: EditContext = { db, userId: U, connectionId: 'c', clientId: 'x', clientName: 'Claude', gateway, cache: { saveDeckComboCheck: saveFn as never } }
  return { ctx, queries, save: saveFn }
}
const answer = () => ({
  included: [{ id: 'v1', popularity: 10, uses: [{ card: { name: 'Sol Ring', oracleId: 'o-Sol Ring' } }, { card: { name: 'Basalt', oracleId: 'o-Basalt' } }], produces: [{ feature: { name: 'Infinite colorless mana' } }] }],
  almostIncluded: [{ id: 'v2', popularity: 5, uses: [{ card: { name: 'Sol Ring', oracleId: 'o-Sol Ring' } }, { card: { name: 'Mana Crypt', oracleId: 'o-Mana Crypt' } }], produces: [{ feature: { name: 'Infinite mana' } }] }],
})
async function fingerprintOf(t: Record<string, Row[]>) {
  const { db } = dbOver(t)
  return (await loadDeckSnapshot(lookupClientFor(db), U, 1)).fingerprint
}
async function saved(t: Record<string, Row[]>, over: Row = {}): Promise<Row> {
  return { deck_id: 1, user_id: U, deck_fingerprint: await fingerprintOf(t), shape_version: 1, checked_at: new Date(NOW - 3600_000).toISOString(), in_deck: [], one_away: [], in_deck_total: 0, one_away_total: 0, ...over }
}
const combo = (id: string, pop: number, cards: string[], missing?: string) => ({
  variantId: id, result: 'Infinite mana', produces: ['Infinite mana'], popularity: pop, bracketTag: null, cardCount: cards.length + (missing ? 1 : 0),
  cards: cards.map((n) => ({ oracleId: `o-${n}`, name: n })), ...(missing ? { missing: { oracleId: `o-${missing}`, name: missing } } : {}),
})
const text = (r: unknown) => JSON.stringify(r)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  resetComboCooldownsForTests()
  findMyCombos.mockReset()
  findMyCombos.mockImplementation(async () => answer())
})
afterEach(() => vi.useRealTimers())

describe('get_deck_combos', () => {
  it('a never-checked deck: status none, no outside call, and the notes say an empty list is not "no combos"', async () => {
    const { ctx } = ctxFor(tables())
    const r = await getDeckCombos(ctx, { deck_id: 1 })
    expect(r).toMatchObject({ ok: true, status: 'none', checkedAt: null, source: 'saved' })
    expect(findMyCombos).not.toHaveBeenCalled()
    expect(text(r)).toMatch(/not been checked/)
    expect(text(r)).toMatch(/D-036b/)
    expect(text(r)).toMatch(/D-063/)
  })
  it('returns the saved list fresh, with the date, a per-card status, and every query scoped to the user', async () => {
    const t = tables()
    t.deck_combo_checks = [await saved(t, { in_deck: [combo('v1', 10, ['Sol Ring', 'Basalt'])], in_deck_total: 1 })]
    const { ctx, queries } = ctxFor(t)
    const r = (await getDeckCombos(ctx, { deck_id: 1 })) as unknown as { status: string; checkedAt: string; inDeck: { items: { cards: { status: string }[] }[] } }
    expect(r.status).toBe('fresh')
    expect(r.checkedAt).toBe(new Date(NOW - 3600_000).toISOString())
    expect(r.inDeck.items[0].cards.map((c) => c.status)).toEqual(['planned', 'planned'])
    for (const q of queries) if (!q.table.startsWith('ref_')) expect(hasEq(q, 'user_id', U), q.table).toBe(true)
    expect(findMyCombos).not.toHaveBeenCalled()
  })
  it('the deck changed since the check: stale, deck_changed, with wording for Claude', async () => {
    const t = tables()
    t.deck_combo_checks = [await saved(t, { deck_fingerprint: 'v1:' + 'a'.repeat(64) })]
    const { ctx } = ctxFor(t)
    const r = await getDeckCombos(ctx, { deck_id: 1 })
    expect(r).toMatchObject({ ok: true, status: 'stale', staleReason: 'deck_changed' })
    expect(text(r)).toMatch(/may be out of date/)
  })
  it('missing card owned free, owned only in another deck (with that deck\'s name), and ownership read failing', async () => {
    const t = tables()
    t.deck_combo_checks = [await saved(t, { one_away: [combo('v2', 5, ['Sol Ring'], 'Mana Crypt'), combo('v3', 4, ['Basalt'], 'Thassa Two')], one_away_total: 2 })]
    t.user_cards = [{ id: 7, user_id: U, oracle_id: 'o-Mana Crypt' }]
    t.user_copies = [{ id: 70, user_id: U, card_id: 7, is_proxy: false, missing: false, in_hand: false }]
    const free = (await getDeckCombos(ctxFor(t).ctx, { deck_id: 1 })) as unknown as { oneAway: { items: { missing: { ownership: string; ownershipText: string } }[] } }
    expect(free.oneAway.items[0].missing.ownership).toBe('open')
    t.deck_cards = [...t.deck_cards, slot(50, 'Mana Crypt', { deck_id: 2, copy_id: 70 })]
    const claimed = (await getDeckCombos(ctxFor(t).ctx, { deck_id: 1 })) as unknown as { oneAway: { items: { missing: { ownership: string; claimedByDeckName?: string; ownershipText: string } }[] } }
    expect(claimed.oneAway.items[0].missing).toMatchObject({ ownership: 'claimed', claimedByDeckName: 'Korvold' })
    expect(claimed.oneAway.items[0].missing.ownershipText).toMatch(/in Korvold/)
    const base = dbOver({ ...t })
    const failDb = { select: (table: string, cols: string, o?: never) => (table === 'user_cards' ? ({ eq: () => ({ in: async () => ({ data: null, error: { message: 'down' } }) }) } as never) : base.db.select(table, cols, o)) }
    const r = (await getDeckCombos({ db: failDb as never, userId: U }, { deck_id: 1 })) as unknown as { ownershipUnavailable: boolean; oneAway: { items: { missing: { ownership: string } }[] } }
    expect(r.ownershipUnavailable).toBe(true)
    expect(JSON.stringify(r)).toMatch(/not the same as not owned/)
    expect(r.oneAway.items.every((i) => i.missing.ownership === 'unknown')).toBe(true)
  })
  it("another user's deck gets NOT_FOUND, the same as a missing deck, with no outside call", async () => {
    const { ctx } = ctxFor(tables())
    const theirs = await getDeckCombos(ctx, { deck_id: 9 })
    const missing = await getDeckCombos(ctx, { deck_id: 12345 })
    expect(theirs).toEqual(missing)
    expect(theirs).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } })
    expect(findMyCombos).not.toHaveBeenCalled()
  })
  it('a failed database read is LOOKUP_FAILED, never an empty list', async () => {
    const db = { select: () => ({ eq: () => ({ eq: () => ({ limit: async () => ({ data: null, error: { message: 'x' } }) }) }) }) }
    const r = await getDeckCombos({ db: db as never, userId: U }, { deck_id: 1 })
    expect(r).toMatchObject({ ok: false, error: { code: 'LOOKUP_FAILED', retryable: true } })
  })
  it('pages, and only_addable keeps one-away combos whose missing card is open or proxy', async () => {
    const t = tables()
    t.deck_combo_checks = [await saved(t, { in_deck: [combo('a', 3, ['Sol Ring']), combo('b', 2, ['Basalt'])], in_deck_total: 2, one_away: [combo('v2', 5, ['Sol Ring'], 'Mana Crypt')], one_away_total: 1 })]
    const r = (await getDeckCombos(ctxFor(t).ctx, { deck_id: 1, section: 'in_deck', limit: 1 })) as unknown as { page: { returned: number; total: number; more: boolean }[]; notes: string[] }
    expect(r.page).toEqual([{ section: 'in_deck', returned: 1, total: 2, offset: 0, more: true }])
    expect(r.notes.join(' ')).toMatch(/More combos remain/)
    const none = (await getDeckCombos(ctxFor(t).ctx, { deck_id: 1, section: 'one_away', only_addable: true })) as unknown as { oneAway: { items: unknown[] } }
    expect(none.oneAway.items).toHaveLength(0) // Mana Crypt is not owned
  })
  it('a full page of the largest allowed shape stays under the response cap and says when rows were dropped', async () => {
    const t = tables()
    const extra = ['Card Number Four', 'Card Number Five']
    t.ref_printings = [...t.ref_printings, ...extra.map((n) => ({ scryfall_id: `sf-${n}`, oracle_id: `o-${n}` }))]
    t.deck_cards = [...t.deck_cards, ...extra.map((n, i) => slot(60 + i, n))]
    const many = (p: string, missing: boolean) => Array.from({ length: 200 }, (_, i: number) =>
      combo(`${p}-${i}`, 1000 - i, ['Sol Ring', 'Basalt', 'Thassa', 'Card Number Four', 'Card Number Five'].slice(0, missing ? 4 : 5), missing ? 'Mana Crypt' : undefined))
    t.deck_combo_checks = [await saved(t, { in_deck: many('i', false), one_away: many('o', true), in_deck_total: 200, one_away_total: 200 })]
    const r = (await getDeckCombos(ctxFor(t).ctx, { deck_id: 1, limit: 25 })) as unknown as { ok: boolean; inDeck: { items: unknown[] }; oneAway: { items: unknown[] }; page: { more: boolean }[] }
    expect(byteLength(r)).toBeLessThanOrEqual(MAX_RESPONSE_BYTES)
    expect(r.inDeck.items.length + r.oneAway.items.length).toBeGreaterThan(0)
    console.info(`combos tool answer, 25 + 25 combos: ${byteLength(r)} bytes (${r.inDeck.items.length} in deck, ${r.oneAway.items.length} one away)`)
  })
})

describe('check_deck_combos', () => {
  it('never checked: asks Spellbook once and saves for this user; the second call returns the saved copy with no call', async () => {
    const t = tables()
    const { ctx, save } = ctxFor(t)
    const r = await checkDeckCombos(ctx, { deck_id: 1 })
    expect(r).toMatchObject({ ok: true, source: 'checked', status: 'fresh' })
    expect(findMyCombos).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.calls[0][0]).toMatchObject({ userId: U, deckId: 1 })
    t.deck_combo_checks = [await saved(t)]
    const again = await checkDeckCombos(ctxFor(t).ctx, { deck_id: 1 })
    expect(again).toMatchObject({ ok: true, source: 'saved' })
    expect(findMyCombos).toHaveBeenCalledTimes(1)
  })
  it('force asks again after 60 seconds, but not inside 60 seconds', async () => {
    const t = tables()
    await checkDeckCombos(ctxFor(t).ctx, { deck_id: 1 })
    t.deck_combo_checks = [await saved(t, { checked_at: new Date(NOW).toISOString() })]
    expect(await checkDeckCombos(ctxFor(t).ctx, { deck_id: 1, force: true })).toMatchObject({ ok: true, source: 'saved' })
    expect(findMyCombos).toHaveBeenCalledTimes(1)
    vi.setSystemTime(NOW + 61_000)
    expect(await checkDeckCombos(ctxFor(t).ctx, { deck_id: 1, force: true })).toMatchObject({ ok: true, source: 'checked' })
    expect(findMyCombos).toHaveBeenCalledTimes(2)
  })
  it('after a card is added the saved list is stale (deck_changed) and a check refreshes it', async () => {
    const t = tables()
    t.deck_combo_checks = [await saved(t, { checked_at: new Date(NOW - 3600_000).toISOString() })]
    t.ref_printings = [...t.ref_printings, { scryfall_id: 'sf-Extra', oracle_id: 'o-Extra' }]
    t.deck_cards = [...t.deck_cards, slot(40, 'Extra')]
    expect(await getDeckCombos(ctxFor(t).ctx, { deck_id: 1 })).toMatchObject({ status: 'stale', staleReason: 'deck_changed' })
    expect(await checkDeckCombos(ctxFor(t).ctx, { deck_id: 1 })).toMatchObject({ ok: true, source: 'checked', status: 'fresh' })
  })
  it('Spellbook down with a saved list: an error carrying the saved list marked stale, nothing saved', async () => {
    const t = tables()
    t.deck_combo_checks = [await saved(t, { deck_fingerprint: 'v1:' + 'a'.repeat(64) })]
    findMyCombos.mockRejectedValue(new SpellbookError('SOURCE_UNAVAILABLE', 'down'))
    const { ctx, save } = ctxFor(t)
    const r = await checkDeckCombos(ctx, { deck_id: 1 })
    expect(r).toMatchObject({ ok: false, error: { code: 'SOURCE_UNAVAILABLE', retryable: true }, saved: { status: 'stale', staleReason: 'source_unreachable' } })
    expect(save).not.toHaveBeenCalled()
  })
  it('Spellbook down with nothing saved: an error and no list at all', async () => {
    findMyCombos.mockRejectedValue(new SpellbookError('SOURCE_UNAVAILABLE', 'down'))
    const r = await checkDeckCombos(ctxFor(tables()).ctx, { deck_id: 1 })
    expect(r).toMatchObject({ ok: false, error: { code: 'SOURCE_UNAVAILABLE' } })
    expect((r as { saved?: unknown }).saved).toBeUndefined()
    expect((r as { status?: unknown }).status).toBeUndefined()
  })
  it('a save that fails still returns the answer, and says it was not saved', async () => {
    const { ctx } = ctxFor(tables(), vi.fn(async () => { throw new Error('db') }))
    const r = await checkDeckCombos(ctx, { deck_id: 1 })
    expect(r).toMatchObject({ ok: true, source: 'checked' })
    expect(text(r)).toMatch(/could not be saved/)
  })
  it("another user's deck gets NOT_FOUND with no Spellbook call and no save", async () => {
    const { ctx, save } = ctxFor(tables())
    expect(await checkDeckCombos(ctx, { deck_id: 9, force: true })).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } })
    expect(findMyCombos).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  })
  it('never changes the collection or decks: the only write is the one save call', async () => {
    const { ctx, queries, save } = ctxFor(tables())
    await checkDeckCombos(ctx, { deck_id: 1 })
    expect(save).toHaveBeenCalledTimes(1)
    expect(new Set(queries.map((q) => q.table)).has('deck_combo_checks')).toBe(true)
  })
})

describe('write path and isolation', () => {
  it('cache-store exports exactly saveDeckComboCheck', () => {
    expect(Object.keys(cacheStore)).toEqual(['saveDeckComboCheck'])
  })
  it('no tool module imports the admin or service client, the cache store, or the combo save helper', () => {
    const dir = path.resolve(__dirname, '..', 'tools')
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts'))) {
      const src = readFileSync(path.join(dir, f), 'utf8')
      expect(src, f).not.toMatch(/createAdminClient|SERVICE_ROLE|cache-store|combos\/save-check/)
    }
  })
})
