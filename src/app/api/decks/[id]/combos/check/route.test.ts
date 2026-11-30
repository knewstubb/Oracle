import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { fakeDb } from '@/lib/combos/test-db'
import { SpellbookError } from '@/lib/spellbook-client'
const h = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, find: vi.fn(), save: vi.fn() }))
vi.mock('@/lib/auth', () => ({ requireAuth: () => Promise.resolve({ id: 'user-1', email: 'a@b.c' }) }))
vi.mock('@/lib/supabase', () => ({ createAdminClient: () => fakeDb(h.tables) }))
vi.mock('@/lib/combos/save-check', () => ({ saveDeckComboCheck: (...a: unknown[]) => h.save(...a) }))
vi.mock('@/lib/spellbook-client', async (orig) => ({ ...(await orig<typeof import('@/lib/spellbook-client')>()), findMyCombos: (...a: unknown[]) => h.find(...a) }))
import { POST } from './route'
import { resetComboCooldownsForTests } from '@/lib/combos/service'
const params = (id: string) => ({ params: Promise.resolve({ id }) })
const post = (body?: unknown) => new NextRequest('http://localhost/api/decks/1/combos/check', { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })
const answer = { included: [], almostIncluded: [] }
beforeEach(() => {
  resetComboCooldownsForTests()
  h.find.mockReset()
  h.save.mockReset()
  h.save.mockResolvedValue(new Date().toISOString())
  h.tables = {
    decks: [{ id: 1, user_id: 'user-1', name: 'Prosper' }, { id: 9, user_id: 'user-2', name: 'Theirs' }],
    ref_printings: [{ scryfall_id: 'sf-1', oracle_id: 'o-1' }],
    deck_cards: [{ id: 1, deck_id: 1, user_id: 'user-1', card_name: 'Sol Ring', quantity: 1, categories: '["Ramp"]', copy_id: null, scryfall_id: 'sf-1', is_generic: false, is_commander: false, command_zone_role: null }],
    user_cards: [],
    user_copies: [],
    deck_combo_checks: [],
  }
})
describe('POST /api/decks/[id]/combos/check', () => {
  it('another user\'s deck is a 404 and Spellbook is never called and nothing is saved', async () => {
    const res = await POST(post({ force: true }), params('9'))
    expect(res.status).toBe(404)
    expect(h.find).not.toHaveBeenCalled()
    expect(h.save).not.toHaveBeenCalled()
  })
  it('never checked: one Spellbook call, one save, 200', async () => {
    h.find.mockResolvedValue(answer)
    const res = await POST(post(), params('1'))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ok: true, called: true, combos: { status: 'fresh' } })
    expect(h.find).toHaveBeenCalledTimes(1)
    expect(h.save).toHaveBeenCalledTimes(1)
  })
  it('empty answer from a working check is saved as a real empty result (checked, found none)', async () => {
    h.find.mockResolvedValue(answer)
    const body = await (await POST(post(), params('1'))).json()
    expect(body.combos).toMatchObject({ status: 'fresh', inDeck: { total: 0 }, oneAway: { total: 0 } })
  })
  it('Spellbook down and nothing saved: 502 error, no combos in the answer', async () => {
    h.find.mockRejectedValue(new SpellbookError('SOURCE_UNAVAILABLE', 'down'))
    const res = await POST(post(), params('1'))
    expect(res.status).toBe(502)
    const body = await res.json()
    expect(body).toMatchObject({ ok: false, error: { code: 'SOURCE_UNAVAILABLE', retryable: true } })
    expect(body.combos).toBeUndefined()
    expect(h.save).not.toHaveBeenCalled()
  })
  it('Spellbook down with a saved list: the saved list comes back marked stale', async () => {
    h.tables.deck_combo_checks = [{ deck_id: 1, user_id: 'user-1', deck_fingerprint: 'v1:' + 'c'.repeat(64), shape_version: 1, checked_at: '2026-11-01T00:00:00.000Z', in_deck: [], one_away: [], in_deck_total: 0, one_away_total: 0 }]
    h.find.mockRejectedValue(new SpellbookError('SOURCE_UNAVAILABLE', 'down'))
    const body = await (await POST(post({ force: true }), params('1'))).json()
    expect(body.ok).toBe(false)
    expect(body.combos).toMatchObject({ status: 'stale', staleReason: 'source_unreachable', checkedAt: '2026-11-01T00:00:00.000Z' })
  })
  it('rejects a force that is not true or false', async () => {
    expect((await POST(post({ force: 'yes' }), params('1'))).status).toBe(400)
    expect(h.find).not.toHaveBeenCalled()
  })
})
