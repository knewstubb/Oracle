import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BinderCardTable } from './BinderCardTable'
import { CARD_LIST_ROW_CLASS } from '@/components/card-list/CardListSection'
import type { StorageCopy } from '@/lib/storage/copies'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const fetchMock = vi.fn()
beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockImplementation(async (url: string) => {
    if (url === '/api/storage/overview') return Response.json({ locations: [{ id: 5, name: 'Unsorted', color: null, isDefault: true, cardCount: 0 }, { id: 6, name: 'Red binder', color: null, cardCount: 0 }], unsortedCount: 0 })
    return Response.json({ results: [] })
  })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const copy = (id: number, cardName: string, typeLine: string, extra: Partial<StorageCopy> = {}): StorageCopy => ({
  physicalCopyId: id, cardName, setName: 'Commander Masters', condition: 'near_mint', isFoil: false, isProxy: false,
  scryfallPrintingId: null, setCode: 'cmm', rarity: 'rare', manaCost: '{1}', typeLine, priceUsd: 1.5, colorIdentity: [], ...extra,
})
const copies = [
  copy(1, 'Sol Ring', 'Artifact', { priceUsd: 9 }),
  copy(2, 'Llanowar Elves', 'Creature — Elf Druid', { colorIdentity: ['G'] }),
  copy(3, 'Cultivate', 'Sorcery', { isProxy: true, priceUsd: 0.5 }),
  copy(4, 'Birds of Paradise', 'Creature — Bird', { colorIdentity: ['G'] }),
]

const renderTable = (props: Partial<React.ComponentProps<typeof BinderCardTable>> = {}) =>
  render(<QueryClientProvider client={new QueryClient()}><BinderCardTable copies={copies} {...props} /></QueryClientProvider>)
const names = () => within(screen.getByRole('list', { name: 'Cards' })).getAllByRole('listitem').map((r) => within(r).getAllByRole('button')[0].textContent)

describe('BinderCardTable', () => {
  it('is one flat table (no type sections) with per-copy actions', () => {
    renderTable()
    const rows = within(screen.getByRole('list', { name: 'Cards' })).getAllByRole('listitem')
    expect(rows).toHaveLength(4)
    expect(rows[0].className).toContain(CARD_LIST_ROW_CLASS)
    expect(screen.queryByText('Creature (2)')).toBeNull()
    expect(screen.getByText('Proxy')).toBeTruthy()
    expect(screen.getAllByText('Assign').length).toBe(4)
    expect(screen.getAllByText('Pull').length).toBe(4)
    expect(screen.getAllByText('Lost').length).toBe(4)
    expect(screen.queryByText('Add to Picklist')).toBeNull()
  })

  it('keeps the column header pinned to the top of the scroller with an opaque background', () => {
    renderTable()
    const header = screen.getByTestId('binder-table-header')
    expect(header.className).toContain('sticky')
    expect(header.className).toContain('top-0')
    expect(header.style.background).toContain('var(--bg-canvas)')
  })

  it('sorts by clicking a heading and toggles direction', () => {
    renderTable()
    expect(names()).toEqual(['Birds of Paradise', 'Cultivate', 'Llanowar Elves', 'Sol Ring'])
    fireEvent.click(screen.getByRole('button', { name: 'Sort by price' }))
    expect(names()).toEqual(['Cultivate', 'Birds of Paradise', 'Llanowar Elves', 'Sol Ring'])
    fireEvent.click(screen.getByRole('button', { name: 'Sort by price' }))
    expect(names()[0]).toBe('Sol Ring')
    fireEvent.click(screen.getByRole('button', { name: 'Sort by colour' }))
    expect(names()[0]).toBe('Cultivate')
  })

  it('shows the bulk bar once cards are ticked and select-all ticks everything', () => {
    renderTable()
    expect(screen.queryByRole('toolbar', { name: 'Bulk actions' })).toBeNull()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Sol Ring' }))
    expect(screen.getByText('1 selected')).toBeTruthy()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all cards' }))
    expect(screen.getByText('4 selected')).toBeTruthy()
  })

  it('Pull from the bulk bar sends the selected copy ids', async () => {
    renderTable()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Sol Ring' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Cultivate' }))
    fireEvent.click(within(screen.getByRole('toolbar', { name: 'Bulk actions' })).getByText('Pull'))
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([u]) => u === '/api/storage/copy-actions')
      expect(call).toBeTruthy()
      expect(JSON.parse(call![1].body)).toEqual({ action: 'pull', copyIds: [3, 1] })
    })
  })

  it('Missing binder offers Found it, not Pull or Assign', () => {
    renderTable({ kind: 'missing' })
    expect(screen.getAllByText('Found it').length).toBe(4)
    expect(screen.queryByText('Pull')).toBeNull()
    expect(screen.queryByText('Assign')).toBeNull()
  })

  it('In your hand offers Put in… and Lost, not Pull or Assign', () => {
    renderTable({ kind: 'hand' })
    expect(screen.getAllByText('Put in…').length).toBe(4)
    expect(screen.getAllByText('Lost').length).toBe(4)
    expect(screen.queryByText('Pull')).toBeNull()
    expect(screen.queryByText('Assign')).toBeNull()
  })
})
