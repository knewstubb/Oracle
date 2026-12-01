import { describe, it, expect, vi } from 'vitest'
import { pickPrice, totalOf, freshness, type PriceRow } from '../pricing'
import { parseListings, fetchListings, fetchBatch, isFetchEnabled, MIN_INTERVAL_MS, type FetchOutcome } from '../fetcher'

const row = (o: Partial<PriceRow>): PriceRow => ({
  oracle_id: 'o1', store_id: 1, price_nzd_cents: 500, in_stock: true, finish: null, printing_id: null, listing_url: null, fetched_at: '2026-12-01T00:00:00Z', ...o,
})
const want = { oracle_id: 'o1', quantity: 2, finish: null, printing_id: null }

describe('pickPrice', () => {
  it('prefers Auckland even when pricier, and flags cheaper elsewhere', () => {
    const p = pickPrice(want, [row({ store_id: 1, price_nzd_cents: 800 }), row({ store_id: 2, price_nzd_cents: 500 })], new Set([1]))
    expect(p).toMatchObject({ state: 'auckland', cents: 800, cheaperElsewhereCents: 500 })
  })
  it('falls back to cheapest elsewhere when no Auckland store has it', () => {
    const p = pickPrice(want, [row({ store_id: 2, price_nzd_cents: 700 }), row({ store_id: 3, price_nzd_cents: 600 })], new Set([1]))
    expect(p).toMatchObject({ state: 'elsewhere', cents: 600, storeId: 3 })
  })
  it('ignores out-of-stock and wrong-finish listings', () => {
    const p = pickPrice({ ...want, finish: 'foil' }, [row({ in_stock: false, price_nzd_cents: 100 }), row({ finish: 'nonfoil', price_nzd_cents: 200 }), row({ finish: 'foil', price_nzd_cents: 900 })], new Set())
    expect(p.cents).toBe(900)
  })
  it('reports none with no rows', () => {
    expect(pickPrice(want, [], new Set()).state).toBe('none')
  })
})

describe('totalOf / freshness', () => {
  it('totals priced cards by quantity and counts the unpriced', () => {
    const priced = pickPrice(want, [row({})], new Set())
    const none = pickPrice(want, [], new Set())
    expect(totalOf([{ quantity: 2, price: priced }, { quantity: 1, price: none }])).toEqual({ cents: 1000, pricedCount: 1, unpricedCount: 1 })
  })
  it('buckets ages', () => {
    const now = Date.parse('2026-12-10T00:00:00Z')
    expect(freshness('2026-12-09T20:00:00Z', now)).toBe('fresh')
    expect(freshness('2026-12-08T00:00:00Z', now)).toBe('dated')
    expect(freshness('2026-12-01T00:00:00Z', now)).toBe('stale')
    expect(freshness(null, now)).toBe('none')
  })
})

describe('fetcher', () => {
  it('is off by default and never calls the network', async () => {
    const f = vi.fn()
    expect(isFetchEnabled({})).toBe(false)
    expect(await fetchListings('Sol Ring', f as unknown as typeof fetch, {})).toEqual({ ok: false, reason: 'disabled', stop: true })
    expect(f).not.toHaveBeenCalled()
  })
  it('stops on 429 and sends the polite user agent', async () => {
    const f = vi.fn().mockResolvedValue({ status: 429, ok: false })
    const env = { WISHLIST_PRICE_FETCH_ENABLED: 'true', MTGSINGLES_SEARCH_URL: 'https://example.test/s' }
    expect(await fetchListings('Sol Ring', f as unknown as typeof fetch, env)).toMatchObject({ reason: 'rate_limited', stop: true })
    expect(f.mock.calls[0][1].headers['User-Agent']).toMatch(/OracleApp/)
  })
  it('parses defensively', () => {
    expect(parseListings({ results: [{ store: 'A', price: 1.5 }, { nope: 1 }, null, { store: 'B', price: 'x' }] })).toHaveLength(1)
    expect(parseListings('junk')).toEqual([])
  })
  it('reads the real shop shape', () => {
    const l = parseListings([
      { store: 'NZ/CardMerchantNelson', title: 'Sol Ring', price: '$2.40', features: [], availableQty: null, url: 'u' },
      { store: 'NZ/FetchTcg', title: 'Sol Ring (0286)', price: '$3.10', features: ['Foil'], availableQty: 1 },
      { store: 'AU/Other', title: 'Sol Ring', price: '$1.00', features: [] },
      { store: 'NZ/X', title: 'Sol Ringer', price: '$1.00', features: [] },
    ], 'Sol Ring')
    expect(l.map((x) => [x.storeName, x.priceCents, x.finish])).toEqual([['Card Merchant Nelson', 240, 'nonfoil'], ['Fetch Tcg', 310, 'foil']])
  })
  it('spaces requests and stops the batch on a blocking error', async () => {
    const wait = vi.fn().mockResolvedValue(undefined)
    const seq: FetchOutcome[] = [{ ok: true, listings: [] }, { ok: false, reason: 'blocked', stop: true }]
    const fetcher = vi.fn(async () => seq.shift()!)
    const r = await fetchBatch(['a', 'b', 'c'], fetcher, wait)
    expect(wait).toHaveBeenCalledWith(MIN_INTERVAL_MS)
    expect(r.stoppedEarly).toBe(true)
    expect(r.failed).toEqual(['b', 'c'])
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})
