import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { rollupSummaryText, ShortTag, CardStatGrid } from './rollup-phone'
import { RollupRow } from './RollupRow'

function phone(matches: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches, media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false, onchange: null,
  }))
}
afterEach(() => vi.unstubAllGlobals())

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

  it('Card Management row on a phone is a tall tap row that opens details and offers a Select swipe action', () => {
    phone(true)
    const onRowClick = vi.fn()
    const onCheckboxToggle = vi.fn()
    render(<RollupRow oracleId="o" cardName="Sol Ring" ownedCount={4} proxyCount={1} allocatedCount={6} shortfall={1} isActive={false} triState="unchecked" onRowClick={onRowClick} onCheckboxToggle={onCheckboxToggle} />)
    expect(screen.getByText('4 owned · 1 proxy · 6 in decks')).toBeTruthy()
    fireEvent.click(screen.getByText('Sol Ring'))
    expect(onRowClick).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByText('Select'))
    expect(onCheckboxToggle).toHaveBeenCalledTimes(1)
  })
})
