import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AddNewCopyDialog } from './AddNewCopyDialog'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const fetchMock = vi.fn()

function renderDialog(onClose = vi.fn(), slotScryfallId: string | null = 'print-1') {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AddNewCopyDialog
        open
        cardName="Sol Ring"
        deckId={5}
        deckCardsId={10}
        slotScryfallId={slotScryfallId}
        onClose={onClose}
      />
    </QueryClientProvider>
  )
  return onClose
}

describe('AddNewCopyDialog', () => {
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  it('sends the confirmed printing and finish in one request, then closes', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ success: true, copyId: 9 }) })
    const onClose = renderDialog()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'foil' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add & sleeve' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/allocation/add-new-copy')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ deckCardsId: 10, printingId: 'print-1', finish: 'foil' })
  })

  it('stays open and does not claim success when the request fails', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error: 'nope' }) })
    const onClose = renderDialog()
    fireEvent.click(screen.getByRole('button', { name: 'Add & sleeve' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(onClose).not.toHaveBeenCalled()
  })

  it('cannot confirm until a printing is known', () => {
    renderDialog(vi.fn(), null)
    expect(screen.getByRole('button', { name: 'Add & sleeve' })).toBeDisabled()
  })
})
