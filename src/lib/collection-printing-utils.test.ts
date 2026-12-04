import { describe, it, expect } from 'vitest'
import { groupPhysicalCopiesToPrintingRows, pageCopiesByRow, rollUpPrintingRows, sortPrintingRows, type RawPhysicalCopy } from './collection-printing-utils'

type Copy = RawPhysicalCopy & { oracleId: string }

function copy(overrides: Partial<Copy> & { id: number }): Copy {
  return {
    cardName: 'Sol Ring',
    oracleId: 'sol',
    scryfallPrintingId: 'p-cmm',
    setCode: 'cmm',
    setName: 'Commander Masters',
    isFoil: false,
    quantity: 1,
    colorIdentity: [],
    usedByCount: 0,
    usedByDecks: [],
    price: 1,
    isProxy: false,
    manaCost: '{1}',
    rarity: 'uncommon',
    collectorNumber: '1',
    typeLine: 'Artifact',
    addedAt: '2026-05-01T00:00:00Z',
    ...overrides,
  }
}

const byOracle = (c: Copy) => c.oracleId

describe('rollUpPrintingRows', () => {
  it('combines every printing, finish and proxy of a card into one row', () => {
    const korvold = { deckId: 1, deckName: 'Korvold', role: 'original' as const }
    const prosper = { deckId: 2, deckName: 'Prosper', role: 'original' as const }
    const result = rollUpPrintingRows(
      [
        copy({ id: 1, usedByCount: 1, usedByDecks: [korvold], price: 1.5, addedAt: '2026-03-01T00:00:00Z' }),
        copy({ id: 2, scryfallPrintingId: 'p-c21', setCode: 'c21', setName: 'Commander 2021', isFoil: true, price: 4, usedByCount: 1, usedByDecks: [prosper] }),
        copy({ id: 3, scryfallPrintingId: 'p-c21', setCode: 'c21', setName: 'Commander 2021', isProxy: true, price: null, usedByCount: 1, usedByDecks: [korvold] }),
        copy({ id: 4, cardName: 'Arcane Signet', oracleId: 'signet', price: 0.5 }),
      ],
      byOracle
    )

    expect(result.map((r) => r.key)).toEqual(['sol', 'signet'])
    const sol = result[0].row
    expect(sol).toMatchObject({
      id: 1,
      quantity: 3,
      originalQty: 2,
      proxyQty: 1,
      isProxy: false,
      isFoil: false,
      printingCount: 2,
      setName: '2 printings',
      setCode: '',
      rarity: null,
      collectorNumber: null,
      scryfallPrintingId: 'p-cmm',
      price: 5.5,
      usedByCount: 3,
      activeDemand: 3,
      allocationState: 'proxied',
      addedAt: '2026-03-01T00:00:00Z',
    })
    expect(sol.usedByDecks.map((d) => d.deckName)).toEqual(['Korvold', 'Prosper'])
  })

  it('keeps set details when all copies are the same printing, and price is the total', () => {
    const [{ row }] = rollUpPrintingRows([copy({ id: 1, price: 2 }), copy({ id: 2, price: 2 })], byOracle)
    expect(row).toMatchObject({ quantity: 2, setCode: 'cmm', setName: 'Commander Masters', collectorNumber: '1', price: 4, printingCount: 1 })
  })

  it('marks a card that is only proxies as a proxy row and shows its art from the first copy', () => {
    const [{ row }] = rollUpPrintingRows(
      [copy({ id: 1, isProxy: true, price: null }), copy({ id: 2, isProxy: true, price: null, scryfallPrintingId: 'p-x' })],
      byOracle
    )
    expect(row).toMatchObject({ isProxy: true, proxyQty: 2, originalQty: 0, price: null, scryfallPrintingId: 'p-cmm' })
  })
})

describe('sortPrintingRows', () => {
  const rows = () =>
    rollUpPrintingRows(
      [
        copy({ id: 1, cardName: 'Sol Ring', oracleId: 'a', price: 1 }),
        copy({ id: 2, cardName: 'Sol Ring', oracleId: 'a', price: 1 }),
        copy({ id: 3, cardName: 'Arcane Signet', oracleId: 'b', price: null }),
        copy({ id: 4, cardName: 'Command Tower', oracleId: 'c', price: 0.3 }),
      ],
      byOracle
    ).map((r) => r.row)

  it('sorts by combined quantity, then name', () => {
    expect(sortPrintingRows(rows(), 'quantity', 'desc').map((r) => r.cardName)).toEqual(['Sol Ring', 'Command Tower', 'Arcane Signet'])
  })

  it('sorts by total value with unpriced cards last in both directions', () => {
    expect(sortPrintingRows(rows(), 'price', 'asc').map((r) => r.cardName)).toEqual(['Command Tower', 'Sol Ring', 'Arcane Signet'])
    expect(sortPrintingRows(rows(), 'price', 'desc').map((r) => r.cardName)).toEqual(['Sol Ring', 'Command Tower', 'Arcane Signet'])
  })

  it('sorts by name', () => {
    expect(sortPrintingRows(rows(), 'cardName', 'asc').map((r) => r.cardName)).toEqual(['Arcane Signet', 'Command Tower', 'Sol Ring'])
  })
})

describe('pageCopiesByRow', () => {
  type C = { id: number; printing: string }
  // 9 printings owning 100 copies in total, plus 91 single-copy printings
  const copies: C[] = []
  const owned = [17, 15, 13, 11, 10, 9, 9, 9, 7]
  let id = 1
  owned.forEach((n, i) => { for (let k = 0; k < n; k++) copies.push({ id: id++, printing: `big${i}` }) })
  for (let i = 0; i < 91; i++) copies.push({ id: id++, printing: `single${i}` })
  const keyOf = (c: C) => c.printing
  const qtyDesc = (a: { copies: C[]; key: string }, b: { copies: C[]; key: string }) =>
    b.copies.length - a.copies.length || a.key.localeCompare(b.key)

  it('pages by rows, so 100 copies collapsing to 9 rows do not truncate the page', () => {
    const page = pageCopiesByRow(copies, keyOf, qtyDesc, 0, 100)
    expect(page.totalCount).toBe(100)
    expect(new Set(page.copies.map(keyOf)).size).toBe(100)
    expect(page.copies).toHaveLength(copies.length)
  })

  it('never splits a printing across pages and counts rows', () => {
    const p1 = pageCopiesByRow(copies, keyOf, qtyDesc, 0, 5)
    const p2 = pageCopiesByRow(copies, keyOf, qtyDesc, 5, 5)
    expect(p1.totalCount).toBe(100)
    expect(p1.copies).toHaveLength(17 + 15 + 13 + 11 + 10)
    const keys1 = new Set(p1.copies.map(keyOf))
    expect(p2.copies.every((c) => !keys1.has(c.printing))).toBe(true)
  })
})

describe('copy ids on rows', () => {
  it('lists every physical copy a printing row or rolled-up row combines, so binder actions can act on them', () => {
    const copies = [copy({ id: 7 }), copy({ id: 9 }), copy({ id: 11, isFoil: true })]
    expect(groupPhysicalCopiesToPrintingRows(copies).map((r) => r.copyIds)).toEqual([[7, 9], [11]])
    expect(rollUpPrintingRows(copies, byOracle)[0].row.copyIds).toEqual([7, 9, 11])
  })
})
