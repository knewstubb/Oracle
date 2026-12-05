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

  it('a left drag reveals actions and does not count as a tap', () => {
    const onTap = vi.fn()
    render(<SwipeRow onTap={onTap} actions={[{ label: 'Remove', onAction: () => {} }]}><span>Row</span></SwipeRow>)
    const row = screen.getByText('Row').parentElement as HTMLElement
    fireEvent.pointerDown(row, { clientX: 300, clientY: 10 })
    fireEvent.pointerMove(row, { clientX: 200, clientY: 12 })
    fireEvent.pointerUp(row, { clientX: 200, clientY: 12 })
    fireEvent.click(screen.getByText('Row'))
    expect(onTap).not.toHaveBeenCalled()
    expect(row.style.transform).toBe('translateX(-76px)')
  })

  it('a mostly vertical drag is left to scrolling', () => {
    render(<SwipeRow actions={[{ label: 'Remove', onAction: () => {} }]}><span>Row</span></SwipeRow>)
    const row = screen.getByText('Row').parentElement as HTMLElement
    fireEvent.pointerDown(row, { clientX: 300, clientY: 10 })
    fireEvent.pointerMove(row, { clientX: 290, clientY: 80 })
    fireEvent.pointerUp(row)
    expect(row.style.transform).toBe('translateX(0px)')
  })
})
