import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CardsTab } from './CardsTab'
import type { DeckCard } from './CardGrid'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))
vi.mock('@/hooks/useIsMobile', () => ({ useIsMobile: () => true }))

const sampleCards: DeckCard[] = [
  {
    id: 1,
    deck_id: 7,
    card_name: 'Korvold, Fae-Cursed King',
    scryfall_id: 'scry-1',
    set_code: 'eld',
    quantity: 1,
    categories: '["Commander"]',
    tags: '[]',
    is_commander: true,
    type_line: 'Legendary Creature — Dragon Noble',
    mana_cost: '{2}{B}{R}{G}',
  },
  {
    id: 2,
    deck_id: 7,
    card_name: 'Sol Ring',
    scryfall_id: 'scry-2',
    set_code: 'c21',
    quantity: 1,
    categories: '["Ramp"]',
    tags: '[]',
    is_commander: false,
    type_line: 'Artifact',
    mana_cost: '{1}',
  },
  {
    id: 3,
    deck_id: 7,
    card_name: 'Mayhem Devil',
    scryfall_id: 'scry-3',
    set_code: 'war',
    quantity: 1,
    categories: '["Other"]',
    tags: '[]',
    is_commander: false,
    type_line: 'Creature — Devil',
    mana_cost: '{1}{B}{R}',
  },
]

let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  fetchMock = vi.fn(async (url: string) => {
    if (url.includes('/card-statuses')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          cards: [],
          counts: { total: 3, original: 3, proxy: 0, available: 0, claimed: 0, unowned: 0 },
        }),
      }
    }
    if (url.includes('/api/cards/suggest-categories')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          results: [
            {
              cardName: 'Mayhem Devil',
              suggestions: [{ category: 'Payoffs', confidence: 'high', source: 'tag', sourceValue: 'sacrifice' }],
              tags: [],
            },
          ],
        }),
      }
    }
    if (url.includes('/api/wishlist')) {
      return { ok: true, status: 200, json: async () => ({ items: [] }) }
    }
    return { ok: true, status: 200, json: async () => ({ data: [] }) }
  })
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function renderCardsTab(extraProps: Partial<React.ComponentProps<typeof CardsTab>> = {}) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CardsTab cards={sampleCards} deckId={7} commanderName="Korvold, Fae-Cursed King" {...extraProps} />
    </QueryClientProvider>,
  )
}

describe('CardsTab mobile layout', () => {
  it('renders a condensed single-row toolbar with Search and Display and no inline Group, Sort, Auto-Categorize, or Add card controls', () => {
    renderCardsTab()

    expect(screen.getByRole('searchbox', { name: 'Search cards' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Display' })).toBeInTheDocument()

    expect(screen.queryByRole('combobox', { name: 'Group by' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Sort by/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Auto-Categorize/ })).toBeNull()
    expect(screen.queryByRole('combobox', { name: /Search for a card to add/ })).toBeNull()
  })

  it('opens the Display sheet, updates Group by, Sort by, and Gallery view, and resets to defaults', async () => {
    const user = userEvent.setup()
    renderCardsTab()

    await user.click(screen.getByRole('button', { name: 'Display' }))
    const dialog = await screen.findByRole('dialog', { name: 'Display' })

    const groupGroup = within(dialog).getByRole('group', { name: 'Group by' })
    const sortGroup = within(dialog).getByRole('group', { name: 'Sort by' })
    const viewGroup = within(dialog).getByRole('group', { name: 'View mode' })

    // Change Group by to Type
    await user.click(within(groupGroup).getByRole('button', { name: 'Type' }))
    expect(within(groupGroup).getByRole('button', { name: 'Type' })).toHaveAttribute('aria-pressed', 'true')

    // Change Sort by to CMC
    await user.click(within(sortGroup).getByRole('button', { name: 'CMC' }))
    expect(within(sortGroup).getByRole('button', { name: 'CMC' })).toHaveAttribute('aria-pressed', 'true')

    // Switch View to Gallery
    await user.click(within(viewGroup).getByRole('button', { name: 'Gallery' }))
    expect(within(viewGroup).getByRole('button', { name: 'Gallery' })).toHaveAttribute('aria-pressed', 'true')

    // Reset restores defaults
    await user.click(within(dialog).getByRole('button', { name: 'Reset' }))
    expect(within(groupGroup).getByRole('button', { name: 'Category' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(sortGroup).getByRole('button', { name: 'Name' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(viewGroup).getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('opens the Add card sheet from the app + button (no floating pill) with search input and Maybeboard toggle', async () => {
    const user = userEvent.setup()
    renderCardsTab()

    expect(screen.queryByRole('button', { name: 'Add card' })).toBeNull()
    act(() => { window.dispatchEvent(new CustomEvent('oracle:add-card')) })

    const dialog = await screen.findByRole('dialog', { name: 'Add card' })
    expect(within(dialog).getByRole('combobox', { name: 'Search for a card to add' })).toBeInTheDocument()
    const mbSwitch = within(dialog).getByRole('switch', { name: 'Add to Maybeboard' })
    expect(mbSwitch).toHaveAttribute('aria-checked', 'false')

    await user.click(mbSwitch)
    expect(within(dialog).getByRole('combobox', { name: 'Search for a card to add to maybeboard' })).toBeInTheDocument()
  })

  it('opens the Auto-Categorize dialog when autoCatOpen is true and fetches category suggestions', async () => {
    renderCardsTab({ autoCatOpen: true, onAutoCatOpenChange: vi.fn() })

    expect(await screen.findByRole('dialog', { name: 'Auto-Categorize Cards' })).toBeInTheDocument()
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/cards/suggest-categories',
        expect.objectContaining({ method: 'POST' }),
      )
    })
  })
})
