import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor, within, fireEvent, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CombosPanel } from '../CombosPanel'
import type { DeckCombosView, InDeckComboView, OneAwayComboView } from '../../../docs/oracle/contracts/combos-and-edhrec-scores.types'
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const success = vi.mocked(toast.success)
const error = vi.mocked(toast.error)
type Missing = Partial<OneAwayComboView['missing']>
const card = (name: string, status: 'original' | 'planned' | 'proxy' = 'original', backName?: string) => ({ oracleId: `o-${name}`, name, status, ...(backName ? { backName } : {}) })
const inDeck = (id: string, cards = [card('Sol Ring'), card('Basalt Monolith', 'planned')]): InDeckComboView => ({ variantId: id, result: `Infinite colorless mana ${id}`, produces: [], popularity: 1, bracketTag: null, cardCount: cards.length, cards })
const oneAway = (id: string, missing: Missing = {}, have = [card('Sol Ring', 'proxy')]): OneAwayComboView => ({
  variantId: id, result: `Infinite mana ${id}`, produces: [], popularity: 1, bracketTag: null, cardCount: 2, cards: have,
  missing: { oracleId: `m-${id}`, name: 'Dockside Extortionist', ownership: 'open', onMaybeboard: false, ...missing },
})
function view(over: Partial<DeckCombosView> = {}): DeckCombosView {
  const i = over.inDeck?.items ?? [inDeck('a')]
  const o = over.oneAway?.items ?? [oneAway('b')]
  return { deckId: 7, deckName: 'Prosper', status: 'fresh', staleReason: null, checkedAt: '2026-11-20T10:00:00.000Z', savedListCut: false, ownershipUnavailable: false, credit: 'Combos from Commander Spellbook', ...over, inDeck: { total: i.length, items: i }, oneAway: { total: o.length, items: o } }
}
type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
function setup(handler: Handler) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => Promise.resolve(handler(url, init)))
  vi.stubGlobal('fetch', fetchMock)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><CombosPanel deckId={7} /></QueryClientProvider>)
  return fetchMock
}
const calls = (m: ReturnType<typeof setup>, method: string, part: string) => m.mock.calls.filter(([u, i]) => (i?.method ?? 'GET') === method && String(u).includes(part))
beforeEach(() => vi.clearAllMocks())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
describe('Combos tab: opening', () => {
  it('later open (state 3): shows the saved list at once with "Checked 20 Nov" and Check again, and does not ask Spellbook', async () => {
    const m = setup(() => json({ ok: true, combos: view() }))
    expect(await screen.findByText('In your deck')).toBeTruthy()
    expect(screen.getByTestId('combos-checked').textContent).toBe('Checked 20 Nov')
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy()
    expect(screen.getByText('Combos from Commander Spellbook')).toBeTruthy()
    expect(calls(m, 'POST', '/check')).toHaveLength(0)
  })
  it('first open (state 1 then 2): shows a loading state, checks the deck, then shows the list', async () => {
    let release: (r: Response) => void = () => {}
    const m = setup((url, init) => {
      if (init?.method === 'POST') return new Promise<Response>((res) => (release = res)) as unknown as Response
      return json({ ok: true, combos: view({ status: 'none', checkedAt: null, inDeck: { total: 0, items: [] }, oneAway: { total: 0, items: [] } }) })
    })
    expect((await screen.findAllByText('Checking…')).length).toBeGreaterThan(0)
    expect(screen.getByTestId('combos-skeleton')).toBeTruthy()
    await waitFor(() => expect(calls(m, 'POST', '/check')).toHaveLength(1))
    await act(async () => release(json({ ok: true, called: true, combos: view({ checkedAt: new Date().toISOString() }) })))
    expect(await screen.findByText('In your deck')).toBeTruthy()
    expect(screen.getByTestId('combos-checked').textContent).toBe('Checked just now')
  })
  it('deck changed (state 4): keeps the saved list on screen, updates on its own, then shows the new list', async () => {
    let release: (r: Response) => void = () => {}
    const m = setup((url, init) => {
      if (init?.method === 'POST') return new Promise<Response>((res) => (release = res)) as unknown as Response
      return json({ ok: true, combos: view({ status: 'stale', staleReason: 'deck_changed' }) })
    })
    await waitFor(() => expect(screen.getByTestId('combos-checked').textContent).toBe('Updating… Last checked 20 Nov'))
    expect(screen.getByText('In your deck')).toBeTruthy()
    expect(screen.queryByText(/Out of date/)).toBeNull()
    expect(calls(m, 'POST', '/check')).toHaveLength(1)
    await act(async () => release(json({ ok: true, called: true, combos: view({ checkedAt: new Date().toISOString(), inDeck: { total: 2, items: [inDeck('a'), inDeck('z')] } }) })))
    await waitFor(() => expect(screen.getByTestId('combos-in-deck-count').textContent).toBe('2'))
  })
  it('Check again asks Spellbook with force, keeps the list, and disables the button while it runs (state 5)', async () => {
    let release: (r: Response) => void = () => {}
    const m = setup((url, init) => (init?.method === 'POST' ? (new Promise<Response>((res) => (release = res)) as unknown as Response) : json({ ok: true, combos: view() })))
    fireEvent.click(await screen.findByRole('button', { name: 'Check again' }))
    await waitFor(() => expect(calls(m, 'POST', '/check')).toHaveLength(1))
    expect(JSON.parse(String(calls(m, 'POST', '/check')[0][1]?.body))).toEqual({ force: true })
    expect(screen.getByRole('button', { name: /Checking/ }).getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText('In your deck')).toBeTruthy()
    await act(async () => release(json({ ok: true, called: true, combos: view({ checkedAt: new Date().toISOString() }) })))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy())
  })
  it('nothing found (state 6): says no combos found, only when the check worked', async () => {
    setup(() => json({ ok: true, combos: view({ inDeck: { total: 0, items: [] }, oneAway: { total: 0, items: [] } }) }))
    expect(await screen.findByText('No combos found for this deck.')).toBeTruthy()
    expect(screen.getByText(/knows no combo that uses these cards/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy()
  })
})
describe('Combos tab: Spellbook down', () => {
  it('with a saved list (state 7): keeps the list, shows Out of date, the message and Try again', async () => {
    const m = setup((url, init) =>
      init?.method === 'POST'
        ? json({ ok: false, error: { code: 'SOURCE_UNAVAILABLE', message: 'x', retryable: true }, combos: view({ status: 'stale', staleReason: 'source_unreachable' }) }, 502)
        : json({ ok: true, combos: view() }),
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Check again' }))
    expect(await screen.findByTestId('combos-out-of-date')).toBeTruthy()
    expect(screen.getByTestId('combos-checked').textContent).toContain('Out of date · Checked 20 Nov')
    expect(screen.getByText("Couldn't reach Commander Spellbook, so this is the list from 20 Nov.")).toBeTruthy()
    expect(screen.getByText('Your deck and your cards are unchanged.')).toBeTruthy()
    expect(screen.getByText('In your deck')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(screen.queryByText('No combos found for this deck.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(calls(m, 'POST', '/check')).toHaveLength(2))
  })
  it('first open with nothing saved (state 8): shows the error block with Try again, never "No combos"', async () => {
    const m = setup((url, init) =>
      init?.method === 'POST'
        ? json({ ok: false, error: { code: 'SOURCE_UNAVAILABLE', message: 'x', retryable: true } }, 502)
        : json({ ok: true, combos: view({ status: 'none', checkedAt: null, inDeck: { total: 0, items: [] }, oneAway: { total: 0, items: [] } }) }),
    )
    expect(await screen.findByText("Couldn't check combos")).toBeTruthy()
    expect(screen.getByText("Commander Spellbook didn't answer. Nothing has changed in your deck.")).toBeTruthy()
    expect(screen.queryByText(/No combos/)).toBeNull()
    fireEvent.click(screen.getByTestId('combos-try-again'))
    await waitFor(() => expect(calls(m, 'POST', '/check')).toHaveLength(2))
  })
  it('never an endless spinner: a check that never answers stops at 20 seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    setup((url, init) => {
      if (init?.method === 'POST') {
        return new Promise<Response>((_, rej) => init.signal?.addEventListener('abort', () => rej(new Error('aborted')))) as unknown as Response
      }
      return json({ ok: true, combos: view({ status: 'none', checkedAt: null, inDeck: { total: 0, items: [] }, oneAway: { total: 0, items: [] } }) })
    })
    await waitFor(() => expect(screen.getByTestId('combos-skeleton')).toBeTruthy())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_100)
    })
    expect(await screen.findByText("Couldn't check combos")).toBeTruthy()
    expect(screen.queryByTestId('combos-skeleton')).toBeNull()
  })
})
describe('Combos tab: cards and chips', () => {
  it('every card row has a status chip, in both sections; there is no Planned note', async () => {
    setup(() => json({ ok: true, combos: view() }))
    await screen.findByText('In your deck')
    const rows = screen.getAllByTestId('combo-card-row')
    expect(rows).toHaveLength(3) // 2 in your deck + 1 "have" card in one card away
    for (const r of rows) expect(within(r).getAllByTestId(/^combo-chip-/)).toHaveLength(1)
    expect(within(rows[0]).getByText('Original')).toBeTruthy()
    expect(within(rows[1]).getByText('Planned')).toBeTruthy()
    expect(within(rows[2]).getByText('Proxy')).toBeTruthy()
    expect(within(screen.getByTestId('combo-missing-row')).getAllByTestId(/^combo-chip-/)).toHaveLength(1)
    expect(screen.queryByText(/Part of this combo is Planned/)).toBeNull()
    expect(screen.queryByText(/Sleeve the card/)).toBeNull()
  })
  it('missing card by situation: Open and Proxy have Add to deck; Claimed by <deck> and Unowned do not; unknown says it could not check', async () => {
    setup(() =>
      json({
        ok: true,
        combos: view({
          oneAway: {
            total: 5,
            items: [
              oneAway('open', { ownership: 'open' }),
              oneAway('proxy', { ownership: 'proxy' }),
              oneAway('claimed', { ownership: 'claimed', claimedByDeckName: 'Korvold' }),
              oneAway('unowned', { ownership: 'unowned' }),
              oneAway('unknown', { ownership: 'unknown' }),
            ],
          },
        }),
      }),
    )
    await screen.findByText('In your deck')
    const rows = screen.getAllByTestId('combo-missing-row')
    const has = (i: number) => within(rows[i]).queryByTestId('combo-add-to-deck') !== null
    expect([0, 1, 2, 3, 4].map(has)).toEqual([true, true, false, false, false])
    expect(within(rows[0]).getByText('Open')).toBeTruthy()
    expect(within(rows[0]).getByText('You own it, a free copy is in storage')).toBeTruthy()
    expect(within(rows[1]).getByText('Proxy')).toBeTruthy()
    expect(within(rows[1]).getByText('You own a proxy, it is free')).toBeTruthy()
    expect(within(rows[2]).getByText('Claimed by Korvold')).toBeTruthy()
    expect(within(rows[3]).getByText('Unowned')).toBeTruthy()
    expect(within(rows[4]).getByText("Couldn't check ownership")).toBeTruthy()
  })
  it('shows both names of a two-faced card', async () => {
    setup(() => json({ ok: true, combos: view({ inDeck: { total: 1, items: [inDeck('dfc', [card('Bala Ged Recovery', 'original', 'Bala Ged Sanctuary'), card('Sol Ring')])] } }) }))
    expect(await screen.findByText('Bala Ged Recovery')).toBeTruthy()
    expect(screen.getByText('// Bala Ged Sanctuary')).toBeTruthy()
    expect(screen.getByLabelText('Bala Ged Recovery, back face Bala Ged Sanctuary')).toBeTruthy()
  })
  it('long lists: shows 10 combos then Show N more', async () => {
    const items = Array.from({ length: 12 }, (_, i) => inDeck(`c${i}`))
    setup(() => json({ ok: true, combos: view({ inDeck: { total: 12, items }, oneAway: { total: 0, items: [] } }) }))
    await screen.findByText('In your deck')
    expect(screen.getAllByTestId('combo-card')).toHaveLength(10)
    fireEvent.click(screen.getByTestId('combos-in-deck-show-more'))
    await waitFor(() => expect(screen.getAllByTestId('combo-card')).toHaveLength(12))
    expect(screen.queryByTestId('combos-in-deck-show-more')).toBeNull()
  })
})
describe('Combos tab: Add to deck', () => {
  const base = (extra?: Handler): Handler => (url, init) => {
    const r = extra?.(url, init)
    if (r) return r
    return json({ ok: true, combos: view() })
  }
  it('adds the card as Planned, offers Undo, and Undo removes it', async () => {
    const m = setup(
      base((url, init) => {
        if (init?.method === 'POST' && String(url).endsWith('/cards')) return json({ id: 55, cardName: 'Dockside Extortionist', deckCardCount: 60 })
        if (init?.method === 'DELETE') return json({ deleted: true })
        return undefined as unknown as Response
      }),
    )
    fireEvent.click(await screen.findByTestId('combo-add-to-deck'))
    await waitFor(() => expect(success).toHaveBeenCalled())
    expect(JSON.parse(String(calls(m, 'POST', '/cards')[0][1]?.body))).toEqual({ cardName: 'Dockside Extortionist' })
    expect(success.mock.calls[0][0]).toBe('Added Dockside Extortionist to Prosper as Planned. Sleeve it when you are ready.')
    const action = (success.mock.calls[0][1] as unknown as { action: { label: string; onClick: () => void } }).action
    expect(action.label).toBe('Undo')
    action.onClick()
    await waitFor(() => expect(calls(m, 'DELETE', '/cards/55')).toHaveLength(1))
    await waitFor(() => expect(success).toHaveBeenLastCalledWith('Removed Dockside Extortionist from Prosper.'))
  })
  it('add fails: says nothing was changed and offers Try again', async () => {
    setup(base((url, init) => (init?.method === 'POST' && String(url).endsWith('/cards') ? json({ error: 'x' }, 500) : (undefined as unknown as Response))))
    fireEvent.click(await screen.findByTestId('combo-add-to-deck'))
    await waitFor(() => expect(error).toHaveBeenCalled())
    expect(error.mock.calls[0][0]).toBe("Couldn't add Dockside Extortionist. Nothing was changed.")
    expect((error.mock.calls[0][1] as unknown as { action: { label: string } }).action.label).toBe('Try again')
    expect(success).not.toHaveBeenCalled()
  })
  it('undo fails: says the card is still Planned and offers Try again', async () => {
    setup(
      base((url, init) => {
        if (init?.method === 'POST' && String(url).endsWith('/cards')) return json({ id: 55 })
        if (init?.method === 'DELETE') return json({ error: 'x' }, 500)
        return undefined as unknown as Response
      }),
    )
    fireEvent.click(await screen.findByTestId('combo-add-to-deck'))
    await waitFor(() => expect(success).toHaveBeenCalled())
    ;(success.mock.calls[0][1] as unknown as { action: { onClick: () => void } }).action.onClick()
    await waitFor(() => expect(error).toHaveBeenCalledWith("Couldn't undo. Dockside Extortionist is still Planned in Prosper.", expect.anything()))
  })
  it('Maybeboard card: shows "On your Maybeboard", Add moves it to the main list as Planned, Undo moves it back', async () => {
    const maybe = oneAway('mb', { name: 'Mana Crypt', onMaybeboard: true, maybeboardCardId: 31, ownership: 'open' })
    const m = setup((url, init) => (init?.method === 'PUT' ? json({}) : json({ ok: true, combos: view({ oneAway: { total: 1, items: [maybe] } }) })))
    expect(await screen.findByText('On your Maybeboard')).toBeTruthy()
    fireEvent.click(screen.getByTestId('combo-add-to-deck'))
    await waitFor(() => expect(success).toHaveBeenCalled())
    expect(success.mock.calls[0][0]).toBe('Moved Mana Crypt to Prosper as Planned.')
    const put = calls(m, 'PUT', '/cards/31/categories')[0]
    expect(JSON.parse(String(put[1]?.body))).toEqual({ primary_category: 'Other', additional_categories: [] })
    ;(success.mock.calls[0][1] as unknown as { action: { onClick: () => void } }).action.onClick()
    await waitFor(() => expect(calls(m, 'PUT', '/cards/31/categories')).toHaveLength(2))
    expect(JSON.parse(String(calls(m, 'PUT', '/cards/31/categories')[1][1]?.body))).toEqual({ primary_category: 'Maybeboard', additional_categories: [] })
    await waitFor(() => expect(success).toHaveBeenLastCalledWith('Moved Mana Crypt back to the Maybeboard.'))
  })
  it('Maybeboard move fails: says nothing was changed', async () => {
    const maybe = oneAway('mb', { name: 'Mana Crypt', onMaybeboard: true, maybeboardCardId: 31, ownership: 'proxy' })
    setup((url, init) => (init?.method === 'PUT' ? json({ error: 'x' }, 500) : json({ ok: true, combos: view({ oneAway: { total: 1, items: [maybe] } }) })))
    fireEvent.click(await screen.findByTestId('combo-add-to-deck'))
    await waitFor(() => expect(error).toHaveBeenCalledWith("Couldn't move Mana Crypt. Nothing was changed.", expect.anything()))
  })
  it('a Maybeboard card that is Claimed by another deck shows both chips and no button', async () => {
    const maybe = oneAway('mb', { name: 'Mana Crypt', onMaybeboard: true, maybeboardCardId: 31, ownership: 'claimed', claimedByDeckName: 'Korvold' })
    setup(() => json({ ok: true, combos: view({ oneAway: { total: 1, items: [maybe] } }) }))
    expect(await screen.findByText('On your Maybeboard')).toBeTruthy()
    expect(screen.getByText('Claimed by Korvold')).toBeTruthy()
    expect(screen.queryByTestId('combo-add-to-deck')).toBeNull()
  })
})
