/**
 * Columns of the Collection list: which exist, which are on by default, which have data yet, and the
 * remembered choice (per browser). Names follow Archidekt's column picker.
 */
import { frontFace, parseTypeLine } from '@/lib/type-line'
import { formatPrice, type PrintingRowResponse } from '@/lib/collection-printing-utils'
import type { PrintingSortField } from '@/lib/collection-filters'

export type ColumnId =
  | 'quantity' | 'name' | 'finish' | 'rarity' | 'edition' | 'editionCode' | 'editionDate' | 'collectorNumber'
  | 'language' | 'condition' | 'labels' | 'price' | 'priceEur' | 'purchasePrice' | 'artist' | 'dateAdded'
  | 'dateUpdated' | 'castingCost' | 'manaValue' | 'types' | 'power' | 'toughness' | 'loyalty' | 'scryfallId'
  | 'allocation' | 'rowOptions' | 'owned' | 'proxy' | 'allocated' | 'short'

export interface ColumnDef {
  id: ColumnId
  label: string
  /** Server sort key; null = cannot sort (Row options). */
  sort: PrintingSortField | null
  /** Ticked the first time (and after Reset). */
  defaultOn: boolean
  /** Name and Row options: always shown. */
  required?: boolean
  /** False = the database has nothing for this yet; the column shows a dash. */
  hasData: boolean
  /** Pixel width (Name takes the spare space instead). */
  width: number
  align: 'left' | 'center' | 'right'
  /** printing = only when one row is one printing; rollup = only when Roll up is on; absent = both. */
  scope?: 'printing' | 'rollup'
}

/** In the order Archidekt lists them, with our Allocation column before Row options. */
export const COLUMNS: readonly ColumnDef[] = [
  { id: 'quantity', label: 'Quantity', sort: 'quantity', defaultOn: true, hasData: true, width: 56, align: 'center', scope: 'printing' },
  { id: 'name', label: 'Name', sort: 'cardName', defaultOn: true, required: true, hasData: true, width: 0, align: 'left' },
  { id: 'owned', label: 'Owned', sort: 'ownedCount', defaultOn: true, hasData: true, width: 72, align: 'right', scope: 'rollup' },
  { id: 'proxy', label: 'Proxy', sort: 'proxyCount', defaultOn: true, hasData: true, width: 72, align: 'right', scope: 'rollup' },
  { id: 'allocated', label: 'Allocated', sort: 'allocatedCount', defaultOn: true, hasData: true, width: 92, align: 'right', scope: 'rollup' },
  { id: 'short', label: 'Short', sort: 'shortfall', defaultOn: true, hasData: true, width: 84, align: 'right', scope: 'rollup' },
  { id: 'finish', label: 'Finish', sort: 'finish', defaultOn: true, hasData: true, width: 72, align: 'left', scope: 'printing' },
  { id: 'rarity', label: 'Rarity', sort: 'rarity', defaultOn: true, hasData: true, width: 64, align: 'center', scope: 'printing' },
  { id: 'edition', label: 'Edition', sort: 'setCode', defaultOn: true, hasData: true, width: 180, align: 'left', scope: 'printing' },
  { id: 'editionCode', label: 'Edition code', sort: 'editionCode', defaultOn: true, hasData: true, width: 96, align: 'left', scope: 'printing' },
  { id: 'editionDate', label: 'Edition date', sort: 'editionDate', defaultOn: false, hasData: true, width: 108, align: 'left', scope: 'printing' },
  { id: 'collectorNumber', label: 'Collector number', sort: 'collectorNumber', defaultOn: false, hasData: true, width: 120, align: 'left', scope: 'printing' },
  { id: 'language', label: 'Language', sort: 'language', defaultOn: false, hasData: true, width: 84, align: 'left', scope: 'printing' },
  { id: 'condition', label: 'Condition', sort: 'condition', defaultOn: false, hasData: true, width: 88, align: 'left', scope: 'printing' },
  { id: 'labels', label: 'Collection labels', sort: 'labels', defaultOn: false, hasData: false, width: 130, align: 'left', scope: 'printing' },
  { id: 'price', label: 'Price', sort: 'price', defaultOn: true, hasData: true, width: 80, align: 'right' },
  { id: 'priceEur', label: 'Price 2 (EUR)', sort: 'priceEur', defaultOn: false, hasData: true, width: 96, align: 'right' },
  { id: 'purchasePrice', label: 'Purchase price', sort: 'purchasePrice', defaultOn: false, hasData: true, width: 110, align: 'right', scope: 'printing' },
  { id: 'artist', label: 'Artist', sort: 'artist', defaultOn: false, hasData: false, width: 120, align: 'left', scope: 'printing' },
  { id: 'dateAdded', label: 'Date added', sort: 'dateAdded', defaultOn: true, hasData: true, width: 104, align: 'left', scope: 'printing' },
  { id: 'dateUpdated', label: 'Date updated', sort: 'dateUpdated', defaultOn: false, hasData: false, width: 108, align: 'left', scope: 'printing' },
  { id: 'castingCost', label: 'Casting cost', sort: 'castingCost', defaultOn: false, hasData: true, width: 108, align: 'left' },
  { id: 'manaValue', label: 'Mana value', sort: 'manaValue', defaultOn: false, hasData: true, width: 92, align: 'right' },
  { id: 'types', label: 'Types', sort: 'types', defaultOn: true, hasData: true, width: 140, align: 'left' },
  { id: 'power', label: 'Power', sort: 'power', defaultOn: false, hasData: true, width: 64, align: 'right' },
  { id: 'toughness', label: 'Toughness', sort: 'toughness', defaultOn: false, hasData: true, width: 84, align: 'right' },
  { id: 'loyalty', label: 'Loyalty', sort: 'loyalty', defaultOn: false, hasData: false, width: 72, align: 'right' },
  { id: 'scryfallId', label: 'Scryfall ID', sort: 'scryfallId', defaultOn: false, hasData: true, width: 150, align: 'left', scope: 'printing' },
  { id: 'allocation', label: 'Allocation', sort: 'usedByCount', defaultOn: true, hasData: true, width: 92, align: 'left', scope: 'printing' },
  { id: 'rowOptions', label: 'Row options', sort: null, defaultOn: true, required: true, hasData: true, width: 40, align: 'right' },
]

export const COLUMNS_KEY = 'oracle:collection:columns'
export const ROLLUP_COLUMNS_KEY = 'oracle:collection:rollupColumns'
export const MOBILE_COLUMN_KEY = 'oracle:collection:mobileColumn'

export function columnById(id: string): ColumnDef | undefined {
  return COLUMNS.find((c) => c.id === id)
}

/** The columns that exist in a mode: Roll up drops the single-printing ones and adds Owned, Proxy, Allocated and Short. */
export function columnsFor(rollup: boolean): readonly ColumnDef[] {
  return COLUMNS.filter((c) => !c.scope || c.scope === (rollup ? 'rollup' : 'printing'))
}

export function defaultColumnIds(rollup = false): ColumnId[] {
  return columnsFor(rollup).filter((c) => c.defaultOn || c.required).map((c) => c.id)
}

/** The remembered choice → the columns to show, in the standard order. Anything unknown or missing falls back to the default; required columns are always in. */
export function parseColumnIds(raw: string | null, rollup = false): ColumnId[] {
  if (!raw) return defaultColumnIds(rollup)
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return defaultColumnIds(rollup)
    const wanted = new Set(parsed.filter((x): x is string => typeof x === 'string'))
    return columnsFor(rollup).filter((c) => c.required || wanted.has(c.id)).map((c) => c.id)
  } catch {
    return defaultColumnIds(rollup)
  }
}

/** Roll up remembers its own column choice, separate from the per-printing list. */
export function readColumnIds(rollup = false): ColumnId[] {
  try {
    return parseColumnIds(localStorage.getItem(rollup ? ROLLUP_COLUMNS_KEY : COLUMNS_KEY), rollup)
  } catch {
    return defaultColumnIds(rollup)
  }
}

export function saveColumnIds(ids: readonly ColumnId[], rollup = false): void {
  try {
    localStorage.setItem(rollup ? ROLLUP_COLUMNS_KEY : COLUMNS_KEY, JSON.stringify(ids))
  } catch {
    // storage unavailable — the choice just lasts until the page is left
  }
}

/** The one extra column phones show next to Qty and Name (a visible, sortable one; Price by default). */
export function resolveMobileColumn(raw: string | null, visible: readonly ColumnId[], rollup = false): ColumnId {
  const candidates: ColumnId[] = visible.filter((id) => id !== 'quantity' && id !== 'name' && id !== 'rowOptions')
  if (raw && candidates.includes(raw as ColumnId)) return raw as ColumnId
  const preferred: ColumnId = rollup ? 'short' : 'price'
  if (candidates.includes(preferred)) return preferred
  if (candidates.includes('price')) return 'price'
  return candidates[0] ?? 'price'
}

/** What the list shows in a column for one row; null = nothing to show (renders a dash). */
export function cellText(id: ColumnId, row: PrintingRowResponse): string | null {
  switch (id) {
    case 'finish': {
      const f = row.finish ?? (row.isFoil ? 'foil' : 'nonfoil')
      return f === 'foil' ? 'Foil' : f === 'etched' ? 'Etched' : 'Normal'
    }
    case 'edition': return row.setName || null
    case 'editionCode': return row.setCode ? row.setCode.toUpperCase() : null
    case 'editionDate': return shortDate(row.editionDate)
    case 'collectorNumber': return row.collectorNumber || null
    case 'language': return row.language ? row.language.toUpperCase() : null
    case 'condition': return row.condition || null
    case 'price': return row.price === null ? null : formatPrice(row.price)
    case 'priceEur': return row.priceEur == null ? null : `€${row.priceEur.toFixed(2)}`
    case 'purchasePrice': return row.purchasePrice == null ? null : formatPrice(row.purchasePrice)
    case 'dateAdded': return shortDate(row.addedAt)
    case 'castingCost': return row.manaCost || null
    case 'manaValue': return row.manaValue == null ? null : String(row.manaValue)
    case 'types': {
      if (!row.typeLine) return null
      const types = frontFace(parseTypeLine(row.typeLine)).cardTypes
      return types.length > 0 ? types.join(' ') : null
    }
    case 'power': return row.power || null
    case 'toughness': return row.toughness || null
    case 'scryfallId': return row.scryfallPrintingId || null
    case 'allocation':
      return row.usedByCount === 0 ? 'Not in a deck' : `In ${row.usedByCount} deck${row.usedByCount === 1 ? '' : 's'}`
    case 'owned': return String(row.originalQty)
    case 'proxy': return String(row.proxyQty)
    case 'allocated': return String(row.usedByCount)
    case 'short': return String(row.shortfall ?? 0)
    default: return null // labels, artist, date updated, loyalty: no data yet
  }
}

/** "Jul 15, 2024" */
export function shortDate(iso: string | null | undefined): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (isNaN(date.getTime())) return null
  return `${date.toLocaleString('en-US', { month: 'short' })} ${date.getDate()}, ${date.getFullYear()}`
}
