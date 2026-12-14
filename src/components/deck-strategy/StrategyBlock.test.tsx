import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrategyBlock } from './StrategyBlock'
import { DeckSettingsHost } from './DeckSettingsHost'
import type { StrategyWindowData } from '@/lib/deck-strategy-window'
const EMPTY: StrategyWindowData = { configured: false, bracket: null, summary: '', strategy: '', playgroup: '', updatedBy: null, updatedAt: null, bracketNeedsReview: false, canStoreNewFields: true, implied: null }
const SET: StrategyWindowData = { ...EMPTY, configured: true, bracket: 4, summary: 'Plants and recursion', updatedBy: 'owner', updatedAt: '2026-11-19T10:00:00Z' }
let getResponse: () => Promise<unknown>
let putResponse: (body: unknown) => Promise<unknown>
const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => (init?.method === 'PUT' ? putResponse(JSON.parse(String(init.body))) : getResponse()))
const json = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body })
beforeEach(() => {
  getResponse = async () => json(200, EMPTY)
  putResponse = async (b) => json(200, { ...SET, ...(b as object), notSaved: [] })
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true })
})
function renderBlock(onSeeHistory = vi.fn()) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const { unmount } = render(
    <QueryClientProvider client={qc}>
      <DeckSettingsHost deckId={7} deckName="Yedora, the Explorer" cards={[]} onSeeHistory={onSeeHistory}>
        <StrategyBlock deckId={7} />
      </DeckSettingsHost>
    </QueryClientProvider>,
  )
  return { user: userEvent.setup(), onSeeHistory, qc, unmount }
}
describe('Strategy block', () => {
  it('empty: a dash in the bracket box, the prompt, and one Edit link that opens a dialog', async () => {
    renderBlock()
    const block = await screen.findByTestId('strategy-block')
    expect(block.tagName).toBe('DIV')
    expect(screen.getByRole('heading', { name: 'Strategy & bracket' })).toBeInTheDocument()
    const edit = screen.getByRole('button', { name: 'View strategy' })
    expect(edit).toHaveAttribute('aria-haspopup', 'dialog')
    expect(screen.getByTestId('bracket-box')).toHaveTextContent('–')
    expect(block.querySelector('[class*="amber"]')).toBeNull()
    expect(block).toHaveTextContent('Add a bracket and a one-line summary of how this deck plays')
    expect(screen.queryByTestId('set-bracket')).toBeNull()
    await userEvent.setup().click(edit)
    expect(await screen.findByRole('dialog', { name: 'Deck settings' })).toBeInTheDocument()
  })
  it('there is no whole-block button: only Edit opens the window', async () => {
    renderBlock()
    await screen.findByTestId('strategy-block')
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['View'])
  })
  it('set: the bracket number in the box and the summary, with no salt chip', async () => {
    getResponse = async () => json(200, SET)
    renderBlock()
    const block = await screen.findByTestId('strategy-block')
    expect(screen.getByTestId('bracket-box')).toHaveTextContent('4')
    expect(block).toHaveTextContent('Plants and recursion')
    expect(screen.queryByTestId('salt-chip')).toBeNull()
    expect(screen.queryByTestId('strategy-block-warning')).toBeNull()
  })
  it('bracket exceeded: the same sentence as the window, with an icon', async () => {
    getResponse = async () => json(200, { ...SET, bracket: 3, implied: { minimumBracket: 4, basedOn: '4 Game Changers' } })
    renderBlock()
    const w = await screen.findByTestId('strategy-block-warning')
    expect(w).toHaveTextContent('Cards in this deck imply at least Bracket 4. Your target is Bracket 3.')
    expect(w.querySelector('svg')).not.toBeNull()
  })
  it('loading: says so, is busy, and is not a button', async () => {
    getResponse = () => new Promise(() => {})
    renderBlock()
    const box = screen.getByTestId('strategy-block-loading')
    expect(box).toHaveAttribute('aria-busy', 'true')
    expect(box).toHaveTextContent('Loading strategy…')
    expect(screen.queryByRole('button')).toBeNull()
  })
  it('failed: not a button, says nothing changed, and Try again loads again', async () => {
    let calls = 0
    getResponse = async () => (++calls <= 2 ? json(500, { error: 'x' }) : json(200, SET)) // the block retries once by itself
    const { user } = renderBlock()
    const box = await screen.findByTestId('strategy-block-failed', {}, { timeout: 4000 })
    expect(box).toHaveTextContent("Couldn't load your strategy.")
    expect(box).toHaveTextContent('Nothing was changed. Your saved strategy is safe.')
    expect(screen.queryByTestId('strategy-block')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByTestId('strategy-block')).toHaveTextContent('Plants and recursion')
  })
  it('offline: shows the saved copy with a chip, still opens, and says changes save when back online', async () => {
    getResponse = async () => json(200, SET)
    renderBlock()
    const block = await screen.findByTestId('strategy-block')
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    expect(block).toHaveTextContent('Offline · showing saved copy')
    expect(block).toHaveTextContent('Plants and recursion')
    await userEvent.setup().click(screen.getByRole('button', { name: 'View strategy' }))
    const dlg = await screen.findByRole('dialog', { name: 'Deck settings' })
    expect(dlg).toHaveTextContent("Your changes will save when you're back online")
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
  })
  it('saves by itself: the bracket goes out alone as soon as it is picked, typing goes out when the window closes, and the block updates', async () => {
    let stored = { ...EMPTY }
    putResponse = async (b) => json(200, { ...(stored = { ...stored, ...(b as object) }), configured: true, notSaved: [] })
    const { user } = renderBlock()
    await screen.findByTestId('strategy-block')
    await user.click(screen.getByRole('button', { name: 'View strategy' }))
    await screen.findByRole('dialog', { name: 'Deck settings' })
    await waitFor(() => expect(screen.getByRole('radio', { name: /1Exhibition/ })).toHaveFocus())
    await user.click(screen.getByRole('radio', { name: /4High-Power/ }))
    const puts = () => fetchMock.mock.calls.filter((c) => c[1]?.method === 'PUT').map((c) => JSON.parse(String(c[1]!.body)))
    await waitFor(() => expect(puts()).toEqual([{ bracket: 4 }]))
    await user.type(screen.getByLabelText('One-line summary'), 'Plants and recursion')
    await user.click(screen.getAllByRole('button', { name: 'Close' })[1])
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(puts()).toEqual([{ bracket: 4 }, { summary: 'Plants and recursion' }])
    expect(screen.getByTestId('strategy-block')).toHaveTextContent('Plants and recursion')
    expect(screen.getByText('Strategy saved')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'View strategy' })).toHaveFocus())
  })
  it('a failed save keeps the window open with everything typed and offers Keep editing', async () => {
    putResponse = async () => json(500, { error: 'db down' })
    const { user } = renderBlock()
    await user.click(await screen.findByRole('button', { name: 'View strategy' }))
    await screen.findByRole('dialog')
    await waitFor(() => expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true))
    await user.type(screen.getByLabelText('One-line summary'), 'Keep me')
    await user.click(screen.getAllByRole('button', { name: 'Close' })[1])
    expect(await screen.findByRole('alertdialog', { name: "This didn't save." })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't save. Your changes are still here and nothing was lost.")
    expect(screen.getByLabelText('One-line summary')).toHaveValue('Keep me')
    expect(screen.getByRole('dialog').textContent).not.toMatch(/select Save/)
  })
  it('bracket 5 before the stored-data update: the window says so plainly and keeps the pick', async () => {
    putResponse = async () => json(422, { code: 'bracket_5_not_stored_yet', error: "Bracket 5 can't be saved yet. Oracle's stored data still stops at 4. Pick 1 to 4 for now." })
    const { user } = renderBlock()
    await user.click(await screen.findByRole('button', { name: 'View strategy' }))
    await screen.findByRole('dialog')
    await user.click(screen.getByRole('radio', { name: /5Unlimited/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Bracket 5 can't be saved yet.")
    expect(screen.getByRole('radio', { name: /5Unlimited/ })).toBeChecked()
  })
  it('Claude changing the Strategy while the window is open shows up in the window without a Refresh button', async () => {
    getResponse = async () => json(200, { ...SET, strategy: 'Old plan.' })
    const { user, qc } = renderBlock()
    await user.click(await screen.findByRole('button', { name: 'View strategy' }))
    await screen.findByRole('dialog')
    await act(async () => {
      getResponse = async () => json(200, { ...SET, strategy: 'Claude plan.', updatedBy: 'claude' })
      await qc.invalidateQueries({ queryKey: ['decks', 7, 'strategy-window'] })
    })
    await waitFor(() => expect(screen.getByLabelText('Strategy', { selector: 'textarea' })).toHaveValue('Claude plan.'))
    expect(screen.getByTestId('updated-by-claude')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Refresh' })).toBeNull()
  })
  it('See in History closes the window and opens History', async () => {
    getResponse = async () => json(200, SET)
    const { user, onSeeHistory } = renderBlock()
    await user.click(await screen.findByRole('button', { name: 'View strategy' }))
    await user.click(await screen.findByRole('button', { name: 'See in History' }))
    expect(onSeeHistory).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
