import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { findMyCombos, buildUserAgent, SpellbookError, SPELLBOOK_BASE_URL } from './spellbook-client'

const fixture = readFileSync(join(__dirname, '__fixtures__', 'spellbook', 'find-my-combos-basalt-sol-ring.json'), 'utf8')
const deck = { main: [{ name: 'Basalt Monolith' }, { name: 'Sol Ring' }], commanders: [] }
const ok = (body: string = fixture) => new Response(body, { status: 200 })
const noSleep = async () => {}

async function codeOf(p: Promise<unknown>) {
  try {
    await p
  } catch (e) {
    return e instanceof SpellbookError ? e.code : 'OTHER'
  }
  return 'NO_ERROR'
}

describe('findMyCombos', () => {
  it('returns the included and almostIncluded lists from the recorded answer', async () => {
    const f = vi.fn(async () => ok())
    const a = await findMyCombos(deck, { fetch: f as unknown as typeof fetch })
    expect(a.included).toHaveLength(0)
    expect(a.almostIncluded).toHaveLength(4)
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('sends one POST with card names and quantities, and the identifying headers', async () => {
    const f = vi.fn(async (_u: string, _i?: RequestInit) => ok())
    await findMyCombos(
      { main: [{ name: 'Sol Ring', quantity: 1 }], commanders: [{ name: 'Korvold, Fae-Cursed King' }] },
      { fetch: f as unknown as typeof fetch, contact: 'owner@example.com' },
    )
    const [url, init] = f.mock.calls[0]
    expect(url).toBe(`${SPELLBOOK_BASE_URL}/find-my-combos`)
    expect(init?.method).toBe('POST')
    expect(JSON.parse(init?.body as string)).toEqual({
      main: [{ card: 'Sol Ring', quantity: 1 }],
      commanders: [{ card: 'Korvold, Fae-Cursed King', quantity: 1 }],
    })
    const h = init?.headers as Record<string, string>
    expect(h['User-Agent']).toMatch(/^TheOracle\/\d+\.\d+\.\d+ \(personal MTG deck manager; owner@example\.com\)$/)
    expect(h.Accept).toBe('application/json')
  })

  it('leaves the contact out of the User-Agent when none is set, without failing', () => {
    expect(buildUserAgent('')).toMatch(/^TheOracle\/\S+ \(personal MTG deck manager\)$/)
    expect(buildUserAgent(undefined)).toContain('TheOracle/')
  })

  it('accepts an empty answer', async () => {
    const empty = JSON.stringify({ count: null, next: null, previous: null, results: { included: [], almostIncluded: [] } })
    const a = await findMyCombos(deck, { fetch: (async () => ok(empty)) as unknown as typeof fetch })
    expect(a).toEqual({ included: [], almostIncluded: [] })
  })

  it('waits once on a short 429 and then succeeds', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 429, headers: { 'Retry-After': '3' } }))
      .mockResolvedValueOnce(ok())
    const sleep = vi.fn(noSleep)
    const a = await findMyCombos(deck, { fetch: f as unknown as typeof fetch, sleep })
    expect(sleep).toHaveBeenCalledWith(3000, expect.anything())
    expect(f).toHaveBeenCalledTimes(2)
    expect(a.almostIncluded).toHaveLength(4)
  })

  it('does not wait on a long 429 and reports SOURCE_BUSY', async () => {
    const f = vi.fn(async () => new Response('', { status: 429, headers: { 'Retry-After': '60' } }))
    const sleep = vi.fn(noSleep)
    expect(await codeOf(findMyCombos(deck, { fetch: f as unknown as typeof fetch, sleep }))).toBe('SOURCE_BUSY')
    expect(sleep).not.toHaveBeenCalled()
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('gives up with SOURCE_BUSY if the retry is also a 429', async () => {
    const f = vi.fn(async () => new Response('', { status: 429, headers: { 'Retry-After': '1' } }))
    expect(await codeOf(findMyCombos(deck, { fetch: f as unknown as typeof fetch, sleep: noSleep }))).toBe('SOURCE_BUSY')
    expect(f).toHaveBeenCalledTimes(2)
  })

  it('reports SOURCE_UNAVAILABLE for a 5xx', async () => {
    const f = vi.fn(async () => new Response('', { status: 503 }))
    expect(await codeOf(findMyCombos(deck, { fetch: f as unknown as typeof fetch }))).toBe('SOURCE_UNAVAILABLE')
  })

  it('reports SOURCE_UNAVAILABLE for bad JSON and for an unexpected shape', async () => {
    expect(await codeOf(findMyCombos(deck, { fetch: (async () => ok('<html>')) as unknown as typeof fetch }))).toBe('SOURCE_UNAVAILABLE')
    expect(await codeOf(findMyCombos(deck, { fetch: (async () => ok('{"results":[]}')) as unknown as typeof fetch }))).toBe('SOURCE_UNAVAILABLE')
  })

  it('stops at the timeout, even while waiting for the answer', async () => {
    const f = (_u: string, init?: RequestInit) =>
      new Promise<Response>((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new Error('aborted'))))
    expect(await codeOf(findMyCombos(deck, { fetch: f as unknown as typeof fetch, timeoutMs: 30 }))).toBe('SOURCE_UNAVAILABLE')
  })

  it('follows the next link and merges pages', async () => {
    const page = (next: string | null, id: string) =>
      JSON.stringify({
        next,
        results: {
          included: [],
          almostIncluded: [{ id, uses: [], produces: [] }],
        },
      })
    const next = `${SPELLBOOK_BASE_URL}/find-my-combos?offset=1`
    const f = vi.fn().mockResolvedValueOnce(ok(page(next, 'a'))).mockResolvedValueOnce(ok(page(null, 'b')))
    const a = await findMyCombos(deck, { fetch: f as unknown as typeof fetch })
    expect(a.almostIncluded.map((v) => v.id)).toEqual(['a', 'b'])
    expect(f.mock.calls[1][0]).toBe(next)
  })

  it('treats paging that does not end in 5 pages as SOURCE_UNAVAILABLE, not a short list', async () => {
    const body = JSON.stringify({
      next: `${SPELLBOOK_BASE_URL}/find-my-combos?offset=1`,
      results: { included: [], almostIncluded: [] },
    })
    const f = vi.fn(async () => ok(body))
    expect(await codeOf(findMyCombos(deck, { fetch: f as unknown as typeof fetch }))).toBe('SOURCE_UNAVAILABLE')
    expect(f).toHaveBeenCalledTimes(5)
  })

  it('refuses a next link that points off Spellbook', async () => {
    const body = JSON.stringify({ next: 'https://evil.example/x', results: { included: [], almostIncluded: [] } })
    const f = vi.fn(async () => ok(body))
    expect(await codeOf(findMyCombos(deck, { fetch: f as unknown as typeof fetch }))).toBe('SOURCE_UNAVAILABLE')
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('refuses over 600 main cards or 12 commanders before any request', async () => {
    const f = vi.fn(async () => ok())
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `Card ${i}` }))
    expect(await codeOf(findMyCombos({ main: many(601), commanders: [] }, { fetch: f as unknown as typeof fetch }))).toBe('DECK_TOO_LARGE')
    expect(await codeOf(findMyCombos({ main: many(10), commanders: many(13) }, { fetch: f as unknown as typeof fetch }))).toBe('DECK_TOO_LARGE')
    expect(f).not.toHaveBeenCalled()
  })

  it('runs one request at a time', async () => {
    let active = 0
    let maxActive = 0
    const f = async () => {
      active++
      maxActive = Math.max(maxActive, active)
      await new Promise((r) => setTimeout(r, 10))
      active--
      return ok()
    }
    await Promise.all([1, 2, 3].map(() => findMyCombos(deck, { fetch: f as unknown as typeof fetch })))
    expect(maxActive).toBe(1)
  })
})
