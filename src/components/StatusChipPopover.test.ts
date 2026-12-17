import { describe, it, expect } from 'vitest'
import { formatPrintingNumber } from './StatusChipPopover'

describe('formatPrintingNumber', () => {
  it('combines set code and collector number', () => {
    expect(formatPrintingNumber('c21', '263')).toBe('C21 #263')
  })
  it('falls back to the number alone', () => {
    expect(formatPrintingNumber(null, '12a')).toBe('#12a')
  })
  it('returns null without a collector number', () => {
    expect(formatPrintingNumber('c21', null)).toBeNull()
  })
})
