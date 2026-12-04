import { describe, it, expect } from 'vitest'
import { InvalidLocationFilter, parseLocationFilter } from './location-filter'

describe('parseLocationFilter', () => {
  it('reads a binder id and the three system places', () => {
    expect(parseLocationFilter(null)).toBeNull()
    expect(parseLocationFilter('')).toBeNull()
    expect(parseLocationFilter('12')).toEqual({ kind: 'binder', locationId: 12 })
    expect(parseLocationFilter('none')).toEqual({ kind: 'none' })
    expect(parseLocationFilter('in_hand')).toEqual({ kind: 'in_hand' })
    expect(parseLocationFilter('missing')).toEqual({ kind: 'missing' })
  })

  it('rejects anything else', () => {
    for (const bad of ['0', '-3', 'abc', '1.5', 'unsorted']) {
      expect(() => parseLocationFilter(bad)).toThrow(InvalidLocationFilter)
    }
  })
})
