import { describe, expect, it } from 'vitest'
import { BRACKETS, bracketLabel, bracketNeedsReview, bracketReviewNote } from './deck-bracket'

describe('brackets after the 14 Dec 2026 update', () => {
  it('uses the new names', () => {
    expect(BRACKETS.map((b) => b.name)).toEqual(['Exhibition', 'Battlecruiser', 'Clash', 'High-Power', 'Unlimited'])
    expect(bracketLabel(5)).toBe('5 Unlimited')
  })
  it('flags only set brackets saved before the change', () => {
    expect(bracketNeedsReview(4, '2026-12-01T00:00:00Z')).toBe(true)
    expect(bracketNeedsReview(4, '2026-12-15T00:00:00Z')).toBe(false)
    expect(bracketNeedsReview(null, '2026-12-01T00:00:00Z')).toBe(false)
    expect(bracketNeedsReview(3, null)).toBe(false)
  })
  it('explains the old meaning', () => {
    expect(bracketReviewNote(4)).toContain('4 Optimized')
    expect(bracketReviewNote(4)).toContain('5 Unlimited')
  })
})
