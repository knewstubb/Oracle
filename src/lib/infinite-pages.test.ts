import { describe, expect, it } from 'vitest'
import { mergePages } from './infinite-pages'

describe('mergePages', () => {
  it('joins batches in order and drops rows already loaded (a batch that shifted after an edit)', () => {
    const merged = mergePages<{ id: number }, { rows: { id: number }[]; totalCount: number; page: number }>(
      [
        { rows: [{ id: 1 }, { id: 2 }], totalCount: 4, page: 1 },
        { rows: [{ id: 2 }, { id: 3 }], totalCount: 4, page: 2 },
      ],
      (r) => String(r.id),
    )
    expect(merged.rows.map((r) => r.id)).toEqual([1, 2, 3])
    expect(merged.totalCount).toBe(4)
  })
})
