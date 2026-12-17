import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { COLLECTION_LANDING_FILTERS, collectionListQuery, readCollectionViewPreference } from '@/lib/collection-list-query'
import { prefetchScreen, shouldWarmScreens, warmOtherScreens } from '@/lib/screen-prefetch'
import { decksQueryOptions } from '@/lib/screen-queries'
import { useCollectionRollup } from '@/hooks/useCollectionRollup'
import { useCollectionPrintings } from '@/hooks/useCollectionPrintings'

const page = { rows: [{ cardDefinitionId: 1, printingId: 'p1' }], totalCount: 1, page: 1, isPriceStale: false }
let fetchMock: ReturnType<typeof vi.fn>
const calls = () => fetchMock.mock.calls.map((c) => String(c[0]))
const callsTo = (path: string) => calls().filter((u) => u.startsWith(path)).length

function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone && query.includes('max-width'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

const realMatchMedia = window.matchMedia
let qc: QueryClient
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>

beforeEach(() => {
  localStorage.clear()
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 5 * 60 * 1000 } } })
  fetchMock = vi.fn(async (url: string) => {
    const body = url.startsWith('/api/decks') && !url.startsWith('/api/decks/details')
      ? { decks: [], folders: [], hasCollection: true }
      : url.startsWith('/api/collection/rollup') || url.startsWith('/api/collection/printings')
        ? page
        : {}
    return new Response(JSON.stringify(body), { status: 200 })
  })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
  window.matchMedia = realMatchMedia
  qc.clear()
})

describe('collectionListQuery', () => {
  const base = { ...COLLECTION_LANDING_FILTERS, viewMode: 'grid' as const, rollup: false, binderKey: null }
  it('Full collection grid loads the card rollup', () => {
    expect(collectionListQuery(base).isPrintingView).toBe(false)
  })
  it('a binder always loads its own rows, proxies included', () => {
    const q = collectionListQuery({ ...base, binderKey: 'unsorted' })
    expect(q.isPrintingView).toBe(true)
    expect(q.printing.includeProxies).toBe(true)
    expect(q.printing.location).not.toBeNull()
  })
  it('list with Roll up on counts proxies', () => {
    const q = collectionListQuery({ ...base, viewMode: 'list', rollup: true })
    expect(q.rolledUp).toBe(true)
    expect(q.printing.includeProxies).toBe(true)
  })
})

describe('prefetchScreen', () => {
  it('desktop Collection: the screen then reads the prefetched card list without asking again', async () => {
    setPhone(false)
    await prefetchScreen(qc, '/collection')
    expect(callsTo('/api/collection/rollup')).toBe(1)
    // Only the totals request; the row list on desktop is the card rollup.
    expect(callsTo('/api/collection/printings')).toBe(1)

    const { viewMode, rollup } = readCollectionViewPreference('')
    const params = collectionListQuery({ ...COLLECTION_LANDING_FILTERS, viewMode, rollup, binderKey: null }).rollupList
    const { result } = renderHook(() => useCollectionRollup(params), { wrapper })
    expect(result.current.isLoading).toBe(false)
    expect(result.current.rows).toHaveLength(1)
    expect(callsTo('/api/collection/rollup')).toBe(1)
  })

  it('phone Collection: prefetches the list rows the phone screen opens with', async () => {
    setPhone(true)
    await prefetchScreen(qc, '/collection')
    expect(callsTo('/api/collection/rollup')).toBe(0)
    expect(callsTo('/api/collection/printings')).toBe(2) // rows + totals
    const before = callsTo('/api/collection/printings')

    const { viewMode, rollup } = readCollectionViewPreference('')
    expect(viewMode).toBe('list')
    const params = collectionListQuery({ ...COLLECTION_LANDING_FILTERS, viewMode, rollup, binderKey: null }).printing
    const { result } = renderHook(() => useCollectionPrintings(params), { wrapper })
    expect(result.current.isLoading).toBe(false)
    expect(callsTo('/api/collection/printings')).toBe(before)
  })

  it('does not refetch fresh data, but still refetches after an edit invalidates it', async () => {
    await prefetchScreen(qc, '/')
    expect(callsTo('/api/decks/details')).toBe(1)
    const decks = callsTo('/api/decks') - 1
    await prefetchScreen(qc, '/')
    expect(callsTo('/api/decks') - callsTo('/api/decks/details')).toBe(decks)

    await qc.invalidateQueries({ queryKey: decksQueryOptions().queryKey, refetchType: 'none' })
    await prefetchScreen(qc, '/')
    expect(callsTo('/api/decks') - callsTo('/api/decks/details')).toBe(decks + 1)
  })

  it('Wishlist: fills the entries the wishlist screen reads', async () => {
    await prefetchScreen(qc, '/wishlist')
    expect(calls().sort()).toEqual(['/api/wishlist', '/api/wishlist/short', '/api/wishlist/stores'])
    const { result } = renderHook(() => useQuery({ queryKey: ['wishlist-short'], queryFn: () => Promise.reject(new Error('should not fetch')) }), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
  })
})

describe('background warm-up', () => {
  it('skips sign-in pages, hidden tabs, Data Saver and 2G', () => {
    expect(shouldWarmScreens('/', undefined, false)).toBe(true)
    expect(shouldWarmScreens('/login', undefined, false)).toBe(false)
    expect(shouldWarmScreens('/oauth/consent', undefined, false)).toBe(false)
    expect(shouldWarmScreens('/', undefined, true)).toBe(false)
    expect(shouldWarmScreens('/', { connection: { saveData: true } }, false)).toBe(false)
    expect(shouldWarmScreens('/', { connection: { effectiveType: '2g' } }, false)).toBe(false)
  })

  it('warms the other main screens, not the one already open', async () => {
    await warmOtherScreens(qc, '/decks/12')
    expect(callsTo('/api/decks')).toBe(0)
    expect(callsTo('/api/collection/rollup')).toBe(1)
    expect(callsTo('/api/wishlist')).toBeGreaterThan(0)
  })
})
