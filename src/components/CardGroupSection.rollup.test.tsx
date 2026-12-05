import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CardGroupSection } from './CardGroupSection'
import { ROLL_UP_BASICS_KEY } from '@/hooks/useRollUpBasics'
import type { DeckCard } from './CardGrid'

const land = (id: number, set: string, scryfall: string, quantity = 1): DeckCard =>
  ({ id, card_name: 'Island', quantity, scryfall_id: scryfall, set_code: set, categories: '["Land"]', type_line: 'Basic Land — Island' }) as unknown as DeckCard

function renderLands(cards: DeckCard[], groupName = 'Land') {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <CardGroupSection groupName={groupName} groupCards={cards} statusMap={new Map()} lifecycleMap={new Map()} deckId={4} physicalCopyMap={new Map()} />
    </QueryClientProvider>,
  )
}

describe('Roll up basics switch', () => {
  beforeEach(() => localStorage.clear())

  it('replaces the Add generic basic button and sits left of the caret', () => {
    renderLands([land(1, 'neo', 'a')])
    expect(screen.queryByRole('button', { name: 'Add generic basic' })).toBeNull()
    const sw = screen.getByRole('switch', { name: 'Roll up basics' })
    const caret = document.querySelector('#category-land svg.lucide-chevron-down') as Element
    expect(sw.compareDocumentPosition(caret) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('off: one row per printing; on: one row per basic name with the total, and the choice is remembered', async () => {
    const user = userEvent.setup()
    const cards = [land(1, 'neo', 'a', 1), land(2, 'neo', 'a', 1), land(3, 'dmu', 'b', 1)]
    const { unmount } = renderLands(cards)
    expect(screen.getByText('Island (NEO)')).toBeInTheDocument()
    expect(screen.getByText('Island (DMU)')).toBeInTheDocument()

    await user.click(screen.getByRole('switch', { name: 'Roll up basics' }))
    const row = screen.getByTestId('rolled-up-basic')
    expect(row).toHaveTextContent('3')
    expect(row).toHaveTextContent('Island')
    expect(row).not.toHaveTextContent('printings')
    expect(screen.getByText('Island', { selector: '[title]' })).toHaveAttribute('title', expect.stringContaining('2 printings'))
    expect(screen.queryByText('Island (NEO)')).toBeNull()
    expect(localStorage.getItem(ROLL_UP_BASICS_KEY)).toBe('true')

    unmount()
    renderLands(cards)
    expect(screen.getByRole('switch', { name: 'Roll up basics' })).toBeChecked()
    expect(screen.getByTestId('rolled-up-basic')).toBeInTheDocument()
  })

  it('is not shown on other sections', () => {
    renderLands([], 'Artifact')
    expect(screen.queryByRole('switch', { name: 'Roll up basics' })).toBeNull()
  })
})

describe('Rolled-up basics show sleeved state', () => {
  beforeEach(() => localStorage.setItem(ROLL_UP_BASICS_KEY, 'true'))

  const renderWith = (lifecycle: Map<number, 'sleeved' | 'planned'>) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <CardGroupSection groupName="Land" groupCards={[land(1, 'neo', 'a', 1), land(2, 'neo', 'a', 1), land(3, 'dmu', 'b', 1)]} statusMap={new Map()} lifecycleMap={lifecycle} deckId={4} physicalCopyMap={new Map()} />
      </QueryClientProvider>,
    )

  it('all sleeved, none sleeved, or a partial count', () => {
    const { unmount } = renderWith(new Map([[1, 'sleeved'], [2, 'sleeved'], [3, 'sleeved']]))
    expect(screen.getByRole('img', { name: 'All 3 sleeved' })).toHaveAttribute('data-state', 'all')
    unmount()
    const r2 = renderWith(new Map([[1, 'planned'], [2, 'planned'], [3, 'planned']]))
    expect(screen.getByTestId('rolled-up-sleeved')).toHaveAttribute('data-state', 'none')
    r2.unmount()
    renderWith(new Map([[1, 'sleeved'], [2, 'planned'], [3, 'sleeved']]))
    const badge = screen.getByRole('img', { name: '2 of 3 sleeved' })
    expect(badge).toHaveAttribute('data-state', 'partial')
    expect(badge).toHaveAttribute('title', '2 of 3 sleeved')
  })
})

describe('Rolled-up basics price', () => {
  beforeEach(() => localStorage.setItem(ROLL_UP_BASICS_KEY, 'true'))

  it('shows the total value of every rolled-up copy in the price column', () => {
    const priced = (id: number, set: string, price: number, quantity = 1) => ({ ...land(id, set, set, quantity), price_usd: price }) as DeckCard
    render(
      <QueryClientProvider client={new QueryClient()}>
        <CardGroupSection groupName="Land" groupCards={[priced(1, 'neo', 0.25, 2), priced(2, 'dmu', 1.1)]} statusMap={new Map()} lifecycleMap={new Map()} deckId={4} physicalCopyMap={new Map()} />
      </QueryClientProvider>,
    )
    expect(screen.getByTestId('rolled-up-price')).toHaveTextContent('$1.60')
  })
})
