import { describe, expect, it } from 'vitest'
import { mapInChunks, readAllRanges } from './batched-reads'

const table = (n: number) => Array.from({ length: n }, (_, i) => i)

describe('readAllRanges', () => {
  it('reads every row in order, with the batches after the first running side by side', async () => {
    const rows = table(4417)
    let running = 0
    let most = 0
    const got = await readAllRanges<number>(async (from, to, withCount) => {
      running++
      most = Math.max(most, running)
      await new Promise((r) => setTimeout(r, 5))
      running--
      return { data: rows.slice(from, to + 1), error: null, count: withCount ? rows.length : null }
    })
    expect(got).toEqual(rows)
    expect(most).toBeGreaterThan(1)
  })

  it('keeps reading when rows were added after the count', async () => {
    const rows = table(2500)
    const got = await readAllRanges<number>(async (from, to) => ({ data: rows.slice(from, to + 1), error: null, count: 1500 }))
    expect(got).toEqual(rows)
  })

  it('fails when any batch fails', async () => {
    await expect(
      readAllRanges<number>(async (from) => ({ data: from === 0 ? table(1000) : null, error: from === 0 ? null : new Error('boom'), count: 3000 }))
    ).rejects.toThrow('boom')
  })
})

describe('mapInChunks', () => {
  it('keeps the order of the items whichever chunk finishes first', async () => {
    const got = await mapInChunks(table(10), 3, async (chunk) => {
      await new Promise((r) => setTimeout(r, 10 - chunk[0]))
      return chunk.map((n) => n * 2)
    })
    expect(got).toEqual(table(10).map((n) => n * 2))
  })
})
