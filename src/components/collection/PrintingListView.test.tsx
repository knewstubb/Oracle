import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { defaultColumnIds } from '@/lib/collection-columns'

const mobile = vi.hoisted(() => ({ value: false }))
vi.mock('@/hooks/useIsMobile', () => ({ useIsMobile: () => mobile.value }))

import { PrintingListView } from './PrintingListView'

function headerLabels() {
  const header = screen.getByTestId('printing-list-header')
  return Array.from(header.querySelectorAll('button')).map((b) => b.textContent?.trim())
}

const props = { rows: [], sortField: 'cardName' as const, sortDirection: 'asc' as const, onSort: () => {}, rolledUp: true }

describe('By card header order', () => {
  beforeEach(() => { mobile.value = false })

  it('desktop: Owned header comes before Name', () => {
    render(<PrintingListView {...props} columns={defaultColumnIds(true)} />)
    const labels = headerLabels()
    expect(labels.indexOf('Owned')).toBeGreaterThan(-1)
    expect(labels.indexOf('Owned')).toBeLessThan(labels.indexOf('Name'))
  })

  it('mobile: Own header comes before Name', () => {
    mobile.value = true
    render(<PrintingListView {...props} columns={defaultColumnIds(true)} />)
    const labels = headerLabels()
    expect(labels.indexOf('Own')).toBeLessThan(labels.indexOf('Name'))
  })
})
