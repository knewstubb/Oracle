import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { rollupSummaryText, ShortTag, CardStatGrid } from './rollup-phone'

describe('phone roll-up pieces', () => {
  it('summarises counts and leaves out proxies when there are none', () => {
    expect(rollupSummaryText(4, 1, 6)).toBe('4 owned · 1 proxy · 6 in decks')
    expect(rollupSummaryText(2, 0, 0)).toBe('2 owned · 0 in decks')
  })

  it('shows a Short tag only when short', () => {
    const { rerender } = render(<ShortTag shortfall={2} />)
    expect(screen.getByText('Short 2')).toBeTruthy()
    rerender(<ShortTag shortfall={0} />)
    expect(screen.queryByText(/Short/)).toBeNull()
  })

  it('card sheet grid lists Owned, Proxy, Allocated and Short', () => {
    render(<CardStatGrid owned={4} proxy={1} allocated={6} shortfall={1} />)
    for (const l of ['Owned', 'Proxy', 'Allocated', 'Short']) expect(screen.getByText(l)).toBeTruthy()
  })
})
