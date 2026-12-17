import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mockRpc = vi.fn()
const mockFrom = vi.fn()

vi.mock('@/lib/supabase', () => ({
  createAdminClient: () => ({ rpc: mockRpc, from: mockFrom }),
}))

let mockAuthResult: unknown = { id: 'user-1' }
vi.mock('@/lib/auth', () => ({
  requireAuth: () => Promise.resolve(mockAuthResult),
}))

import { POST } from './route'

const PRINTING = '11111111-1111-1111-1111-111111111111'

function makeRequest(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/allocation/add-new-copy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

describe('POST /api/allocation/add-new-copy', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAuthResult = { id: 'user-1' }
    mockRpc.mockResolvedValue({ data: { success: true, copy_id: 88, deck_card_id: 10 }, error: null })
  })

  it('returns 401 when unauthenticated and does nothing', async () => {
    mockAuthResult = Response.json({ error: 'Unauthorized' }, { status: 401 })
    const res = await POST(makeRequest({ deckCardsId: 10, printingId: PRINTING, finish: 'foil' }))
    expect(res.status).toBe(401)
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it('creates and sleeves in one atomic call with the chosen printing and finish', async () => {
    const res = await POST(makeRequest({ deckCardsId: 10, printingId: PRINTING, finish: 'foil' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true, copyId: 88 })
    expect(mockRpc).toHaveBeenCalledTimes(1)
    expect(mockRpc).toHaveBeenCalledWith('add_new_copy_to_slot', {
      p_user_id: 'user-1',
      p_target_deck_card_id: 10,
      p_printing_id: PRINTING,
      p_finish: 'foil',
      p_source: 'manual',
    })
    // Never looks at (or reuses) copies the user already owns.
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it('uses the signed-in user, never one supplied by the client', async () => {
    await POST(makeRequest({ deckCardsId: 10, printingId: PRINTING, finish: 'nonfoil', userId: 'someone-else' }))
    expect(mockRpc.mock.calls[0][1].p_user_id).toBe('user-1')
  })

  it.each([
    [{ printingId: PRINTING, finish: 'foil' }],
    [{ deckCardsId: 10, finish: 'foil' }],
    [{ deckCardsId: 10, printingId: PRINTING }],
    [{ deckCardsId: 10, printingId: PRINTING, finish: 'glossy' }],
    [{ deckCardsId: '10', printingId: PRINTING, finish: 'foil' }],
  ])('rejects invalid input %j without calling the database', async (body) => {
    const res = await POST(makeRequest(body))
    expect(res.status).toBe(400)
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it('returns 400 for malformed JSON', async () => {
    const res = await POST(makeRequest('{nope'))
    expect(res.status).toBe(400)
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it.each([
    ['target_not_found', 404],
    ['target_filled', 409],
    ['generic_slot', 409],
    ['card_mismatch', 409],
    ['card_printing_not_found', 404],
  ])('maps %s to %i and reports no success', async (code, status) => {
    mockRpc.mockResolvedValue({ data: null, error: { message: code } })
    const res = await POST(makeRequest({ deckCardsId: 10, printingId: PRINTING, finish: 'nonfoil' }))
    expect(res.status).toBe(status)
    expect((await res.json()).success).toBeUndefined()
    // One call only: no separate create-then-sleeve steps that could half-succeed.
    expect(mockRpc).toHaveBeenCalledTimes(1)
  })

  it('fails with 500 on an unexpected database error, with no compensating calls', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    const res = await POST(makeRequest({ deckCardsId: 10, printingId: PRINTING, finish: 'nonfoil' }))
    expect(res.status).toBe(500)
    expect(mockRpc).toHaveBeenCalledTimes(1)
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it('fails with 500 when the database returns a malformed success', async () => {
    mockRpc.mockResolvedValue({ data: { success: true }, error: null })
    const res = await POST(makeRequest({ deckCardsId: 10, printingId: PRINTING, finish: 'nonfoil' }))
    expect(res.status).toBe(500)
  })
})
