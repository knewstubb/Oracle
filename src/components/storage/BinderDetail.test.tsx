import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BinderDetail } from './BinderDetail'
import type { StorageCopy } from '@/lib/storage/copies'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/contexts/PageHeaderContext', () => ({ usePageHeader: () => {} }))

// 102 cards: more than a page. The priciest and the most-owned cards sort last by name, so they only reach page 1 if sorting happens before paging.
const make = (id: number, cardName: string, priceUsd: number): StorageCopy => ({
  physicalCopyId: id, cardName, setName: 'Set', condition: 'near_mint', isFoil: false, isProxy: false,
  scryfallPrintingId: null, setCode: 'set', rarity: 'common', manaCost: null, typeLine: 'Artifact', priceUsd, colorIdentity: [],
})
const copies = [
  ...Array.from({ length: 100 }, (_, i) => make(i + 1, `Card ${String(i).padStart(3, '0')}`, 1)),
  make(1000, 'Zebra', 50),
  make(1001, 'Zebra', 50),
]

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === '/api/storage/overview') return Response.json({ locations: [], unsortedCount: 0 })
    return Response.json({ locationName: 'Test', locationColor: null, copies })
  }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const names = () => within(screen.getByRole('list', { name: 'Cards' })).getAllByRole('listitem').map((r) => within(r).getAllByRole('button')[0].textContent)

describe('BinderDetail paging', () => {
  it('sorts the whole binder before paging (price and qty)', async () => {
    render(<QueryClientProvider client={new QueryClient()}><BinderDetail kind="location" locationId={1} /></QueryClientProvider>)
    await waitFor(() => expect(names()).toHaveLength(100))
    expect(names()).not.toContain('Zebra')

    fireEvent.click(screen.getByRole('button', { name: 'Sort by price' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sort by price' }))
    expect(names().slice(0, 2)).toEqual(['Zebra', 'Zebra'])

    fireEvent.click(screen.getByRole('button', { name: 'Sort by qty' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sort by qty' }))
    expect(names().slice(0, 2)).toEqual(['Zebra', 'Zebra'])
  })
})
