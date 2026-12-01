import { describe, it, expect, vi } from 'vitest'
import { wishlistAdd, wishlistRemove } from '../tools/wishlist-tools'
import type { EditContext } from '../user-client'

const ctxWith = (gateway: Record<string, unknown>) =>
  ({ userId: 'u1', connectionId: 'c1', gateway: { resolveCard: async (n: string) => ({ card: { oracleId: 'o-' + n, scryfallId: 's', name: n, setCode: 'x' } }), ...gateway } }) as unknown as EditContext

describe('wishlist tools', () => {
  it('adds with printing and finish left open', async () => {
    const wishlistAdd_ = vi.fn(async () => ({ ok: true, data: { success: true, count: 1, results: [{ id: 1, oracle_id: 'o-Sol Ring', card_name: 'Sol Ring', outcome: 'added' }] } }))
    const out = await wishlistAdd(ctxWith({ wishlistAdd: wishlistAdd_ }), { cards: [{ name: 'Sol Ring', deck_id: 4 }] })
    expect(out.ok).toBe(true)
    const items = (wishlistAdd_.mock.calls[0] as unknown as [{ items: Record<string, unknown>[] }])[0].items
    expect(items[0]).toMatchObject({ oracle_id: 'o-Sol Ring', quantity: 1, deck_id: 4 })
    expect(items[0]).not.toHaveProperty('finish')
    expect(items[0]).not.toHaveProperty('printing_id')
  })
  it('reports entries Claude may not remove', async () => {
    const out = await wishlistRemove(ctxWith({ wishlistRemove: async () => ({ ok: true, data: { success: true, count: 1, removed_ids: [1], not_removed_ids: [2] } }) }), { ids: [1, 2] })
    expect(out).toMatchObject({ ok: true, removed_ids: [1], not_removed_ids: [2] })
    expect(JSON.stringify(out)).toMatch(/only remove entries Claude added/)
  })
  it('maps a refusal to a plain message', async () => {
    const out = await wishlistAdd(ctxWith({ wishlistAdd: async () => ({ ok: false, code: 'wishlist_full', detail: {} }) }), { cards: [{ name: 'X' }] })
    expect(out).toMatchObject({ ok: false, error: { code: 'wishlist_full' } })
  })
})
