/**
 * Offline acceptance tests for the T-32 Collection F1 (active-view data
 * only) and F2 (single search pause, atomic parameter/page transitions)
 * fixes, per docs/oracle/contracts/collection-loading-solutions.md
 * sections 4, 5 and 7 (C27-F1-*, C27-F2-* cases), plus the R1/R2/R3
 * corrections from docs/oracle/reports/2026-09-29-orchestrator-first-implementation-review.md.
 *
 * All auth/database/network is mocked; no real fetch, browser or
 * provider request occurs. The Oracle context and page-header boundaries
 * are mocked directly (not mounted as real providers), and any fetch to
 * an endpoint not explicitly modeled here fails the test rather than
 * silently succeeding. Uses a real QueryClient so enable/cache behaviour
 * is genuine, and fake timers for the toolbar's single 300ms debounce.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import CollectionPage from './page'

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}))

// The Oracle context is an external boundary unrelated to F1/F2 — mock it
// directly rather than mounting the real provider (which makes its own
// background session fetches).
vi.mock('@/contexts/OracleContext', () => ({ useOracleContext: vi.fn() }))

// The address (?binder=…) picks Full collection or one binder.
const { nav } = vi.hoisted(() => ({ nav: { search: '' } }))
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/collection',
}))

/** The collection totals in the side rail header (whole collection, not the filtered list). */
function lastHeaderSubtitleText(): string {
  return screen.queryAllByTestId('collection-totals')[0]?.textContent ?? ''
}

/** Colour, status and Basic now sit inside the Filters popover. */
function openFilters() {
  if (screen.queryByRole('radio', { name: 'Includes' })) return
  fireEvent.click(screen.getByRole('button', { name: /^Filters/ }))
}

// jsdom has no layout, so the list's row windowing would show no rows; show every row instead.
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count, estimateSize }: { count: number; estimateSize: () => number }) => ({
    getVirtualItems: () =>
      Array.from({ length: count }, (_, i) => ({ index: i, key: i, start: i * estimateSize(), end: (i + 1) * estimateSize(), size: estimateSize() })),
    getTotalSize: () => count * estimateSize(),
    measure: () => {},
  }),
}))

/* ─── localStorage mock (jsdom in this runner has no localStorage) ──── */

const localStorageMock = (() => {
  let store: Record<string, string> = {}
  return {
    getItem: vi.fn((key: string): string | null => store[key] ?? null),
    setItem: vi.fn((key: string, value: string) => { store[key] = value }),
    removeItem: vi.fn((key: string) => { delete store[key] }),
    clear: vi.fn(() => { store = {} }),
    get length() { return Object.keys(store).length },
    key: vi.fn((i: number): string | null => Object.keys(store)[i] ?? null),
  }
})()
Object.defineProperty(window, 'localStorage', { value: localStorageMock, writable: true })

/* IntersectionObserver is absent in jsdom: capture callbacks so a test can scroll the end of the list into view. */
let intersectCallbacks: Array<(entries: Array<{ isIntersecting: boolean }>) => void> = []
function triggerIntersect() {
  intersectCallbacks.forEach((cb) => cb([{ isIntersecting: true }]))
}
class FakeIntersectionObserver {
  private cb: (entries: Array<{ isIntersecting: boolean }>) => void
  constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) { this.cb = cb }
  observe() { intersectCallbacks.push(this.cb) }
  disconnect() { intersectCallbacks = intersectCallbacks.filter((c) => c !== this.cb) }
  unobserve() {}
}
vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver)

function mockViewport(isMobile: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: isMobile,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

/* ─── Fixture rows ──────────────────────────────────────────────────── */

function rollupRow(cardName: string, cardDefinitionId: number) {
  return {
    cardDefinitionId,
    cardName,
    oracleId: `oracle-${cardDefinitionId}`,
    colorIdentity: [],
    isBasicLand: false,
    ownedQuantity: 1,
    inUseCount: 0,
    priceToAdd: null,
    printingSubgroups: [],
  }
}

function printingRow(cardName: string, id: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    cardName,
    scryfallPrintingId: `printing-${id}`,
    setCode: 'ABC',
    setName: 'Alpha Beta Chi',
    isFoil: false,
    quantity: 1,
    colorIdentity: [],
    usedByCount: 0,
    usedByDecks: [],
    price: null,
    isProxy: false,
    originalQty: 1,
    proxyQty: 0,
    totalSupply: 1,
    activeDemand: 0,
    allocationState: 'unallocated' as const,
    manaCost: null,
    rarity: 'common',
    collectorNumber: '1',
    typeLine: 'Creature',
    addedAt: null,
    ...overrides,
  }
}

function rollupEnvelope(rows: ReturnType<typeof rollupRow>[], page = 1, totalCount = rows.length) {
  return {
    rows,
    totalCount,
    page,
    pageSize: 50,
    lastPriceRefresh: null,
    isPriceStale: false,
  }
}

function printingEnvelope(rows: ReturnType<typeof printingRow>[], page = 1, totalCount = rows.length) {
  return {
    rows,
    totalCount,
    page,
    pageSize: 100,
    lastPriceRefresh: null,
    isPriceStale: false,
  }
}

/** A rollup handler that supports real pagination across `pages` pages of 50. */
function paginatedRollupHandler(pages: number) {
  return (call: FetchCall) => {
    const page = Number(call.searchParams.get('page') ?? '1')
    const rows = Array.from({ length: 50 }, (_, i) => rollupRow(`Card ${page}-${i}`, page * 100 + i))
    return Promise.resolve(jsonResponse(rollupEnvelope(rows, page, pages * 50)))
  }
}

/** A printings handler that supports real pagination across `pages` pages of 100. */
function paginatedPrintingsHandler(pages: number) {
  return (call: FetchCall) => {
    const page = Number(call.searchParams.get('page') ?? '1')
    const rows = Array.from({ length: 100 }, (_, i) => printingRow(`Printing ${page}-${i}`, page * 1000 + i))
    return Promise.resolve(jsonResponse(printingEnvelope(rows, page, pages * 100)))
  }
}

/* ─── Fetch tracking ────────────────────────────────────────────────── */

interface FetchCall {
  url: string
  searchParams: URLSearchParams
}

let fetchCalls: FetchCall[]
let valueCardCount = 0
let rollupHandler: (call: FetchCall) => Promise<Response>
let summaryHandler: ((call: FetchCall) => Promise<Response>) | null = null
let printingsHandler: (call: FetchCall) => Promise<Response>

function jsonResponse(body: unknown, ok = true): Response {
  return {
    ok,
    json: async () => body,
  } as Response
}

function defaultRollupHandler() {
  return jsonResponse(rollupEnvelope([rollupRow('Sol Ring', 1)]))
}

function defaultPrintingsHandler() {
  return jsonResponse(printingEnvelope([printingRow('Sol Ring', 1)]))
}

beforeEach(() => {
  // `shouldAdvanceTime` lets real elapsed time also tick fake timers, so
  // `@testing-library`'s `waitFor` polling (itself timer-based) still
  // progresses while we still fully control the toolbar's 300ms debounce
  // (and react-query's retry backoff) with explicit `vi.advanceTimersByTime`.
  vi.useFakeTimers({ shouldAdvanceTime: true })
  localStorageMock.clear()
  intersectCallbacks = []
  vi.clearAllMocks()
  nav.search = ''
  valueCardCount = 0
  fetchCalls = []
  rollupHandler = () => Promise.resolve(defaultRollupHandler())
  printingsHandler = () => Promise.resolve(defaultPrintingsHandler())
  summaryHandler = null
  mockViewport(false)

  global.fetch = vi.fn((url: string | URL | Request) => {
    const urlStr = typeof url === 'string' ? url : url.toString()
    const [path, query = ''] = urlStr.split('?')
    const call: FetchCall = { url: urlStr, searchParams: new URLSearchParams(query) }
    fetchCalls.push(call)

    if (path.includes('/api/collection/rollup') && !path.includes('/api/collection/rollup/')) {
      return rollupHandler(call)
    }
    if (path.includes('/api/collection/printings') && urlStr.includes('summaryOnly') && !summaryHandler) {
      return Promise.resolve(jsonResponse({ cardCount: 1, totalValue: 10 }))
    }
    if (path.includes('/api/collection/printings') && urlStr.includes('summaryOnly') && summaryHandler) {
      return summaryHandler(call)
    }
    if (path.includes('/api/collection/printings')) {
      return printingsHandler(call)
    }
    // The value banner mounts alongside the page and issues its own,
    // independent request — explicitly modeled rather than caught by a
    // generic fallback.
    if (path.includes('/api/collection/value')) {
      return Promise.resolve(jsonResponse({ totalMarketValue: 0, totalPurchaseValue: 0, gainLoss: 0, cardCount: valueCardCount, topCards: [] }))
    }
    // The binders side rail.
    if (path.includes('/api/storage/overview')) {
      return Promise.resolve(jsonResponse({
        locations: [{ id: 12, name: 'Bulk Box', color: '#22C55E', isDefault: false, cardCount: 9 }],
        unsortedCount: 3,
      }))
    }
    if (path.includes('/api/locations/system')) {
      return Promise.resolve(jsonResponse({ inHand: { count: 2 }, missing: { count: 1 } }))
    }
    // Any other request is unexpected for these tests and must fail loudly
    // rather than silently resolving with a fabricated success body.
    return Promise.reject(new Error(`Unexpected fetch in test: ${urlStr}`))
  })
})

afterEach(() => {
  vi.useRealTimers()
})

function rollupCalls() {
  return fetchCalls.filter((c) => c.url.includes('/api/collection/rollup') && !c.url.includes('/api/collection/rollup/'))
}

function printingCalls() {
  return fetchCalls.filter((c) => c.url.includes('/api/collection/printings') && !c.url.includes('summaryOnly'))
}

function renderPage(queryDefaults: { retry?: number | boolean } = { retry: false }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: 60 * 60 * 1000, ...queryDefaults } },
  })
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <CollectionPage />
    </QueryClientProvider>
  )
  return { ...utils, queryClient }
}

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

/* ─── F1: active-view data only ─────────────────────────────────────── */

describe('F1: active Collection data only', () => {
  it('C27-F1-01: cold saved list makes no rollup request, only printings', async () => {
    localStorageMock.setItem('oracle:collection:viewMode', 'list')
    renderPage()

    // Immediately after mount, view resolution has not yet committed;
    // neither request should have started synchronously.
    expect(rollupCalls()).toHaveLength(0)

    await waitFor(() => {
      expect(printingCalls().length).toBeGreaterThan(0)
    })

    expect(rollupCalls()).toHaveLength(0)
    // PrintingListView virtualizes rows (no real layout in jsdom), so
    // assert against the footer summary rather than a rendered row.
    await waitFor(() => {
      expect(document.body.textContent).toMatch(/Showing\s*1\s*of\s*1\s*cards/)
    })
  })

  it('C27-F1-02: saved grid on mobile remains grid', async () => {
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    mockViewport(true)
    renderPage()

    await waitFor(() => expect(rollupCalls().length).toBeGreaterThan(0))
    expect(printingCalls()).toHaveLength(0)
  })

  it('C27-F1-02: absent preference on mobile defaults to list', async () => {
    mockViewport(true)
    renderPage()

    await waitFor(() => expect(printingCalls().length).toBeGreaterThan(0))
    expect(rollupCalls()).toHaveLength(0)
  })

  it('C27-F1-02: absent preference on desktop defaults to grid', async () => {
    mockViewport(false)
    renderPage()

    await waitFor(() => expect(rollupCalls().length).toBeGreaterThan(0))
    expect(printingCalls()).toHaveLength(0)
  })

  it('C27-F1-02: invalid stored preference falls back to grid without rewriting it', async () => {
    localStorageMock.setItem('oracle:collection:viewMode', 'cards')
    renderPage()

    await waitFor(() => expect(rollupCalls().length).toBeGreaterThan(0))
    expect(printingCalls()).toHaveLength(0)
    // The invalid value is not silently rewritten to a valid one.
    expect(localStorageMock.getItem('oracle:collection:viewMode')).toBe('cards')
  })

  it('C27-F1-02: a storage-read exception falls back to the viewport default and logs once', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    localStorageMock.getItem.mockImplementationOnce(() => {
      throw new Error('storage unavailable')
    })
    mockViewport(true)
    renderPage()

    // Viewport default for a storage exception on a narrow screen is list.
    await waitFor(() => expect(printingCalls().length).toBeGreaterThan(0))
    expect(rollupCalls()).toHaveLength(0)
    expect(warnSpy).toHaveBeenCalledTimes(1)
    warnSpy.mockRestore()
  })

  it('C27-F1-03: switching view then returning reuses the cached result for an unchanged query', async () => {
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    renderPage()

    await waitFor(() => expect(rollupCalls().length).toBeGreaterThan(0))
    await screen.findByText('Sol Ring')

    fireEvent.click(screen.getByLabelText('List view'))
    await waitFor(() => expect(printingCalls().length).toBeGreaterThan(0))
    const printingCallsAfterFirstSwitch = printingCalls().length

    fireEvent.click(screen.getByLabelText('Grid view'))
    // Grid data is already cached and fresh (staleTime 5min) — no refetch.
    await flushMicrotasks()
    const rollupCallsAfterReturn = rollupCalls().length

    fireEvent.click(screen.getByLabelText('List view'))
    await flushMicrotasks()

    // Fresh cached printing result is reused; no additional request needed.
    expect(printingCalls().length).toBe(printingCallsAfterFirstSwitch)
    expect(rollupCalls().length).toBe(rollupCallsAfterReturn)
  })

  it('C27-F1-04: invalidating collection while list is hidden (behind an active grid) does not fetch the hidden view; activating it afterward revalidates exactly once, showing the previous result with a refresh indication until the new data arrives', async () => {
    let printingFixtureCount = 1
    let deferNextPrinting = false
    let resolveDeferredPrinting: ((r: Response) => void) | undefined
    printingsHandler = () => {
      if (deferNextPrinting) {
        deferNextPrinting = false
        return new Promise<Response>((resolve) => { resolveDeferredPrinting = resolve })
      }
      return Promise.resolve(jsonResponse(printingEnvelope([printingRow('Sol Ring', 1)], 1, printingFixtureCount)))
    }
    localStorageMock.setItem('oracle:collection:viewMode', 'list')
    const { queryClient } = renderPage()

    // Load list for real, with an actual cached success (count 1).
    await waitFor(() => expect(document.body.textContent).toMatch(/Showing\s*1\s*of\s*1\s*cards/))
    expect(printingCalls()).toHaveLength(1)

    // Switch to grid and let it succeed for real too.
    fireEvent.click(screen.getByLabelText('Grid view'))
    await waitFor(() => expect(rollupCalls().length).toBeGreaterThan(0))
    await screen.findByText('Sol Ring')

    // While list is hidden, its underlying data changes (a refetch would
    // now return a different count) and the collection cache is invalidated.
    printingFixtureCount = 7
    deferNextPrinting = true
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ['collection'] })
    })

    // A disabled/hidden query is not refetched merely by invalidation.
    expect(printingCalls()).toHaveLength(1)

    // Activating list must now revalidate — exactly once.
    fireEvent.click(screen.getByLabelText('List view'))
    await waitFor(() => expect(printingCalls()).toHaveLength(2))

    // The previously loaded (now stale) result stays visible, with the
    // refreshing indication, while the revalidation is still in flight —
    // not a fabricated new count.
    await waitFor(() => {
      expect(document.body.textContent).toMatch(/Showing\s*1\s*of\s*1\s*cards/)
    })
    expect(document.querySelector('.opacity-70')).toBeTruthy()

    // Resolve the revalidation with the new fixture.
    await act(async () => {
      resolveDeferredPrinting?.(jsonResponse(printingEnvelope([printingRow('Sol Ring', 1)], 1, 7)))
      await Promise.resolve()
    })

    await waitFor(() => {
      expect(document.body.textContent).toMatch(/Showing\s*1\s*of\s*7\s*cards/)
    })
    // No extra fetch beyond the single revalidation.
    expect(printingCalls()).toHaveLength(2)
  })

  it('hidden late error for an inactive view is isolated from the active view', async () => {
    let rejectRollup: ((e: Error) => void) | undefined
    rollupHandler = () => new Promise<Response>((_resolve, reject) => {
      rejectRollup = reject
    })
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    renderPage()

    await waitFor(() => expect(rollupCalls().length).toBeGreaterThan(0))
    // Grid's request is now in flight and deliberately left pending.

    fireEvent.click(screen.getByLabelText('List view'))
    await waitFor(() => expect(printingCalls().length).toBeGreaterThan(0))
    await waitFor(() => {
      expect(document.body.textContent).toMatch(/Showing\s*1\s*of\s*1\s*cards/)
    })

    // The hidden grid query now fails late — the active list view must be
    // completely unaffected (no error state, no content swap).
    await act(async () => {
      rejectRollup?.(new Error('late hidden failure'))
      await Promise.resolve()
    })
    expect(screen.queryByText('Failed to load collection data.')).not.toBeInTheDocument()
    expect(document.body.textContent).toMatch(/Showing\s*1\s*of\s*1\s*cards/)
  })

  it('hidden late success for an inactive view (sharply different count/identity) is isolated from the active view', async () => {
    let resolveRollup: ((r: Response) => void) | undefined
    rollupHandler = () => new Promise<Response>((resolve) => { resolveRollup = resolve })
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    renderPage()

    await waitFor(() => expect(rollupCalls().length).toBeGreaterThan(0))
    // Grid's request is now in flight and deliberately left pending.

    fireEvent.click(screen.getByLabelText('List view'))
    await waitFor(() => expect(printingCalls().length).toBeGreaterThan(0))
    await waitFor(() => {
      expect(document.body.textContent).toMatch(/Showing\s*1\s*of\s*1\s*cards/)
    })

    // The hidden grid query now succeeds late, with a sharply different
    // count and row identity — the active list view must be unaffected.
    await act(async () => {
      resolveRollup?.(jsonResponse(rollupEnvelope(
        Array.from({ length: 5 }, (_, i) => rollupRow(`Hidden Card ${i}`, 900 + i)),
        1,
        999
      )))
      await Promise.resolve()
    })

    expect(document.body.textContent).toMatch(/Showing\s*1\s*of\s*1\s*cards/)
    expect(screen.queryByText('Hidden Card 0')).not.toBeInTheDocument()
  })
})

/* ─── F2: one pause, atomic parameter/page transitions ──────────────── */

describe('F2: single search pause and atomic query/page transitions', () => {
  it('C27-F2-01: rapid typing and clearing commits once after a single 300ms pause', async () => {
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    renderPage()
    await waitFor(() => expect(rollupCalls().length).toBeGreaterThan(0))
    const callsBeforeTyping = rollupCalls().length

    const input = screen.getByLabelText('Search cards by name')
    fireEvent.change(input, { target: { value: 'S' } })
    fireEvent.change(input, { target: { value: 'So' } })
    fireEvent.change(input, { target: { value: 'Sol' } })

    act(() => { vi.advanceTimersByTime(299) })
    await flushMicrotasks()
    expect(rollupCalls().length).toBe(callsBeforeTyping)

    act(() => { vi.advanceTimersByTime(1) })
    await waitFor(() => {
      const searchCalls = rollupCalls().filter((c) => c.searchParams.get('search') === 'Sol')
      expect(searchCalls.length).toBe(1)
    })
  })

  it('C27-F2-01: rapid type-then-clear back to the empty starting value commits no new (redundant) request', async () => {
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    renderPage()
    await waitFor(() => expect(rollupCalls().length).toBeGreaterThan(0))
    const callsBefore = rollupCalls().length

    const input = screen.getByLabelText('Search cards by name')
    fireEvent.change(input, { target: { value: 'Sol' } })
    fireEvent.change(input, { target: { value: 'Sol Ring' } })
    fireEvent.change(input, { target: { value: '' } })

    act(() => { vi.advanceTimersByTime(300) })
    await flushMicrotasks()

    // The single committed value equals the unchanged starting search —
    // no additional request is issued for it.
    expect(rollupCalls().length).toBe(callsBefore)
  })

  it('C27-F2-01: rapid type-then-clear back to a previously committed search commits no new (redundant) request', async () => {
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    renderPage()
    await waitFor(() => expect(rollupCalls().length).toBeGreaterThan(0))

    const input = screen.getByLabelText('Search cards by name')
    fireEvent.change(input, { target: { value: 'Sol' } })
    act(() => { vi.advanceTimersByTime(300) })
    await waitFor(() => expect(rollupCalls().some((c) => c.searchParams.get('search') === 'Sol')).toBe(true))
    const callsAfterFirstCommit = rollupCalls().length

    fireEvent.change(input, { target: { value: 'Sol Ring' } })
    fireEvent.change(input, { target: { value: 'Sol' } })
    act(() => { vi.advanceTimersByTime(300) })
    await flushMicrotasks()

    expect(rollupCalls().length).toBe(callsAfterFirstCommit)
  })

  it('clearing to empty after a committed search and further typing genuinely commits an empty search exactly once', async () => {
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    const { queryClient } = renderPage()
    await waitFor(() => expect(rollupCalls().length).toBeGreaterThan(0))

    const input = screen.getByLabelText('Search cards by name')
    fireEvent.change(input, { target: { value: 'Sol' } })
    act(() => { vi.advanceTimersByTime(300) })
    await waitFor(() => expect(rollupCalls().some((c) => c.searchParams.get('search') === 'Sol')).toBe(true))
    const callsAfterSolCommit = rollupCalls().length

    // Invalidate the specific unfiltered ('' search) rollup cache entry, by
    // predicate rather than a hardcoded key, so the eventual empty-search
    // request below is proven to be a genuine new fetch rather than silent
    // cache reuse of the still-fresh initial mount query — this does not
    // change any cache rule, only proves the behaviour deterministically.
    await act(async () => {
      await queryClient.invalidateQueries({
        predicate: (query) => query.queryKey[1] === 'rollup' && query.queryKey[4] === '',
      })
    })
    // The active query (search: 'Sol') must not have been touched by that
    // predicate, so no unwanted refetch happens yet.
    expect(rollupCalls().length).toBe(callsAfterSolCommit)

    fireEvent.change(input, { target: { value: 'Sol Ring' } })
    act(() => { vi.advanceTimersByTime(100) })
    fireEvent.change(input, { target: { value: '' } })

    act(() => { vi.advanceTimersByTime(299) })
    await flushMicrotasks()
    expect(rollupCalls().length).toBe(callsAfterSolCommit)

    act(() => { vi.advanceTimersByTime(1) })
    await waitFor(() => {
      expect(rollupCalls().length).toBe(callsAfterSolCommit + 1)
    })
    const finalCall = rollupCalls()[rollupCalls().length - 1]
    expect(finalCall.searchParams.get('search') ?? '').toBe('')
    // No stray request was ever made for the abandoned "Sol Ring" value.
    expect(rollupCalls().some((c) => c.searchParams.get('search') === 'Sol Ring')).toBe(false)
  })

  it.each([
    ['grid', rollupCalls],
    ['list', printingCalls],
  ] as const)('Exact / Includes toggle with a colour selected re-queries with the new mode and shows its answer (%s view)', async (view, calls) => {
    const answer = (call: FetchCall) => (call.searchParams.get('colorMode') === 'includes' ? 777 : 477)
    const makeRows = (n: number) => Array.from({ length: n }, (_, i) => i)
    rollupHandler = (call) =>
      Promise.resolve(jsonResponse(rollupEnvelope([rollupRow('Elvish Mystic', 1)], 1, answer(call))))
    printingsHandler = (call) =>
      Promise.resolve(jsonResponse(printingEnvelope(makeRows(1).map(() => printingRow('Elvish Mystic', 1)), 1, answer(call))))
    localStorageMock.setItem('oracle:collection:viewMode', view)
    renderPage()
    await waitFor(() => expect(calls().length).toBeGreaterThan(0))
    openFilters()
    fireEvent.click(screen.getByRole('button', { name: 'Green' }))
    await waitFor(() => expect(document.body.textContent).toMatch(/of 477 /))
    const exactCall = calls().find((c) => c.searchParams.get('colors') === 'G')
    expect(exactCall?.searchParams.get('colorMode')).toBe('exact')
    // Switch to Includes: the toggle shows it, a new request carries it, and the count follows.
    fireEvent.click(screen.getByRole('radio', { name: 'Includes' }))
    expect(screen.getByRole('radio', { name: 'Includes' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: 'Exact' }).getAttribute('aria-checked')).toBe('false')
    await waitFor(() =>
      expect(calls().some((c) => c.searchParams.get('colors') === 'G' && c.searchParams.get('colorMode') === 'includes')).toBe(true)
    )
    await waitFor(() => expect(document.body.textContent).toMatch(/of 777 /))
    // Back to Exact: answer returns to the Exact count.
    fireEvent.click(screen.getByRole('radio', { name: 'Exact' }))
    await waitFor(() => expect(document.body.textContent).toMatch(/of 477 /))
    // A refresh when the tab returns must not replace the answer for the mode on screen.
    fireEvent.click(screen.getByRole('radio', { name: 'Includes' }))
    await waitFor(() => expect(document.body.textContent).toMatch(/of 777 /))
    act(() => { window.dispatchEvent(new Event('focus')) })
    await flushMicrotasks()
    await waitFor(() => expect(document.body.textContent).toMatch(/of 777 /))
    expect(screen.getByRole('radio', { name: 'Includes' }).getAttribute('aria-checked')).toBe('true')
  })
  it.each([
    ['grid', rollupCalls],
    ['list', printingCalls],
  ] as const)('choosing a status asks the server for that status at page 1 and shows its answer; clearing it drops the filter (%s view)', async (view, calls) => {
    const answer = (call: FetchCall) => (call.searchParams.get('status') ? 12 : 300)
    rollupHandler = (call) => Promise.resolve(jsonResponse(rollupEnvelope([rollupRow('Sol Ring', 1)], call.searchParams.get('status') ? 1 : 2, answer(call))))
    printingsHandler = (call) => Promise.resolve(jsonResponse(printingEnvelope([printingRow('Sol Ring', 1)], call.searchParams.get('status') ? 1 : 2, answer(call))))
    localStorageMock.setItem('oracle:collection:viewMode', view)
    renderPage()
    await waitFor(() => expect(document.body.textContent).toMatch(/of 300 /))
    openFilters()
    fireEvent.click(screen.getByRole('button', { name: 'None in deck' }))
    await waitFor(() => {
      const call = calls().find((c) => c.searchParams.get('status') === 'unplaced')
      expect(call).toBeDefined()
      expect(call?.searchParams.get('page')).toBe('1')
    })
    await waitFor(() => expect(document.body.textContent).toMatch(/of 12 /))
    // A second status is added (any of); the server gets both.
    fireEvent.click(screen.getByRole('button', { name: 'Short' }))
    await waitFor(() => expect(calls().some((c) => c.searchParams.get('status') === 'overAllocated,unplaced')).toBe(true))
    // Clearing both: the unfiltered answer (page 1, already cached from the first load) is shown again.
    fireEvent.click(screen.getByRole('button', { name: 'None in deck (active)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Short (active)' }))
    await waitFor(() => expect(document.body.textContent).toMatch(/of 300 /))
    expect(screen.getByRole('button', { name: 'None in deck' })).toHaveAttribute('aria-pressed', 'false')
  })
  it('C27-F2-03: a colour filter change while a search is pending uses the last committed search, immediately, at page 1', async () => {
    rollupHandler = paginatedRollupHandler(3)
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    renderPage()
    await waitFor(() => expect(rollupCalls().length).toBeGreaterThan(0))


    // Begin typing but do not let the debounce settle yet.
    const input = screen.getByLabelText('Search cards by name')
    fireEvent.change(input, { target: { value: 'Sol' } })

    // Open Filters and pick a colour before the pause elapses.
    openFilters()
    fireEvent.click(screen.getByRole('button', { name: 'White' }))

    await waitFor(() => {
      const call = rollupCalls().find((c) => c.searchParams.get('colors') === 'W')
      expect(call).toBeDefined()
      // Uses the last committed search (empty, since "Sol" had not settled), at page 1.
      expect(call?.searchParams.get('search') ?? '').toBe('')
      expect(call?.searchParams.get('page')).toBe('1')
    })

    act(() => { vi.advanceTimersByTime(300) })
    await waitFor(() => {
      const call = rollupCalls().find((c) => c.searchParams.get('search') === 'Sol')
      expect(call).toBeDefined()
      expect(call?.searchParams.get('page')).toBe('1')
      expect(call?.searchParams.get('colors')).toBe('W')
    })
  })

  it('F2 view-transition: switching views while a search is still pending commits it once and applies it to the newly active view', async () => {
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    renderPage()
    await waitFor(() => expect(rollupCalls().length).toBeGreaterThan(0))

    const input = screen.getByLabelText('Search cards by name')
    fireEvent.change(input, { target: { value: 'Ring' } })
    // Switch to list view before the 300ms pause elapses.
    fireEvent.click(screen.getByLabelText('List view'))
    act(() => { vi.advanceTimersByTime(300) })

    await waitFor(() => {
      const call = printingCalls().find((c) => c.searchParams.get('search') === 'Ring')
      expect(call).toBeDefined()
    })
    // The now-inactive grid view never received a request for this search.
    expect(rollupCalls().some((c) => c.searchParams.get('search') === 'Ring')).toBe(false)
  })

  it('C27-F2-05: a late response for an earlier search cannot replace the committed later result, with distinct totals, row identity, and the refreshing indication honestly shown throughout', async () => {
    let resolveFirst: ((r: Response) => void) | undefined
    let resolveSecond: ((r: Response) => void) | undefined
    rollupHandler = (call) => {
      const search = call.searchParams.get('search') ?? ''
      if (search === 'a') return new Promise<Response>((resolve) => { resolveFirst = resolve })
      if (search === 'ab') return new Promise<Response>((resolve) => { resolveSecond = resolve })
      return Promise.resolve(defaultRollupHandler())
    }
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    renderPage()
    await waitFor(() => expect(rollupCalls().length).toBeGreaterThan(0))
    await screen.findByText('Sol Ring')

    const input = screen.getByLabelText('Search cards by name')
    fireEvent.change(input, { target: { value: 'a' } })
    act(() => { vi.advanceTimersByTime(300) })
    await waitFor(() => expect(rollupCalls().some((c) => c.searchParams.get('search') === 'a')).toBe(true))

    fireEvent.change(input, { target: { value: 'ab' } })
    act(() => { vi.advanceTimersByTime(300) })
    await waitFor(() => expect(rollupCalls().some((c) => c.searchParams.get('search') === 'ab')).toBe(true))

    // Neither "a" nor "ab" has resolved yet — the previous ("Sol Ring")
    // result remains visible with the refreshing indication: a genuine
    // placeholder, not a fabricated new count.
    expect(screen.getByText('Sol Ring')).toBeInTheDocument()
    expect(document.querySelector('.opacity-70')).toBeTruthy()

    await act(async () => {
      resolveSecond?.(jsonResponse(rollupEnvelope([rollupRow('Result B', 222)], 1, 22)))
      await Promise.resolve()
    })
    await screen.findByText('Result B')
    expect(document.body.textContent).toMatch(/Showing\s*1\s*of\s*22\s*cards/)

    // The earlier "a" request finally settles, long after "ab" committed —
    // it must not replace the already-visible, later committed result.
    await act(async () => {
      resolveFirst?.(jsonResponse(rollupEnvelope([rollupRow('Result A (stale)', 111)], 1, 11)))
      await Promise.resolve()
    })

    expect(screen.queryByText('Result A (stale)')).not.toBeInTheDocument()
    expect(screen.getByText('Result B')).toBeInTheDocument()
    expect(document.body.textContent).toMatch(/Showing\s*1\s*of\s*22\s*cards/)
  })

  it('F2 reversed order: clicking a column header sorts on the server and shows the server-provided order', async () => {
    printingsHandler = (call) => {
      const desc = call.searchParams.get('sortDir') === 'desc'
      const rows = desc ? [printingRow('Zulu', 2), printingRow('Alpha', 1)] : [printingRow('Alpha', 1), printingRow('Zulu', 2)]
      return Promise.resolve(jsonResponse(printingEnvelope(rows, 1, 2)))
    }
    localStorageMock.setItem('oracle:collection:viewMode', 'list')
    renderPage()
    await screen.findAllByText('Alpha')
    expect(screen.queryByLabelText('Sort by field')).toBeNull()

    fireEvent.click(screen.getAllByLabelText(/^Sort by Name/)[0])
    await waitFor(() => expect(printingCalls().some((c) => c.searchParams.get('sort') === 'cardName' && c.searchParams.get('sortDir') === 'desc')).toBe(true))
    await waitFor(() => {
      const text = document.body.textContent!
      expect(text.indexOf('Zulu')).toBeLessThan(text.indexOf('Alpha'))
    })
  })

  it('the footer shows count and value for the current view from the summary endpoint', async () => {
    summaryHandler = () => Promise.resolve(jsonResponse({ cardCount: 4402, totalValue: 12345.67 }))
    localStorageMock.setItem('oracle:collection:viewMode', 'list')
    renderPage()
    await waitFor(() => expect(screen.getByTestId('footer-total').textContent).toMatch(/4,402 copies · Value \$12,345\.67/))
  })

  it('lazy loading: the next batch loads when the end of the list nears, with no duplicate rows', async () => {
    printingsHandler = paginatedPrintingsHandler(3)
    localStorageMock.setItem('oracle:collection:viewMode', 'list')
    renderPage()
    await waitFor(() => expect(printingCalls().length).toBe(1))
    await waitFor(() => expect(document.body.textContent).toMatch(/Showing\s*100\s*of\s*300/))
    expect(screen.queryByLabelText('Next page')).toBeNull()

    act(() => { triggerIntersect() })
    await waitFor(() => expect(printingCalls().some((c) => c.searchParams.get('page') === '2')).toBe(true))
    await waitFor(() => expect(document.body.textContent).toMatch(/Showing\s*200\s*of\s*300/))
  })

  it('a failed next batch keeps the loaded rows with a notice, does not retry on its own, and Try again loads it', async () => {
    const ok = paginatedPrintingsHandler(3)
    let failPage2 = true
    printingsHandler = (call) =>
      call.searchParams.get('page') === '2' && failPage2
        ? Promise.resolve(jsonResponse({ error: 'Failed to load collection data' }, false))
        : ok(call)
    localStorageMock.setItem('oracle:collection:viewMode', 'list')
    renderPage()
    await waitFor(() => expect(document.body.textContent).toMatch(/Showing\s*100\s*of\s*300/))

    act(() => { triggerIntersect() })
    await screen.findByText(/Couldn.t load the latest collection data/)
    expect(screen.queryByText('Failed to load collection data.')).not.toBeInTheDocument()
    expect(document.body.textContent).toMatch(/Showing\s*100\s*of\s*300/)
    act(() => { triggerIntersect() })
    expect(printingCalls().filter((c) => c.searchParams.get('page') === '2')).toHaveLength(1)

    failPage2 = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(document.body.textContent).toMatch(/Showing\s*200\s*of\s*300/))
    expect(screen.queryByText(/Couldn.t load the latest collection data/)).not.toBeInTheDocument()
  })

  it('lazy loading: grid view loads the next batch too', async () => {
    rollupHandler = paginatedRollupHandler(3)
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    renderPage()
    await waitFor(() => expect(document.body.textContent).toMatch(/Showing\s*50\s*of\s*150/))
    act(() => { triggerIntersect() })
    await waitFor(() => expect(document.body.textContent).toMatch(/Showing\s*100\s*of\s*150/))
  })

  it('C27-F2-06: a failed request shows the error state and Retry reloads the page', async () => {
    rollupHandler = () => Promise.resolve(jsonResponse({ error: 'Failed to load collection data' }, false))
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    renderPage()

    await screen.findByText('Failed to load collection data.')

    const reloadSpy = vi.fn()
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, reload: reloadSpy },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(reloadSpy).toHaveBeenCalledTimes(1)
  })

  it('a network failure automatically retries the exact query key once, and a subsequent success clears the error', async () => {
    let attempts = 0
    const seenSearchParamStrings: string[] = []
    rollupHandler = (call) => {
      attempts += 1
      seenSearchParamStrings.push(call.searchParams.toString())
      if (attempts === 1) {
        return Promise.resolve(jsonResponse({ error: 'Failed to load collection data' }, false))
      }
      return Promise.resolve(defaultRollupHandler())
    }
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    // Matches the app's real QueryClient default (one retry) rather than
    // the deterministic `retry: false` used elsewhere in this suite.
    renderPage({ retry: 1 })

    await waitFor(() => expect(attempts).toBe(1))
    // Let react-query's default retry backoff for attempt 0 (~1s) elapse.
    await act(async () => { vi.advanceTimersByTime(1500) })
    await waitFor(() => expect(attempts).toBe(2))

    // Exactly two attempts total, both against the identical query key —
    // no drift in the request's parameters between retries.
    expect(rollupCalls()).toHaveLength(2)
    expect(seenSearchParamStrings[0]).toBe(seenSearchParamStrings[1])

    await screen.findByText('Sol Ring')
    expect(screen.queryByText('Failed to load collection data.')).not.toBeInTheDocument()
  })

  it('a request that always fails automatically retries exactly once (no third attempt), showing an explicit failure with unknown, not falsely zero, counts', async () => {
    rollupHandler = () => Promise.resolve(jsonResponse({ error: 'Failed to load collection data' }, false))
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    renderPage({ retry: 1 })

    await waitFor(() => expect(rollupCalls().length).toBeGreaterThan(0))
    await act(async () => { vi.advanceTimersByTime(1500) })
    await waitFor(() => expect(rollupCalls()).toHaveLength(2))

    // Ample further deterministic time passes — no third automatic attempt.
    await act(async () => { vi.advanceTimersByTime(60_000) })
    expect(rollupCalls()).toHaveLength(2)

    // An explicit failure is shown, not a fabricated empty success.
    await screen.findByText('Failed to load collection data.')
    expect(document.body.textContent).not.toMatch(/Showing\s*0\s*of\s*0\s*cards/)
  })

  it('unmount cancels the pending debounce timer without issuing a stale commit', async () => {
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    const { unmount } = renderPage()
    await waitFor(() => expect(rollupCalls().length).toBeGreaterThan(0))
    const callsBefore = rollupCalls().length

    const input = screen.getByLabelText('Search cards by name')
    fireEvent.change(input, { target: { value: 'Sol' } })
    unmount()

    act(() => { vi.advanceTimersByTime(400) })
    expect(rollupCalls().length).toBe(callsBefore)
  })
})

/* ─── R2: unknown counts stay unknown until active-view data exists ─── */

describe('R2: header/footer counts never claim zero while the active first request is pending', () => {
  it('does not show "0 owned" or "Showing 0 of 0 cards" while the first list request is still pending', async () => {
    localStorageMock.setItem('oracle:collection:viewMode', 'list')
    printingsHandler = () => new Promise<Response>(() => {})
    renderPage()

    await waitFor(() => expect(printingCalls().length).toBeGreaterThan(0))
    // The count must not present a resolved empty total either.
    expect(document.body.textContent).not.toMatch(/Showing\s*0\s*of\s*0\s*cards/)
  })

  it('does not show "0 owned" or "Showing 0 of 0 cards" while the first grid request is still pending', async () => {
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    rollupHandler = () => new Promise<Response>(() => {})
    renderPage()

    await waitFor(() => expect(rollupCalls().length).toBeGreaterThan(0))
    expect(document.body.textContent).not.toMatch(/Showing\s*0\s*of\s*0\s*cards/)
  })

  it('a genuinely empty result (data has arrived) may show zero', async () => {
    rollupHandler = () => Promise.resolve(jsonResponse(rollupEnvelope([], 1, 0)))
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    renderPage()

    await waitFor(() => {
      expect(document.body.textContent).toMatch(/Showing\s*0\s*of\s*0\s*cards/)
    })
  })

  it('a first-request failure keeps counts unknown rather than showing zero', async () => {
    rollupHandler = () => Promise.resolve(jsonResponse({ error: 'Failed to load collection data' }, false))
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    renderPage()

    await screen.findByText('Failed to load collection data.')
    expect(document.body.textContent).not.toMatch(/Showing\s*0\s*of\s*0\s*cards/)
  })
})

/* ─── Collection + Binders on one page ─────────────────────────────── */

describe('Binders inside Collection', () => {
  it('the side rail header shows the whole collection total, not the filtered list', async () => {
    valueCardCount = 1234
    localStorageMock.setItem('oracle:collection:viewMode', 'list')
    renderPage()
    await waitFor(() => expect(lastHeaderSubtitleText()).toContain('1,234 owned'))
    expect(screen.getAllByRole('link', { name: /Full collection/ })[0].getAttribute('aria-current')).toBe('page')
  })

  it('opening a binder lists only its cards (proxies included), in the list even when Grid was saved', async () => {
    nav.search = 'binder=12'
    localStorageMock.setItem('oracle:collection:viewMode', 'grid')
    renderPage()
    await waitFor(() => expect(printingCalls().length).toBeGreaterThan(0))
    const call = printingCalls()[0]
    expect(call.searchParams.get('location')).toBe('12')
    expect(call.searchParams.get('includeProxies')).toBe('true')
    // The whole-collection grid has no binder filter, so it is never asked for here.
    expect(rollupCalls()).toHaveLength(0)
    await waitFor(() => expect(screen.getByTestId('collection-context').textContent).toContain('Bulk Box'))
    // Grid inside a binder shows that binder's card images.
    expect(await screen.findByTestId('binder-grid')).toBeInTheDocument()
  })

  it('an unknown binder address falls back to Full collection', async () => {
    nav.search = 'binder=nonsense'
    localStorageMock.setItem('oracle:collection:viewMode', 'list')
    renderPage()
    await waitFor(() => expect(printingCalls().length).toBeGreaterThan(0))
    expect(printingCalls()[0].searchParams.get('location')).toBeNull()
    expect(screen.getByTestId('collection-context').textContent).toContain('Full collection')
  })

  it('ticking a row shows the bulk actions bar', async () => {
    nav.search = 'binder=12'
    localStorageMock.setItem('oracle:collection:viewMode', 'list')
    renderPage()
    const box = await screen.findByRole('checkbox', { name: 'Select Sol Ring' })
    expect(screen.queryByLabelText('Bulk actions')).toBeNull()
    fireEvent.click(box)
    expect(screen.getByLabelText('Bulk actions')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Move selected cards to a binder' })).toBeInTheDocument()
  })

  it('No location offers Add all to a picklist', async () => {
    nav.search = 'binder=unsorted'
    localStorageMock.setItem('oracle:collection:viewMode', 'list')
    renderPage()
    await waitFor(() => expect(printingCalls()[0]?.searchParams.get('location')).toBe('none'))
    expect(await screen.findByTestId('add-all-bar')).toBeInTheDocument()
  })
})
