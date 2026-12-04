import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { PageRail, PageFooter } from './PageRail'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/components/connector/PendingChip', () => ({ PendingChip: () => null }))

describe('PageRail', () => {
  it('shows the title and calls onSelect for an item', () => {
    const onSelect = vi.fn()
    render(
      <PageRail
        title="Wishlist"
        ariaLabel="Wishlist views"
        groups={[{ label: 'Show', items: [{ key: 'all', label: 'All', count: 3 }, { key: 'x', label: 'Other' }] }]}
        activeKey="all"
        onSelect={onSelect}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Wishlist', level: 1 })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Other/ }))
    expect(onSelect).toHaveBeenCalledWith('x')
  })
  it('renders footer text', () => {
    render(<PageFooter data-testid="f">Showing 1 of 2</PageFooter>)
    expect(screen.getByTestId('f').textContent).toBe('Showing 1 of 2')
  })
})
