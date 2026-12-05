/**
 * Collection Printing View — Pure utility functions
 *
 * Formatters, grouping logic, and helpers for the flat printing-level
 * collection view. All functions are pure (no side effects, no DB, no React).
 */

import { frontFace, parseTypeLine } from '@/lib/type-line'

/* ─── Types ─────────────────────────────────────────────────────────── */

export interface DeckReference {
  deckId: number
  deckName: string
  /** Allocation role: 'original' = real card in this deck, 'proxy' = printed proxy, 'unmet' = no copy available */
  role: 'original' | 'proxy' | 'unmet'
}

export interface PrintingRowResponse {
  id: number
  cardName: string
  scryfallPrintingId: string
  setCode: string
  setName: string
  isFoil: boolean
  quantity: number
  colorIdentity: string[]
  usedByCount: number
  usedByDecks: DeckReference[]
  price: number | null
  /** Whether this row represents proxy copies (not real Magic cards) */
  isProxy: boolean
  /** Number of owned original copies (across all printings of this card) */
  originalQty: number
  /** Number of printed proxy copies (across all printings of this card) */
  proxyQty: number
  /** Total supply = originalQty + proxyQty */
  totalSupply: number
  /** Number of active decks demanding this card */
  activeDemand: number
  /** Allocation state: 'clean' | 'proxied' | 'overallocated' | 'unallocated' */
  allocationState: 'clean' | 'proxied' | 'overallocated' | 'unallocated'
  /** Mana cost string from Scryfall notation e.g. "{2}{W}{U}" */
  manaCost: string | null
  /** Rarity: common, uncommon, rare, mythic, special, bonus */
  rarity: string | null
  /** Collector number within the set (e.g. "260", "260a") */
  collectorNumber: string | null
  /** Type line e.g. "Creature — Human Wizard" */
  typeLine: string | null
  /** When this copy was added to the collection (ISO timestamp) */
  addedAt: string | null
  /**
   * Only on rolled-up rows (list view "Roll up" on): how many different printings were
   * combined into this row. On these rows `price` is the total value of every copy, not one copy's price.
   */
  printingCount?: number
  /** Ids of every physical copy combined into this row (Move, Pull, Lost act on these). */
  copyIds?: number[]
  /** Extra column data (first copy of the row; null/absent = not known). */
  finish?: 'nonfoil' | 'foil' | 'etched' | null
  editionDate?: string | null
  language?: string | null
  condition?: string | null
  purchasePrice?: number | null
  priceEur?: number | null
  manaValue?: number | null
  power?: string | null
  toughness?: string | null
  /** Rolled-up rows only: the card's identity across printings (for the details rail and popovers). */
  oracleId?: string | null
  /** Rolled-up rows only: copies wanted by active decks. Short = max(0, demand − real copies owned); proxies do not cover it. */
  demand?: number
  shortfall?: number
}

/** How many copies a card is short: wanted by active decks minus real (non-proxy) copies owned. Proxies count as short. */
export function shortfallOf(demand: number, ownedOriginals: number): number {
  return Math.max(0, demand - ownedOriginals)
}

/** Raw input type for the grouping function. */
export interface RawPhysicalCopy {
  id: number
  cardName: string
  scryfallPrintingId: string
  setCode: string
  setName: string
  isFoil: boolean
  quantity: number
  colorIdentity: string[]
  usedByCount: number
  usedByDecks: DeckReference[]
  price: number | null
  /** Whether this physical copy is a proxy */
  isProxy: boolean
  /** Mana cost from card_metadata */
  manaCost: string | null
  /** Rarity from scryfall_printings */
  rarity: string | null
  /** Collector number from scryfall_printings */
  collectorNumber: string | null
  /** Type line from scryfall_printings */
  typeLine: string | null
  /** When this copy was added (created_at from physical_copies) */
  addedAt: string | null
  finish?: 'nonfoil' | 'foil' | 'etched' | null
  editionDate?: string | null
  language?: string | null
  condition?: string | null
  purchasePrice?: number | null
  priceEur?: number | null
  manaValue?: number | null
  power?: string | null
  toughness?: string | null
}

/** The extra column data a copy carries into its row. */
function extrasOf(c: RawPhysicalCopy) {
  return {
    finish: c.finish ?? null,
    editionDate: c.editionDate ?? null,
    language: c.language ?? null,
    condition: c.condition ?? null,
    purchasePrice: c.purchasePrice ?? null,
    priceEur: c.priceEur ?? null,
    manaValue: c.manaValue ?? null,
    power: c.power ?? null,
    toughness: c.toughness ?? null,
  }
}

/* ─── Price Formatting ──────────────────────────────────────────────── */

/**
 * Formats a price as USD with two decimal places and comma thousands separator.
 * Returns "—" (em dash) for null values.
 */
export function formatPrice(price: number | null): string {
  if (price === null) return '—'
  return price.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

/* ─── Name Truncation ───────────────────────────────────────────────── */

/**
 * Truncates a card name to maxLength characters followed by "…" if it exceeds
 * the limit. Returns the original string unchanged if within the limit.
 */
export function truncateName(name: string, maxLength: number = 40): string {
  if (name.length <= maxLength) return name
  return name.slice(0, maxLength) + '…'
}

/* ─── Overallocation Detection ──────────────────────────────────────── */


/* ─── Tooltip Content ───────────────────────────────────────────────── */


/* ─── Row Grouping ──────────────────────────────────────────────────── */

/**
 * Groups an array of RawPhysicalCopy by the unique combination of
 * (cardName, scryfallPrintingId, isFoil, isProxy). For each group, produces one
 * PrintingRowResponse with quantity = sum of all matching quantities.
 * Other fields come from the first entry in the group.
 *
 * Note: allocation-level fields (originalQty, proxyQty, totalSupply, activeDemand, allocationState)
 * are set to defaults here and must be populated by the caller after grouping,
 * since they require card-level aggregation across all printings.
 */
export function groupPhysicalCopiesToPrintingRows(
  copies: RawPhysicalCopy[]
): PrintingRowResponse[] {
  const groupMap = new Map<string, PrintingRowResponse>()

  for (const copy of copies) {
    const key = `${copy.cardName}||${copy.scryfallPrintingId}||${copy.isFoil}||${copy.isProxy}`

    const existing = groupMap.get(key)
    if (existing) {
      existing.quantity += copy.quantity
      existing.copyIds?.push(copy.id)
      // Keep the earliest addedAt timestamp for grouped rows
      if (copy.addedAt && (!existing.addedAt || copy.addedAt < existing.addedAt)) {
        existing.addedAt = copy.addedAt
      }
    } else {
      groupMap.set(key, {
        id: copy.id,
        cardName: copy.cardName,
        scryfallPrintingId: copy.scryfallPrintingId,
        setCode: copy.setCode,
        setName: copy.setName,
        isFoil: copy.isFoil,
        quantity: copy.quantity,
        colorIdentity: copy.colorIdentity,
        usedByCount: copy.usedByCount,
        usedByDecks: copy.usedByDecks,
        price: copy.price,
        isProxy: copy.isProxy,
        manaCost: copy.manaCost,
        rarity: copy.rarity,
        collectorNumber: copy.collectorNumber,
        typeLine: copy.typeLine,
        addedAt: copy.addedAt,
        ...extrasOf(copy),
        // Allocation-level fields — populated by caller after grouping
        originalQty: 0,
        proxyQty: 0,
        totalSupply: 0,
        activeDemand: 0,
        allocationState: 'unallocated',
        copyIds: [copy.id],
      })
    }
  }

  return Array.from(groupMap.values())
}

/* ─── Paging by row ─────────────────────────────────────────────────── */

export interface CopyGroup<T> {
  key: string
  copies: T[]
}

/**
 * Groups copies into rows (by `keyOf`), orders the rows with `compare`, and returns the copies of one page of
 * ROWS, kept together and in row order. A row is never split across pages and totalCount counts rows.
 * Copies inside a row keep their input order.
 */
export function pageCopiesByRow<T>(
  copies: T[],
  keyOf: (copy: T) => string,
  compare: (a: CopyGroup<T>, b: CopyGroup<T>) => number,
  offset: number,
  pageSize: number
): { copies: T[]; totalCount: number } {
  const groups = new Map<string, CopyGroup<T>>()
  for (const copy of copies) {
    const key = keyOf(copy)
    const group = groups.get(key)
    if (group) group.copies.push(copy)
    else groups.set(key, { key, copies: [copy] })
  }
  const sorted = Array.from(groups.values()).sort(compare)
  return {
    copies: sorted.slice(offset, offset + pageSize).flatMap((g) => g.copies),
    totalCount: sorted.length,
  }
}

/* ─── Card Rollup ───────────────────────────────────────────────────── */

/**
 * Rolls copies up to one row per card identity (the key from `keyOf`, normally the oracle_id),
 * ignoring printing, finish and proxy status. Row order follows the first copy of each card.
 *
 * - quantity, usedByCount: summed; usedByDecks: merged, one entry per deck
 * - price: total value of all priced copies (null when none is priced)
 * - set/rarity/collector number: kept only when every copy is the same printing
 * - preview printing: the first original (non-proxy) copy's printing
 * - isProxy: true only when every copy is a proxy; originalQty/proxyQty split the quantity
 * - addedAt: the earliest copy
 */
export function rollUpPrintingRows<T extends RawPhysicalCopy>(
  copies: T[],
  keyOf: (copy: T) => string
): Array<{ key: string; row: PrintingRowResponse }> {
  const groups = new Map<string, T[]>()
  for (const copy of copies) {
    const key = keyOf(copy)
    const list = groups.get(key)
    if (list) list.push(copy)
    else groups.set(key, [copy])
  }

  return Array.from(groups, ([key, group]) => {
    const first = group[0]
    const representative = group.find((c) => !c.isProxy) ?? first
    const printings = new Set(group.map((c) => c.scryfallPrintingId))
    const samePrinting = printings.size === 1

    let quantity = 0
    let proxyQty = 0
    let usedByCount = 0
    let price: number | null = null
    let addedAt: string | null = null
    let purchasePrice: number | null = null
    let priceEur: number | null = null
    const decks = new Map<number, DeckReference>()
    for (const c of group) {
      quantity += c.quantity
      if (c.isProxy) proxyQty += c.quantity
      usedByCount += c.usedByCount
      if (c.price !== null) price = (price ?? 0) + c.price * c.quantity
      if (c.addedAt && (!addedAt || c.addedAt < addedAt)) addedAt = c.addedAt
      if (c.purchasePrice != null) purchasePrice = (purchasePrice ?? 0) + c.purchasePrice
      if (c.priceEur != null) priceEur = (priceEur ?? 0) + c.priceEur * c.quantity
      for (const d of c.usedByDecks) if (!decks.has(d.deckId)) decks.set(d.deckId, d)
    }
    const originalQty = quantity - proxyQty
    const same = <V,>(get: (c: T) => V | null | undefined): V | null => {
      const first = get(group[0]) ?? null
      return group.every((c) => (get(c) ?? null) === first) ? first : null
    }

    const row: PrintingRowResponse = {
      id: first.id,
      cardName: first.cardName,
      scryfallPrintingId: representative.scryfallPrintingId,
      setCode: samePrinting ? representative.setCode : '',
      setName: samePrinting ? representative.setName : `${printings.size} printings`,
      isFoil: group.every((c) => c.isFoil),
      quantity,
      colorIdentity: representative.colorIdentity,
      usedByCount,
      usedByDecks: Array.from(decks.values()),
      price: price === null ? null : Math.round(price * 100) / 100,
      isProxy: proxyQty === quantity,
      originalQty,
      proxyQty,
      totalSupply: quantity,
      activeDemand: usedByCount,
      allocationState: computeAllocationState(originalQty, proxyQty, usedByCount),
      manaCost: representative.manaCost,
      rarity: samePrinting ? representative.rarity : null,
      collectorNumber: samePrinting ? representative.collectorNumber : null,
      typeLine: representative.typeLine,
      addedAt,
      printingCount: printings.size,
      copyIds: group.map((c) => c.id),
      finish: same((c) => c.finish),
      editionDate: samePrinting ? representative.editionDate ?? null : null,
      language: same((c) => c.language),
      condition: same((c) => c.condition),
      purchasePrice: purchasePrice === null ? null : Math.round(purchasePrice * 100) / 100,
      priceEur: priceEur === null ? null : Math.round(priceEur * 100) / 100,
      manaValue: representative.manaValue ?? null,
      power: representative.power ?? null,
      toughness: representative.toughness ?? null,
    }
    return { key, row }
  })
}

const RARITY_RANK: Record<string, number> = { mythic: 4, rare: 3, uncommon: 2, common: 1 }

/**
 * Sorts list rows in place for the list view's sort fields. Ties (and unknown fields) fall back to card name;
 * rows without a price always go last.
 */
/** What a sort needs from a row or a copy (both are adapted to this). Missing values sort last. */
export interface SortInputs {
  setName: string
  setCode: string
  finish: string | null
  editionDate: string | null
  collectorNumber: string | null
  language: string | null
  condition: string | null
  priceEur: number | null
  purchasePrice: number | null
  addedAt: string | null
  manaCost: string | null
  manaValue: number | null
  typeLine: string | null
  power: string | null
  toughness: string | null
  scryfallId: string | null
}

const numeric = (v: string | null | undefined): number | null => {
  if (v == null) return null
  const n = parseFloat(v)
  return Number.isNaN(n) ? null : n
}

/** Sort keys that compare a plain value (number or text); null = no data, always last. */
export function plainSortValue(sort: string, x: SortInputs): number | string | null {
  switch (sort) {
    case 'finish': return x.finish
    case 'editionCode': return x.setCode ? x.setCode.toLowerCase() : null
    case 'editionDate': return x.editionDate
    case 'collectorNumber': {
      // 7 before 10, 260 before 260a
      const m = /^(\d+)(.*)$/.exec(x.collectorNumber ?? '')
      return m ? Number(m[1]) + (m[2] ? 0.5 : 0) : x.collectorNumber
    }
    case 'language': return x.language
    case 'condition': return x.condition
    case 'priceEur': return x.priceEur
    case 'purchasePrice': return x.purchasePrice
    case 'dateAdded': return x.addedAt
    case 'castingCost': return x.manaCost
    case 'manaValue': return x.manaValue
    case 'types': {
      const types = x.typeLine ? frontFace(parseTypeLine(x.typeLine)).cardTypes.join(' ') : ''
      return types || null
    }
    case 'power': return numeric(x.power)
    case 'toughness': return numeric(x.toughness)
    case 'scryfallId': return x.scryfallId
    default: return null
  }
}

/** Compares two plain sort values; null (no data) is always last, whichever way the sort runs. Returns null when not decided. */
export function comparePlain(a: number | string | null, b: number | string | null, dir: 1 | -1): number | null {
  if (a === null || b === null) return a === b ? null : a === null ? 1 : -1
  const diff = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b))
  return diff === 0 ? null : dir * diff
}

export const PLAIN_SORT_KEYS: readonly string[] = [
  'finish', 'editionCode', 'editionDate', 'collectorNumber', 'language', 'condition', 'priceEur',
  'purchasePrice', 'dateAdded', 'castingCost', 'manaValue', 'types', 'power', 'toughness', 'scryfallId',
]

function rowInputs(r: PrintingRowResponse): SortInputs {
  return {
    setName: r.setName, setCode: r.setCode, finish: r.finish ?? (r.isFoil ? 'foil' : 'nonfoil'),
    editionDate: r.editionDate ?? null, collectorNumber: r.collectorNumber, language: r.language ?? null,
    condition: r.condition ?? null, priceEur: r.priceEur ?? null, purchasePrice: r.purchasePrice ?? null,
    addedAt: r.addedAt, manaCost: r.manaCost, manaValue: r.manaValue ?? null, typeLine: r.typeLine,
    power: r.power ?? null, toughness: r.toughness ?? null, scryfallId: r.scryfallPrintingId || null,
  }
}

/**
 * Sorts list rows in place for the list view's sort fields. Ties (and unknown fields) fall back to card name;
 * rows without a value for the sorted column always go last.
 */
export function sortPrintingRows(
  rows: PrintingRowResponse[],
  sort: string,
  sortDir: 'asc' | 'desc'
): PrintingRowResponse[] {
  const dir = sortDir === 'asc' ? 1 : -1
  const byName = (a: PrintingRowResponse, b: PrintingRowResponse) =>
    a.cardName.toLowerCase().localeCompare(b.cardName.toLowerCase())
  const plain = PLAIN_SORT_KEYS.includes(sort)
  return rows.sort((a, b) => {
    let diff = 0
    if (plain) {
      const d = comparePlain(plainSortValue(sort, rowInputs(a)), plainSortValue(sort, rowInputs(b)), dir)
      if (d !== null) return d
    }
    switch (sort) {
      case 'quantity':
        diff = a.quantity - b.quantity
        break
      case 'usedByCount':
      case 'allocatedCount':
        diff = a.usedByCount - b.usedByCount
        break
      case 'ownedCount':
        diff = a.originalQty - b.originalQty
        break
      case 'proxyCount':
        diff = a.proxyQty - b.proxyQty
        break
      case 'shortfall':
        diff = (a.shortfall ?? 0) - (b.shortfall ?? 0)
        break
      case 'setCode':
        diff = a.setName.toLowerCase().localeCompare(b.setName.toLowerCase())
        break
      case 'rarity':
        diff = (RARITY_RANK[a.rarity?.toLowerCase() ?? ''] ?? 0) - (RARITY_RANK[b.rarity?.toLowerCase() ?? ''] ?? 0)
        break
      case 'price':
        if (a.price === null || b.price === null) {
          if (a.price !== b.price) return a.price === null ? 1 : -1
        } else {
          diff = a.price - b.price
        }
        break
    }
    return diff !== 0 ? dir * diff : dir * byName(a, b)
  })
}

/**
 * Computes the allocation state for a card based on its supply and demand.
 * - 'clean': demand ≤ originals (all covered by real cards)
 * - 'proxied': demand > originals but ≤ totalSupply (proxies cover the gap)
 * - 'overallocated': demand > totalSupply (need to buy or print more)
 * - 'unallocated': demand = 0 (not in any active deck)
 */
export function computeAllocationState(
  originalQty: number,
  proxyQty: number,
  activeDemand: number
): 'clean' | 'proxied' | 'overallocated' | 'unallocated' {
  if (activeDemand === 0) return 'unallocated'
  const totalSupply = originalQty + proxyQty
  if (activeDemand <= originalQty) return 'clean'
  if (activeDemand <= totalSupply) return 'proxied'
  return 'overallocated'
}

/* ─── Price Lookup ──────────────────────────────────────────────────── */

