import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'

// ---------------------------------------------------------------------------
// Mock Supabase Client — per-table response queues, consumed in call order.
// ---------------------------------------------------------------------------

type MockResponse = { data?: unknown; error?: unknown; count?: number | null }

let queues: Record<string, MockResponse[]>
let orCalls: Array<{ table: string; expr: string }>

function nextResponse(table: string): MockResponse {
  const q = queues[table]
  if (!q || q.length === 0) return { data: [], error: null, count: 0 }
  return q.shift() as MockResponse
}

function queue(table: string, resp: MockResponse) {
  if (!queues[table]) queues[table] = []
  queues[table].push(resp)
}

function createQueryMock(table: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const chain: any = {
    select: () => chain,
    eq: () => chain,
    in: () => chain,
    ilike: () => chain,
    not: () => chain,
    or: (expr: string) => {
      orCalls.push({ table, expr })
      return chain
    },
    order: () => chain,
    range: () => chain,
  }
  Object.defineProperty(chain, 'then', {
    value(onFulfilled: (val: MockResponse) => unknown, onRejected?: (err: unknown) => unknown) {
      return Promise.resolve(nextResponse(table)).then(onFulfilled, onRejected)
    },
    enumerable: false,
    configurable: true,
  })
  return chain
}

vi.mock('@/lib/supabase', () => ({
  createAdminClient: () => ({
    from: (table: string) => createQueryMock(table),
  }),
}))

let mockAuthResult: unknown = { id: 'user-123' }
vi.mock('@/lib/auth', () => ({
  requireAuth: () => Promise.resolve(mockAuthResult),
}))

const mockGetLastRefreshTimestamp = vi.fn()
const mockIsPriceDataStale = vi.fn()
vi.mock('@/lib/price-store', () => ({
  getLastRefreshTimestamp: (...args: unknown[]) => mockGetLastRefreshTimestamp(...args),
  isPriceDataStale: (...args: unknown[]) => mockIsPriceDataStale(...args),
}))

import { GET } from './route'
import { clearFactlessCopyCache } from '@/lib/collection-colour-filter'

function callGET(params: Record<string, string> = {}) {
  const url = new URL('http://localhost:3000/api/collection/printings')
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  return GET(new NextRequest(url))
}

describe('GET /api/collection/printings — B1 price-freshness read', () => {
  beforeEach(() => {
    queues = {}
    orCalls = []
    clearFactlessCopyCache()
    mockAuthResult = { id: 'user-123' }
    mockGetLastRefreshTimestamp.mockReset()
    mockIsPriceDataStale.mockReset()
    mockGetLastRefreshTimestamp.mockResolvedValue('2026-09-01T00:00:00.000Z')
    mockIsPriceDataStale.mockResolvedValue(false)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('no-copies branch (optimized path, totalCopies 0): one timestamp read', async () => {
    queue('connector_collection_copies', { data: [], count: 0, error: null }) // page query in the fast path

    const res = await callGET() // default sort=cardName, no colors -> optimized path
    expect(res.status).toBe(200)
    const body = await res.json()

    expect(mockGetLastRefreshTimestamp).toHaveBeenCalledTimes(1)
    expect(mockIsPriceDataStale).toHaveBeenCalledTimes(1)
    expect(mockIsPriceDataStale).toHaveBeenCalledWith('2026-09-01T00:00:00.000Z')
    expect(body).toMatchObject({
      rows: [],
      totalCount: 0,
      lastPriceRefresh: '2026-09-01T00:00:00.000Z',
      isPriceStale: false,
    })
  })

  it('searched-empty branch (optimized path, filtered to zero rows): one timestamp read', async () => {
    queue('connector_collection_copies', { data: [], count: 0, error: null }) // the database finds no match for the search

    const res = await callGET({ search: 'Nonexistent Card' })
    expect(res.status).toBe(200)
    const body = await res.json()

    expect(mockGetLastRefreshTimestamp).toHaveBeenCalledTimes(1)
    expect(mockIsPriceDataStale).toHaveBeenCalledTimes(1)
    expect(body).toMatchObject({
      rows: [],
      totalCount: 0,
      lastPriceRefresh: '2026-09-01T00:00:00.000Z',
      isPriceStale: false,
    })
  })

  it('normal fast branch (optimized path with matching data): one timestamp read', async () => {
    queue('connector_collection_copies', {
      data: [
        { copy_id: 1, card_id: 10, printing_id: 'p-1', finish: 'nonfoil', is_proxy: false, card_name: 'Sol Ring' },
      ],
      count: 1,
      error: null,
    }) // the page of copies
    queue('ref_printings', { data: [], error: null })
    queue('deck_cards', { data: [], error: null })

    queue('user_copies', { data: [{ id: 1, created_at: '2026-01-01T00:00:00.000Z' }], error: null })
    const res = await callGET()
    expect(res.status).toBe(200)
    const body = await res.json()

    expect(mockGetLastRefreshTimestamp).toHaveBeenCalledTimes(1)
    expect(mockIsPriceDataStale).toHaveBeenCalledTimes(1)
    expect(mockIsPriceDataStale).toHaveBeenCalledWith('2026-09-01T00:00:00.000Z')
    expect(body.rows.length).toBeGreaterThan(0)
    expect(body.lastPriceRefresh).toBe('2026-09-01T00:00:00.000Z')
    expect(body.isPriceStale).toBe(false)
  })

  it('fallback branch (non-cardName sort or color filter): one timestamp read, still from the shared top-level site', async () => {
    queue('user_copies', {
      data: [
        {
          id: 1,
          card_id: 10,
          printing_id: 'p-1',
          finish: 'nonfoil',
          is_proxy: false,
          created_at: '2026-01-01T00:00:00.000Z',
          user_cards: { card_name: 'Sol Ring' },
        },
      ],
      error: null,
      count: 1,
    }) // fallback batch fetch (with count on first batch)
    queue('ref_printings', { data: [], error: null })
    queue('deck_cards', { data: [], error: null })

    const res = await callGET({ sort: 'price' }) // triggers FALLBACK PATH
    expect(res.status).toBe(200)
    const body = await res.json()

    expect(mockGetLastRefreshTimestamp).toHaveBeenCalledTimes(1)
    expect(mockIsPriceDataStale).toHaveBeenCalledTimes(1)
    expect(mockIsPriceDataStale).toHaveBeenCalledWith('2026-09-01T00:00:00.000Z')
    expect(body.rows.length).toBeGreaterThan(0)
    expect(body.lastPriceRefresh).toBe('2026-09-01T00:00:00.000Z')
    expect(body.isPriceStale).toBe(false)
  })

  it('null metadata and stale=true propagate unchanged through the envelope', async () => {
    mockGetLastRefreshTimestamp.mockResolvedValue(null)
    mockIsPriceDataStale.mockResolvedValue(true)
    queue('connector_collection_copies', { data: [], count: 0, error: null })

    const res = await callGET()
    const body = await res.json()

    expect(mockIsPriceDataStale).toHaveBeenCalledWith(null)
    expect(body.lastPriceRefresh).toBeNull()
    expect(body.isPriceStale).toBe(true)
  })

  it('an auth failure returns before any metadata work', async () => {
    mockAuthResult = new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })

    const res = await callGET()
    expect(res.status).toBe(401)
    expect(mockGetLastRefreshTimestamp).not.toHaveBeenCalled()
    expect(mockIsPriceDataStale).not.toHaveBeenCalled()
  })

  it('card-data errors after the shared freshness site remain route errors, not metadata fallback', async () => {
    // Fallback path's batch loop throws on a query error (unlike the optimized
    // path's best-effort batches), giving a deterministic post-freshness failure.
    queue('user_copies', { data: null, error: { message: 'read failed' }, count: null })

    const res = await callGET({ sort: 'price' })
    expect(res.status).toBe(500)
    const body = await res.json()
    expect(body.error).toBe('Failed to load collection data')

    // The single shared freshness read still ran before this later failure.
    expect(mockGetLastRefreshTimestamp).toHaveBeenCalledTimes(1)
  })

  describe('colour filter (colourless is stored as an empty colour list, not as the letter C)', () => {
    const solRing = { copy_id: 1, card_id: 10, printing_id: 'p-1', finish: 'nonfoil', is_proxy: false, card_name: 'Sol Ring' }

    async function runColours(colorMode: string, colors: string) {
      queue('connector_collection_copies', { data: [], error: null }) // copies the view cannot judge: none
      queue('connector_collection_copies', { data: [solRing], count: 1, error: null })
      queue('ref_printings', { data: [], error: null })
      queue('deck_cards', { data: [], error: null })
      queue('user_copies', { data: [{ id: 1, created_at: '2026-01-01T00:00:00.000Z' }], error: null })
      const res = await callGET({ colors, colorMode })
      return { res, body: await res.json() }
    }

    it.each(['exact', 'includes'])('%s + colourless: asks the database for colourless copies and returns them', async (mode) => {
      const { res, body } = await runColours(mode, 'C')
      expect(res.status).toBe(200)
      expect(body.totalCount).toBe(1)
      expect(body.rows[0].cardName).toBe('Sol Ring')
      const main = orCalls.find((c) => c.table === 'connector_collection_copies')
      expect(main?.expr).toContain('is_colourless.eq.true')
      expect(main?.expr).not.toContain('has_')
    })

    it('Exact + green + colourless: mono-green OR colourless', async () => {
      await runColours('exact', 'G,C')
      const expr = orCalls.find((c) => c.table === 'connector_collection_copies')?.expr ?? ''
      expect(expr).toContain('and(facts_available.eq.true,has_w.eq.false,has_u.eq.false,has_b.eq.false,has_r.eq.false,has_g.eq.true)')
      expect(expr).toContain('is_colourless.eq.true')
    })
  })
  describe('status filter', () => {
    // Card 10 (Sol Ring): 1 original, in a deck. Card 20 (Command Tower): 1 original, in no deck.
    const queueStatusReads = () => {
      queue('user_copies', { data: [{ id: 1, card_id: 10 }, { id: 2, card_id: 20 }], error: null })
      queue('deck_cards', { data: [{ id: 1, copy_id: 1, quantity: 1 }], error: null })
    }
    it('fast path: lists only the copies of cards with a chosen status', async () => {
      queueStatusReads()
      queue('connector_collection_copies', {
        data: [
          { copy_id: 1, card_id: 10, oracle_id: 'o-10', printing_id: null, finish: 'nonfoil', is_proxy: false, card_name: 'Sol Ring' },
          { copy_id: 2, card_id: 20, oracle_id: 'o-20', printing_id: null, finish: 'nonfoil', is_proxy: false, card_name: 'Command Tower' },
        ],
        error: null,
      }) // the copy list
      queue('ref_printings', { data: [], error: null })
      queue('deck_cards', { data: [], error: null })
      queue('user_copies', { data: [{ id: 2, created_at: null }], error: null })
      const res = await callGET({ status: 'unplaced' })
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.totalCount).toBe(1)
      expect(body.rows.map((r: { cardName: string }) => r.cardName)).toEqual(['Command Tower'])
    })
    it('other sorts: the same rule on the full list', async () => {
      queue('user_copies', {
        data: [
          { id: 1, card_id: 10, printing_id: null, finish: 'nonfoil', is_proxy: false, created_at: null, user_cards: { card_name: 'Sol Ring', oracle_id: 'o-10' } },
          { id: 2, card_id: 20, printing_id: null, finish: 'nonfoil', is_proxy: false, created_at: null, user_cards: { card_name: 'Command Tower', oracle_id: 'o-20' } },
        ],
        error: null,
      }) // all copies (fallback path reads them first)
      queueStatusReads()
      queue('deck_cards', { data: [], error: null }) // page deck usage
      const res = await callGET({ sort: 'price', status: 'fullyPlaced' })
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.totalCount).toBe(1)
      expect(body.rows.map((r: { cardName: string }) => r.cardName)).toEqual(['Sol Ring'])
    })
    it('an unknown status is refused (400)', async () => {
      const res = await callGET({ status: 'open' })
      expect(res.status).toBe(400)
    })
  })
})

describe('GET /api/collection/printings — roll up (one row per card)', () => {
  beforeEach(() => {
    queues = {}
    orCalls = []
    clearFactlessCopyCache()
    mockAuthResult = { id: 'user-123' }
    mockGetLastRefreshTimestamp.mockResolvedValue(null)
    mockIsPriceDataStale.mockResolvedValue(false)
  })

  it('combines every printing of a card before paging, so a card is never split across pages', async () => {
    const sol = { card_name: 'Sol Ring', oracle_id: 'o-sol' }
    queue('user_copies', {
      data: [
        { id: 1, card_id: 10, printing_id: 'p-cmm', finish: 'nonfoil', is_proxy: false, created_at: '2026-02-01T00:00:00Z', user_cards: sol },
        { id: 3, card_id: 20, printing_id: 'p-sig', finish: 'nonfoil', is_proxy: false, created_at: '2026-01-01T00:00:00Z', user_cards: { card_name: 'Arcane Signet', oracle_id: 'o-sig' } },
        { id: 2, card_id: 10, printing_id: 'p-c21', finish: 'foil', is_proxy: false, created_at: '2026-01-15T00:00:00Z', user_cards: sol },
      ],
      error: null,
      count: 3,
    })
    queue('ref_printings', {
      data: [
        { scryfall_id: 'p-cmm', set_code: 'cmm', set_name: 'Commander Masters', rarity: 'uncommon', collector_number: '1', type_line: 'Artifact', color_identity: [], mana_cost: '{1}', price_usd: 1.25, price_usd_foil: null },
        { scryfall_id: 'p-c21', set_code: 'c21', set_name: 'Commander 2021', rarity: 'uncommon', collector_number: '2', type_line: 'Artifact', color_identity: [], mana_cost: '{1}', price_usd: 1, price_usd_foil: 3 },
        { scryfall_id: 'p-sig', set_code: 'c20', set_name: 'Commander 2020', rarity: 'common', collector_number: '3', type_line: 'Artifact', color_identity: [], mana_cost: '{2}', price_usd: 0.5, price_usd_foil: null },
      ],
      error: null,
    })
    queue('deck_cards', {
      data: [{ copy_id: 2, deck_id: 7, card_name: 'Sol Ring', ownership_status: 'original', decks: { name: 'Korvold' } }],
      error: null,
    })

    const res = await callGET({ rollup: 'true', pageSize: '1', page: '2' }) // name order: Arcane Signet, Sol Ring
    expect(res.status).toBe(200)
    const body = await res.json()

    expect(body.totalCount).toBe(2)
    expect(body.rows).toHaveLength(1)
    expect(body.rows[0]).toMatchObject({
      cardName: 'Sol Ring',
      quantity: 2,
      printingCount: 2,
      setName: '2 printings',
      price: 4.25,
      usedByCount: 1,
      usedByDecks: [{ deckId: 7, deckName: 'Korvold', role: 'original' }],
      addedAt: '2026-01-15T00:00:00Z',
    })
  })
})

describe('GET /api/collection/printings — Roll up In a deck and Hide basics', () => {
  beforeEach(() => {
    queues = {}
    orCalls = []
    mockAuthResult = { id: 'user-123' }
    mockGetLastRefreshTimestamp.mockResolvedValue('2026-09-01T00:00:00.000Z')
    mockIsPriceDataStale.mockResolvedValue(false)
  })

  function seed() {
    queue('user_copies', {
      data: [
        { id: 1, card_id: 10, printing_id: 'p-sol', finish: 'nonfoil', is_proxy: false, created_at: null, user_cards: { card_name: 'Sol Ring', oracle_id: 'o-sol' } },
        { id: 2, card_id: 20, printing_id: 'p-sig', finish: 'nonfoil', is_proxy: false, created_at: null, user_cards: { card_name: 'Arcane Signet', oracle_id: 'o-sig' } },
        { id: 3, card_id: 30, printing_id: 'p-for', finish: 'nonfoil', is_proxy: false, created_at: null, user_cards: { card_name: 'Forest', oracle_id: 'o-for' } },
      ],
      error: null,
      count: 3,
    })
    queue('ref_printings', {
      data: [
        { scryfall_id: 'p-sol', set_code: 'cmm', set_name: 'CMM', rarity: 'uncommon', collector_number: '1', type_line: 'Artifact', color_identity: [], mana_cost: '{1}', price_usd: 1, price_usd_foil: null },
        { scryfall_id: 'p-sig', set_code: 'c20', set_name: 'C20', rarity: 'common', collector_number: '3', type_line: 'Artifact', color_identity: [], mana_cost: '{2}', price_usd: 1, price_usd_foil: null },
        { scryfall_id: 'p-for', set_code: 'c20', set_name: 'C20', rarity: 'common', collector_number: '9', type_line: 'Basic Land — Forest', color_identity: ['G'], mana_cost: null, price_usd: 0.1, price_usd_foil: null },
      ],
      error: null,
    })
  }

  it('inDeck lists only cards with a copy in a deck', async () => {
    seed()
    queue('deck_cards', { data: [{ copy_id: 1 }], error: null, count: 1 })
    const body = await (await callGET({ rollup: 'true', inDeck: 'true', includeProxies: 'true' })).json()
    expect(body.rows.map((r: { cardName: string }) => r.cardName)).toEqual(['Sol Ring'])
  })

  it('hideBasic leaves out Basic cards', async () => {
    seed()
    const body = await (await callGET({ rollup: 'true', hideBasic: 'true', includeProxies: 'true' })).json()
    expect(body.rows.map((r: { cardName: string }) => r.cardName)).toEqual(['Arcane Signet', 'Sol Ring'])
  })
})

describe('GET /api/collection/printings — later batches reuse batch 1 (no full re-read per batch)', () => {
  beforeEach(() => {
    queues = {}
    orCalls = []
    clearFactlessCopyCache()
    mockAuthResult = { id: 'user-123' }
    mockGetLastRefreshTimestamp.mockResolvedValue(null)
    mockIsPriceDataStale.mockResolvedValue(false)
  })

  const card = (id: number, name: string) => ({
    id, card_id: id, printing_id: `p-${id}`, finish: 'nonfoil', is_proxy: false, created_at: null,
    user_cards: { card_name: name, oracle_id: `o-${id}` },
  })
  const printing = (id: number) => ({
    scryfall_id: `p-${id}`, set_code: 's', set_name: 'Set', rarity: 'common', collector_number: '1',
    type_line: 'Artifact', color_identity: [], mana_cost: null, price_usd: id, price_usd_foil: null,
  })

  it('Roll up batch 2 with batch 1\'s snapshot reads no copies again; a missing snapshot reads fresh', async () => {
    queue('user_copies', { data: [card(1, 'Arcane Signet'), card(2, 'Sol Ring')], error: null, count: 2 })
    queue('ref_printings', { data: [printing(1), printing(2)], error: null })
    const first = await (await callGET({ rollup: 'true', sort: 'price', pageSize: '1' })).json()
    expect(first.rows.map((r: { cardName: string }) => r.cardName)).toEqual(['Arcane Signet'])
    expect(first.snapshot).toEqual(expect.any(String))

    // Nothing queued for user_copies: a re-read would find an empty collection.
    const second = await (await callGET({ rollup: 'true', sort: 'price', pageSize: '1', page: '2', snapshot: first.snapshot })).json()
    expect(second).toMatchObject({ totalCount: 2, snapshot: first.snapshot })
    expect(second.rows.map((r: { cardName: string }) => r.cardName)).toEqual(['Sol Ring'])

    // Another filter cannot borrow it: it reads fresh (here: nothing).
    const other = await (await callGET({ rollup: 'true', sort: 'price', pageSize: '1', page: '2', snapshot: first.snapshot, includeProxies: 'true' })).json()
    expect(other.totalCount).toBe(0)
  })
})

describe('GET /api/collection/printings — sorting runs over every page', () => {
  beforeEach(() => {
    queues = {}
    orCalls = []
    clearFactlessCopyCache()
    mockAuthResult = { id: 'user-123' }
    mockGetLastRefreshTimestamp.mockResolvedValue(null)
    mockIsPriceDataStale.mockResolvedValue(false)
  })

  const copy = (id: number, cardId: number, name: string, printing: string) => ({
    id, card_id: cardId, printing_id: printing, finish: 'nonfoil', is_proxy: false, created_at: null,
    user_cards: { card_name: name, oracle_id: `o-${cardId}` },
  })
  const printing = (id: string) => ({
    scryfall_id: id, set_code: 'x', set_name: 'X', rarity: 'common', collector_number: '1', type_line: 'Artifact',
    color_identity: [], mana_cost: null, price_usd: 1, price_usd_foil: null,
  })

  it('Qty puts the card owned most times first, even when it sorts last by name', async () => {
    queue('user_copies', {
      data: [
        copy(1, 1, 'Arcane Signet', 'p-a'),
        copy(2, 2, 'Sol Ring', 'p-s'),
        copy(3, 3, 'Mind Stone', 'p-m'),
        copy(4, 2, 'Sol Ring', 'p-s'),
        copy(5, 2, 'Sol Ring', 'p-s'),
      ],
      error: null,
    })
    queue('ref_printings', { data: [printing('p-a'), printing('p-s'), printing('p-m')], error: null })

    const res = await callGET({ sort: 'quantity', sortDir: 'desc', pageSize: '3', page: '1' })
    const body = await res.json()

    expect(body.totalCount).toBe(3)
    expect(body.rows).toHaveLength(3)
    expect(body.rows[0]).toMatchObject({ cardName: 'Sol Ring', quantity: 3 })
  })

  it('Qty ascending puts single copies first and keeps equal ones in name order', async () => {
    queue('user_copies', {
      data: [copy(1, 2, 'Sol Ring', 'p-s'), copy(2, 2, 'Sol Ring', 'p-s'), copy(3, 3, 'Mind Stone', 'p-m'), copy(4, 1, 'Arcane Signet', 'p-a')],
      error: null,
    })
    queue('ref_printings', { data: [printing('p-a'), printing('p-s'), printing('p-m')], error: null })

    const body = await (await callGET({ sort: 'quantity', sortDir: 'asc' })).json()
    expect(body.rows.map((r: { cardName: string }) => r.cardName)).toEqual(['Arcane Signet', 'Mind Stone', 'Sol Ring'])
  })
})
