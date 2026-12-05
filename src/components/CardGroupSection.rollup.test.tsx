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
    expect(row).toHaveTextContent('2 printings')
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
