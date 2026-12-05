import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { BottomSheet, SheetChip } from './BottomSheet'
import { SwipeRow } from './SwipeRow'

describe('BottomSheet', () => {
  it('shows its title and content only while open, and closes from the close button', () => {
    const onOpenChange = vi.fn()
    const { rerender } = render(<BottomSheet open={false} onOpenChange={onOpenChange} title="Filters"><p>Body</p></BottomSheet>)
    expect(screen.queryByText('Body')).toBeNull()
    rerender(<BottomSheet open onOpenChange={onOpenChange} title="Filters"><p>Body</p></BottomSheet>)
    expect(screen.getByText('Body')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /close/i }))
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
  })

  it('marks the chosen chip as pressed', () => {
    render(<SheetChip active>All</SheetChip>)
    expect(screen.getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('true')
  })
})

describe('SwipeRow', () => {
  it('runs onTap for a plain tap and shows actions that fire on click', () => {
    const onTap = vi.fn()
    const onAction = vi.fn()
    render(<SwipeRow onTap={onTap} actions={[{ label: 'Remove', onAction, tone: 'danger' }]}><span>Row</span></SwipeRow>)
    fireEvent.click(screen.getByText('Row'))
    expect(onTap).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByText('Remove'))
    expect(onAction).toHaveBeenCalledTimes(1)
  })
})
