import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BinderCardTable, groupCopiesByType } from './BinderCardTable'
import { CARD_LIST_ROW_CLASS } from '@/components/card-list/CardListSection'
import type { StorageCopy } from '@/lib/storage/copies'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
afterEach(() => cleanup())

const copy = (id: number, cardName: string, typeLine: string, extra: Partial<StorageCopy> = {}): StorageCopy => ({
  physicalCopyId: id, cardName, setName: 'Commander Masters', condition: 'near_mint', isFoil: false, isProxy: false,
  scryfallPrintingId: null, setCode: 'cmm', rarity: 'rare', manaCost: '{1}', typeLine, priceUsd: 1.5, ...extra,
})
const copies = [
  copy(1, 'Sol Ring', 'Artifact'),
  copy(2, 'Llanowar Elves', 'Creature — Elf Druid'),
  copy(3, 'Cultivate', 'Sorcery', { isProxy: true }),
  copy(4, 'Birds of Paradise', 'Creature — Bird'),
]

describe('groupCopiesByType', () => {
  it('uses the deck list type order and sorts names inside each section', () => {
    expect(groupCopiesByType(copies).map(([t, l]) => [t, l.map((c) => c.cardName)])).toEqual([
      ['Creature', ['Birds of Paradise', 'Llanowar Elves']],
      ['Sorcery', ['Cultivate']],
      ['Artifact', ['Sol Ring']],
    ])
  })
})

describe('BinderCardTable', () => {
  it('renders deck-list sections and rows with per-copy actions', () => {
    render(<QueryClientProvider client={new QueryClient()}><BinderCardTable copies={copies} /></QueryClientProvider>)
    expect(screen.getByText('Creature (2)')).toBeTruthy()
    const rows = within(screen.getByRole('list', { name: 'Creature cards' })).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0].className).toBe(CARD_LIST_ROW_CLASS)
    expect(screen.getByText('Proxy')).toBeTruthy()
    expect(screen.getAllByText('Assign').length).toBe(4)
    expect(screen.queryByText('Add to Picklist')).toBeNull()
  })
})
