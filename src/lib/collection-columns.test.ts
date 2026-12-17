import { describe, it, expect } from 'vitest'
import { COLUMNS, columnsFor, defaultColumnIds, parseColumnIds, resolveMobileColumn, cellText } from './collection-columns'
import { PRINTING_SORT_FIELDS } from './collection-filters'
import { shortfallOf, sortPrintingRows, type PrintingRowResponse } from './collection-printing-utils'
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

describe('roll up columns', () => {
  it('hides single-printing columns and adds Owned, Proxy, Allocated and Short', () => {
    const ids = columnsFor(true).map((c) => c.id)
    for (const gone of ['quantity', 'rarity', 'edition', 'editionDate', 'finish', 'condition', 'collectorNumber']) expect(ids).not.toContain(gone)
    expect(defaultColumnIds(true)).toEqual(expect.arrayContaining(['owned', 'proxy', 'allocated', 'short']))
    expect(columnsFor(false).map((c) => c.id)).not.toContain('short')
  })
  it('puts Owned before Name on desktop and keeps Quantity before Name in the printing view', () => {
    const ids = defaultColumnIds(true)
    expect(ids.indexOf('owned')).toBeLessThan(ids.indexOf('name'))
    expect(parseColumnIds('["owned","price"]', true).slice(0, 2)).toEqual(['owned', 'name'])
    const printing = defaultColumnIds(false)
    expect(printing.indexOf('quantity')).toBeLessThan(printing.indexOf('name'))
  })
  it('keeps its own saved choice and defaults the phone column to Short', () => {
    expect(parseColumnIds('["price","rarity","short"]', true)).toEqual(['name', 'short', 'price', 'rowOptions'])
    expect(resolveMobileColumn(null, defaultColumnIds(true), true)).toBe('short')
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

describe('sorting roll up counts', () => {
  const row = (name: string, extra: Partial<PrintingRowResponse>) => ({ cardName: name, quantity: 1, ...extra }) as PrintingRowResponse
  it('sorts by short, owned and proxies', () => {
    const rows = [row('A', { shortfall: 0, originalQty: 3, proxyQty: 0 }), row('B', { shortfall: 2, originalQty: 1, proxyQty: 2 })]
    expect(sortPrintingRows(rows, 'shortfall', 'desc').map((r) => r.cardName)).toEqual(['B', 'A'])
    expect(sortPrintingRows(rows, 'ownedCount', 'desc').map((r) => r.cardName)).toEqual(['A', 'B'])
    expect(sortPrintingRows(rows, 'proxyCount', 'desc').map((r) => r.cardName)).toEqual(['B', 'A'])
  })
  it('counts proxies as short: demand minus real copies only', () => {
    expect(shortfallOf(3, 1)).toBe(2)
    expect(shortfallOf(1, 4)).toBe(0)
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
