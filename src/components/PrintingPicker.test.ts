import { describe, it, expect } from 'vitest'
import { summariseOwnedCopies } from './PrintingPicker'

describe('summariseOwnedCopies', () => {
  it('counts copies per printing and lists each finish', () => {
    const m = summariseOwnedCopies([
      { scryfallPrintingId: 'a', finish: 'foil' },
      { scryfallPrintingId: 'a', finish: 'nonfoil' },
      { scryfallPrintingId: 'a' },
      { scryfallPrintingId: 'b', finish: 'etched' },
    ])
    expect(m.get('a')).toEqual({ total: 3, finishLabel: '1 foil, 2 nonfoil' })
    expect(m.get('b')).toEqual({ total: 1, finishLabel: '1 etched' })
    expect(m.get('c')).toBeUndefined()
  })
})
