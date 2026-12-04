import { describe, it, expect } from 'vitest'
import { COLUMNS, defaultColumnIds, parseColumnIds, resolveMobileColumn, cellText } from './collection-columns'
import { PRINTING_SORT_FIELDS } from './collection-filters'
import { sortPrintingRows, type PrintingRowResponse } from './collection-printing-utils'
import { buildCardLine, destinationForBinder } from '@/components/collection/CollectionAddButton'

describe('collection columns', () => {
  it('lists every Archidekt column and every sortable one has a server sort key', () => {
    expect(COLUMNS.length).toBeGreaterThanOrEqual(25)
    for (const c of COLUMNS) if (c.sort) expect(PRINTING_SORT_FIELDS).toContain(c.sort)
    expect(COLUMNS.filter((c) => c.sort === null).map((c) => c.id)).toEqual(['rowOptions'])
  })

  it('keeps Name and Row options on, and falls back to defaults for bad stored values', () => {
    expect(parseColumnIds('["price"]')).toEqual(['name', 'price', 'rowOptions'])
    expect(parseColumnIds('nonsense')).toEqual(defaultColumnIds())
    expect(parseColumnIds(null)).toEqual(defaultColumnIds())
  })

  it('picks a visible, sortable phone column (Price by default)', () => {
    expect(resolveMobileColumn(null, defaultColumnIds())).toBe('price')
    expect(resolveMobileColumn('rarity', defaultColumnIds())).toBe('rarity')
    expect(resolveMobileColumn('language', defaultColumnIds())).toBe('price')
  })

  it('shows nothing for columns without data yet', () => {
    const row = { usedByCount: 0 } as PrintingRowResponse
    for (const c of COLUMNS.filter((x) => !x.hasData)) expect(cellText(c.id, row)).toBeNull()
  })
})

describe('sorting the new columns', () => {
  const row = (name: string, extra: Partial<PrintingRowResponse>) => ({ cardName: name, quantity: 1, ...extra }) as PrintingRowResponse
  it('sorts by mana value and puts empty values last in both directions', () => {
    const rows = [row('A', { manaValue: null }), row('B', { manaValue: 5 }), row('C', { manaValue: 1 })]
    expect(sortPrintingRows(rows, 'manaValue', 'asc').map((r) => r.cardName)).toEqual(['C', 'B', 'A'])
    expect(sortPrintingRows(rows, 'manaValue', 'desc').map((r) => r.cardName)).toEqual(['B', 'C', 'A'])
  })
})

describe('Add to collection helpers', () => {
  it('writes a text-list line the importer understands', () => {
    expect(buildCardLine(2, 'Sol Ring', { setCode: 'c21', collectorNumber: '263' }, 'foil')).toBe('2 Sol Ring (C21) 263 *F*')
    expect(buildCardLine(1, 'Sol Ring', null, 'nonfoil')).toBe('1 Sol Ring')
  })
  it('defaults the destination to the open binder, else Unsorted', () => {
    expect(destinationForBinder(7)).toEqual({ kind: 'storage', locationId: 7 })
    expect(destinationForBinder(null)).toEqual({ kind: 'unsorted' })
  })
})
