import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { fakeDb } from '@/lib/combos/test-db'
const h = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, find: vi.fn(), save: vi.fn() }))
vi.mock('@/lib/auth', () => ({ requireAuth: () => Promise.resolve({ id: 'user-1', email: 'a@b.c' }) }))
vi.mock('@/lib/supabase', () => ({ createAdminClient: () => fakeDb(h.tables) }))
vi.mock('@/lib/combos/save-check', () => ({ saveDeckComboCheck: (...a: unknown[]) => h.save(...a) }))
vi.mock('@/lib/spellbook-client', async (orig) => ({ ...(await orig<typeof import('@/lib/spellbook-client')>()), findMyCombos: (...a: unknown[]) => h.find(...a) }))
import { GET } from './route'
import { resetComboCooldownsForTests } from '@/lib/combos/service'
const params = (id: string) => ({ params: Promise.resolve({ id }) })
const req = () => new NextRequest('http://localhost/api/decks/1/combos')
beforeEach(() => {
  resetComboCooldownsForTests()
  h.find.mockReset()
  h.save.mockReset()
  h.tables = {
    decks: [{ id: 1, user_id: 'user-1', name: 'Prosper' }, { id: 9, user_id: 'user-2', name: 'Theirs' }],
    ref_printings: [{ scryfall_id: 'sf-1', oracle_id: 'o-1' }],
    deck_cards: [{ id: 1, deck_id: 1, user_id: 'user-1', card_name: 'Sol Ring', quantity: 1, categories: '["Ramp"]', copy_id: null, scryfall_id: 'sf-1', is_generic: false, is_commander: false, command_zone_role: null }],
    user_cards: [],
    user_copies: [],
    deck_combo_checks: [],
  }
})
describe('GET /api/decks/[id]/combos', () => {
  it('returns status none (not an error, not "no combos") when nothing is saved, and never calls Spellbook', async () => {
    const res = await GET(req(), params('1'))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toMatchObject({ ok: true, combos: { status: 'none', deckName: 'Prosper' } })
    expect(h.find).not.toHaveBeenCalled()
  })
  it('answers 404 for another user\'s deck and for a missing deck, with the same body', async () => {
    const a = await GET(req(), params('9'))
    const b = await GET(req(), params('12345'))
    expect(a.status).toBe(404)
    expect(b.status).toBe(404)
    expect(await a.json()).toEqual(await b.json())
    expect(h.find).not.toHaveBeenCalled()
  })
  it('rejects a bad deck id', async () => {
    expect((await GET(req(), params('abc'))).status).toBe(400)
  })
})
