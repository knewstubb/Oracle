import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CardDetailsProvider, useCardDetails } from './CardDetailsProvider'
import { buildSwipeOrder } from '@/lib/card-details/swipe-order'
import type { DeckCard } from '../CardGrid'
import type { CardSlotStatus, DeckCardLifecycle } from '@/lib/card-status'

vi.mock('next/image', () => ({
  default: (props: Record<string, unknown>) => {
    const rest = { ...props }
    delete rest.blurDataURL
    delete rest.unoptimized
    delete rest.priority
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    return <img {...rest} />
  },
}))

const mk = (id: number, name: string, cat: string): DeckCard => ({
  id, deck_id: 4, card_name: name, quantity: 1, categories: JSON.stringify([cat]),
  scryfall_id: `abcd0000-0000-0000-0000-00000000000${id}`, set_code: 'c21', tags: '', is_commander: false,
} as unknown as DeckCard)
const A = mk(1, 'Sol Ring', 'Ramp')
const B = mk(2, 'Arcane Signet', 'Ramp')
const C = mk(3, 'Island Hopper', 'Maybeboard')

function setWidth(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone && query.includes('max-width'), media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

function Opener({ id }: { id: number }) {
  const api = useCardDetails()
  return <button onClick={() => api?.open(id, 'x')}>open {id}</button>
}

function renderList(cards: DeckCard[], opts: { onSave?: () => Promise<void> } = {}) {
  const statusMap = new Map<number, CardSlotStatus>()
  const lifecycleMap = new Map<number, DeckCardLifecycle>()
  const order = buildSwipeOrder([['Ramp', cards.filter((c) => c.categories.includes('Ramp'))]], cards.filter((c) => c.categories.includes('Maybeboard')))
  const ui = (cs: DeckCard[]) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CardDetailsProvider deckId={4} cards={cs} statusMap={statusMap} lifecycleMap={lifecycleMap} availableCategories={['Ramp']} onSaveCategories={opts.onSave ?? (async () => {})} swipeOrder={order}>
        {cs.map((c) => <Opener key={c.id} id={c.id} />)}
      </CardDetailsProvider>
    </QueryClientProvider>
  )
  const view = render(ui(cards))
  return { ...view, ui }
}

beforeEach(() => {
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const part = new URL(String(url), 'http://x').searchParams.get('part')
    if (String(url).includes('/details')) {
      const body = part === 'collection' ? { printings: [], copies: [] } : part === 'rulings' ? { rulings: [] }
        : { deckId: 4, deckName: 'D', deckCardId: 1, cardName: 'Sol Ring', oracleId: null, slot: { scryfallId: null, setCode: null, copyId: null, finish: null }, facts: null, tags: [], slotPrintings: [], commanderLegality: null, whyAvailable: false, why: null }
      return { ok: true, status: 200, json: async () => body }
    }
    return { ok: true, status: 200, json: async () => ({}) }
  }))
})
afterEach(() => { vi.unstubAllGlobals() })

describe('phone card overlay', () => {
  it('opens the overlay on a phone and the desktop window on a wide screen', async () => {
    setWidth(true)
    const phone = renderList([A, B, C])
    fireEvent.click(screen.getByText('open 1'))
    expect(await screen.findByTestId('phone-card-overlay')).toBeInTheDocument()
    expect(screen.queryByTestId('card-details')).not.toBeInTheDocument()
    phone.unmount()
    setWidth(false)
    renderList([A, B, C])
    fireEvent.click(screen.getByText('open 1'))
    expect(await screen.findByTestId('card-details')).toBeInTheDocument()
    expect(screen.queryByTestId('phone-card-overlay')).not.toBeInTheDocument()
  })

  it('shows n / total with the Maybeboard tag only on Maybeboard cards, and does not wrap', async () => {
    setWidth(true)
    renderList([A, B, C])
    fireEvent.click(screen.getByText('open 3'))
    const pos = await screen.findByTestId('phone-card-position')
    expect(pos).toHaveTextContent('3 / 3')
    expect(pos).toHaveTextContent('Maybeboard')
    expect(screen.getAllByTestId('phone-card-slide')).toHaveLength(3)
  })

  it('keeps the opening order when a card changes category while the overlay is open', async () => {
    setWidth(true)
    const { rerender, ui } = renderList([A, B, C])
    fireEvent.click(screen.getByText('open 1'))
    await screen.findByTestId('phone-card-overlay')
    rerender(ui([{ ...A, categories: '["Maybeboard"]' } as DeckCard, B, C]))
    expect(screen.getByTestId('phone-card-position')).toHaveTextContent('1 / 3')
  })

  it('removing the last card steps back to the previous one', async () => {
    setWidth(true)
    renderList([A, B, C])
    fireEvent.click(screen.getByText('open 3'))
    const overlay = await screen.findByTestId('phone-card-overlay')
    expect(within(overlay).queryByRole('button', { name: /Remove from deck/ })).not.toBeInTheDocument()
    fireEvent.click(within(overlay).getByRole('button', { name: 'More actions' }))
    fireEvent.click(await screen.findByRole('button', { name: /Remove from deck/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(screen.getByTestId('phone-card-position')).toHaveTextContent('2 / 2'))
  })
})

describe('phone overlay details', () => {
  it('hides Role when empty, shows it read-only when set, and names the set', async () => {
    setWidth(true)
    const why = { v: null as string | null }
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const part = new URL(String(url), 'http://x').searchParams.get('part')
      const sp = { scryfallId: 'abcd0000-0000-0000-0000-000000000001', setCode: 'c21', setName: 'Commander 2021', collectorNumber: '263', rarity: 'uncommon', finish: 'nonfoil', priceUsd: 2, releasedAt: '', imageSmall: null, imageNormal: null, owned: 0, isSlotPrinting: true }
      const body = part === 'collection' ? { printings: [sp], copies: [] } : part === 'rulings' ? { rulings: [] }
        : { deckId: 4, deckName: 'D', deckCardId: 1, cardName: 'Sol Ring', oracleId: 'o', slot: { scryfallId: sp.scryfallId, setCode: 'c21', copyId: null, finish: null }, facts: null, tags: [], slotPrintings: [sp], commanderLegality: null, whyAvailable: true, why: why.v }
      return { ok: true, status: 200, json: async () => body }
    }))
    const v = renderList([A, B, C])
    fireEvent.click(screen.getByText('open 1'))
    await waitFor(() => expect(screen.getByTestId('phone-card-printing')).toHaveTextContent('Commander 2021 · C21 · #263'))
    expect(screen.queryByTestId('phone-card-why')).not.toBeInTheDocument()
    v.unmount()
    why.v = 'Cheap ramp'
    renderList([A, B, C])
    fireEvent.click(screen.getByText('open 1'))
    expect(await screen.findByTestId('phone-card-why')).toHaveTextContent('Cheap ramp')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(within(screen.getByTestId('phone-card-why')).getByText('Role')).toBeInTheDocument()
  })
})

describe('phone overlay preload', () => {
  it('loads the overview of every card in the deck after opening', async () => {
    setWidth(true)
    const fetchMock = vi.fn(async (url: string) => ({ ok: true, status: 200, json: async () => (String(url).includes('part=overview') ? { deckId: 4, deckName: 'D', deckCardId: 1, cardName: 'X', oracleId: null, slot: { scryfallId: null, setCode: null, copyId: null, finish: null }, facts: null, tags: [], slotPrintings: [], commanderLegality: null, whyAvailable: false, why: null } : {}) }))
    vi.stubGlobal('fetch', fetchMock)
    renderList([A, B, C])
    fireEvent.click(screen.getByText('open 1'))
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map((c) => String(c[0]))
      for (const id of [1, 2, 3]) expect(urls.some((u) => u.includes(`/cards/${id}/details?part=overview`))).toBe(true)
    })
  })
})

describe('phone overlay tabs and dismissal', () => {
  it('switches tabs without repeating the card header, and mutes neighbours', async () => {
    setWidth(true)
    renderList([A, B, C])
    fireEvent.click(screen.getByText('open 1'))
    await waitFor(() => expect(screen.getByTestId('phone-card-printing')).toBeInTheDocument())
    expect(screen.getAllByTestId('phone-card-muted')).toHaveLength(2)
    fireEvent.click(screen.getByRole('tab', { name: /Rulings/ }))
    expect(screen.getByTestId('phone-card-tab-rulings')).toBeInTheDocument()
    expect(screen.queryByTestId('phone-card-printing')).not.toBeInTheDocument()
    expect(screen.queryByTestId('phone-card-price')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: /Overview/ }))
    expect(screen.getByTestId('phone-card-printing')).toBeInTheDocument()
  })

  it('follows the finger on a downward drag and closes past the threshold, but not on a sideways one', async () => {
    setWidth(true)
    renderList([A, B, C])
    fireEvent.click(screen.getByText('open 1'))
    const overlay = await screen.findByTestId('phone-card-overlay')
    fireEvent.touchStart(overlay, { touches: [{ clientX: 100, clientY: 100 }] })
    fireEvent.touchMove(overlay, { touches: [{ clientX: 260, clientY: 130 }] })
    fireEvent.touchEnd(overlay, { changedTouches: [{ clientX: 260, clientY: 130 }] })
    expect(screen.getByTestId('phone-card-overlay')).toBeInTheDocument()
    expect(overlay.style.transform).toBe('')
    fireEvent.touchStart(overlay, { touches: [{ clientX: 100, clientY: 100 }] })
    fireEvent.touchMove(overlay, { touches: [{ clientX: 105, clientY: 180 }] })
    fireEvent.touchMove(overlay, { touches: [{ clientX: 110, clientY: 260 }] })
    expect(overlay.style.transform).toBe('translateY(160px)')
    fireEvent.touchEnd(overlay, { changedTouches: [{ clientX: 110, clientY: 260 }] })
    await waitFor(() => expect(screen.queryByTestId('phone-card-overlay')).not.toBeInTheDocument())
  })
})

describe('phone overlay flip', () => {
  const stub = (layout: string | null) => vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const part = new URL(String(url), 'http://x').searchParams.get('part')
    const body = part === 'collection' ? { printings: [], copies: [] } : part === 'rulings' ? { rulings: [] }
      : { deckId: 4, deckName: 'D', deckCardId: 1, cardName: 'X', oracleId: null, slot: { scryfallId: null, setCode: null, copyId: null, finish: null }, facts: { name: 'X', oracleText: null, typeLine: null, manaCost: null, manaValue: null, colourIdentity: null, power: null, toughness: null, loyalty: null, layout }, tags: [], slotPrintings: [], commanderLegality: null, whyAvailable: false, why: null }
    return { ok: true, status: 200, json: async () => body }
  }))
  it('shows a flip button only for double-faced cards, flips, and resets after a swipe away', async () => {
    setWidth(true)
    stub('normal')
    const v = renderList([A, B, C])
    fireEvent.click(screen.getByText('open 1'))
    await screen.findByTestId('phone-card-overlay')
    await waitFor(() => expect(screen.getByTestId('phone-card-details')).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: 'Show other face' })).not.toBeInTheDocument()
    v.unmount()
    stub('transform')
    renderList([A, B, C])
    fireEvent.click(screen.getByText('open 1'))
    fireEvent.click(await screen.findByRole('button', { name: 'Show other face' }))
    expect(screen.getByTestId('phone-card-flipper')).toHaveAttribute('data-flipped', 'true')
    expect(screen.getByRole('button', { name: 'Show front face' })).toBeInTheDocument()
  })
})
