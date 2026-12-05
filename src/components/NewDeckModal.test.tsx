import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn() }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

import { NewDeckModal, createDeck } from './NewDeckModal'

const fetchMock = vi.fn()
beforeEach(() => {
  push.mockReset()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

function setup() {
  const onOpenChange = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NewDeckModal open onOpenChange={onOpenChange} />
    </QueryClientProvider>
  )
  return { onOpenChange }
}

describe('NewDeckModal', () => {
  it('shows commander and bracket only for formats with a commander', async () => {
    setup()
    expect(screen.getByLabelText('Commander')).toBeInTheDocument()
    expect(screen.getByLabelText(/Bracket/)).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Format'), 'modern')
    expect(screen.queryByLabelText('Commander')).toBeNull()
    expect(screen.queryByLabelText(/Bracket/)).toBeNull()
  })

  it('needs a name, and a commander picked from the list, before creating', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Create deck' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a deck name')
    await userEvent.type(screen.getByLabelText('Name'), 'Fish')
    await userEvent.type(screen.getByLabelText('Commander'), 'Atraxa')
    await userEvent.click(screen.getByRole('button', { name: 'Create deck' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Pick a commander')
    expect(fetchMock).not.toHaveBeenCalledWith('/api/decks/create', expect.anything())
  })

  it('creates a non-commander deck with Enter and opens it', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ deckId: 42 }) })
    const { onOpenChange } = setup()
    await userEvent.selectOptions(screen.getByLabelText('Format'), 'pauper')
    await userEvent.type(screen.getByLabelText('Name'), 'Mono Black{Enter}')
    await waitFor(() => expect(push).toHaveBeenCalledWith('/decks/42'))
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body).toMatchObject({ name: 'Mono Black', format: 'pauper' })
    expect(body.commanderName).toBeUndefined()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})

describe('NewDeckModal on a phone', () => {
  it('opens as a bottom sheet with the same fields', () => {
    setup()
    expect(document.querySelector('[data-slot="bottom-sheet"]')).not.toBeNull()
    expect(screen.getByLabelText('Name')).toBeInTheDocument()
  })
})

describe('createDeck', () => {
  it('saves the chosen bracket on the new deck and reports a failed save', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: true, json: async () => ({ deckId: 7 }) })
      .mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'Bracket 5 not stored' }) })
    const r = await createDeck({
      name: 'Atraxa',
      format: 'commander',
      commander: { name: 'Atraxa, Praetors’ Voice', scryfallId: 's1', colourIdentity: 'WUBG' },
      bracket: 5,
    })
    expect(r).toEqual({ deckId: 7, bracketError: 'Bracket 5 not stored' })
    expect(fetchMock.mock.calls[1][0]).toBe('/api/decks/7/strategy-window')
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ bracket: 5 })
  })

  it('skips the bracket call when none is chosen', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ deckId: 8 }) })
    await createDeck({ name: 'X', format: 'commander', commander: { name: 'C', scryfallId: 's', colourIdentity: '' }, bracket: null })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
