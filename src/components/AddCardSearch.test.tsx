import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AddCardSearch } from './AddCardSearch'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const fetchMock = vi.fn(async (url: string) => ({ ok: true, json: async () => (url.startsWith('/api/cards/search') ? { data: [] } : {}) }))
beforeEach(() => { fetchMock.mockClear(); vi.stubGlobal('fetch', fetchMock) })
afterEach(() => vi.unstubAllGlobals())

describe('AddCardSearch generic basics', () => {
  it('typing a basic land name offers a generic one, which adds one more generic', async () => {
    const user = userEvent.setup()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AddCardSearch deckId={4} genericBasicCounts={new Map([['Island', 30]])} />
      </QueryClientProvider>,
    )
    await user.type(screen.getByRole('combobox'), 'isl')
    const option = await screen.findByRole('option', { name: /Island.*Generic basic/ })
    await user.click(option)
    expect(fetchMock).toHaveBeenCalledWith('/api/decks/4/generic-basics', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ cardName: 'Island', count: 31 }),
    }))
  })
})
