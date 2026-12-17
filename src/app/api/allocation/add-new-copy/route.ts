/**
 * POST /api/allocation/add-new-copy
 *
 * "Add new copy & sleeve": atomically adds exactly one new original (non-proxy)
 * copy of the chosen printing + finish to the user's collection and sleeves it
 * into the given empty deck slot. Works even when the user already owns copies
 * of the card; those copies are never read, moved or changed. Either both
 * happen or neither does (add_new_copy_to_slot is one transaction).
 *
 * Body: { deckCardsId: number, printingId: string, finish: 'nonfoil' | 'foil' | 'etched' }
 * Returns: { success: true, copyId: number }
 */
import { NextRequest } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase'
import { assertAtomicRpcId, assertAtomicRpcSuccess } from '@/lib/atomic-rpc'

const FINISHES = ['nonfoil', 'foil', 'etched'] as const

export async function POST(request: NextRequest) {
  const authResult = await requireAuth()
  if (authResult instanceof Response) return authResult

  let body: { deckCardsId?: unknown; printingId?: unknown; finish?: unknown }
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Invalid request body' }, { status: 400 })
  }

  const { deckCardsId, printingId, finish } = body
  if (typeof deckCardsId !== 'number' || !Number.isInteger(deckCardsId) || deckCardsId <= 0) {
    return Response.json({ error: 'deckCardsId is required' }, { status: 400 })
  }
  if (typeof printingId !== 'string' || !printingId.trim()) {
    return Response.json({ error: 'printingId is required' }, { status: 400 })
  }
  if (typeof finish !== 'string' || !(FINISHES as readonly string[]).includes(finish)) {
    return Response.json(
      { error: `finish must be one of: ${FINISHES.join(', ')}` },
      { status: 400 }
    )
  }

  const supabase = createAdminClient()
  try {
    // add_new_copy_to_slot is not in the generated database types until its migration is applied.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error: rpcErr } = await (supabase as any).rpc('add_new_copy_to_slot', {
      p_user_id: authResult.id,
      p_target_deck_card_id: deckCardsId,
      p_printing_id: printingId.trim(),
      p_finish: finish,
      p_source: 'manual',
    })

    if (rpcErr) {
      const msg: string = rpcErr.message ?? ''
      if (msg.includes('target_not_found')) {
        return Response.json({ error: 'Deck card slot not found' }, { status: 404 })
      }
      if (msg.includes('target_filled')) {
        return Response.json(
          { error: 'Slot is already sleeved — nothing was added', stale: true },
          { status: 409 }
        )
      }
      if (msg.includes('generic_slot')) {
        return Response.json({ error: 'Generic basic lands cannot take a new copy' }, { status: 409 })
      }
      if (msg.includes('card_mismatch')) {
        return Response.json({ error: 'That printing is a different card' }, { status: 409 })
      }
      if (msg.includes('card_printing_not_found') || msg.includes('invalid_printing')) {
        return Response.json({ error: 'Printing not found' }, { status: 404 })
      }
      if (msg.includes('invalid_finish')) {
        return Response.json({ error: 'Invalid finish' }, { status: 400 })
      }
      return Response.json({ error: `Failed to add new copy: ${msg}` }, { status: 500 })
    }

    const result = assertAtomicRpcSuccess(data, 'add_new_copy_to_slot')
    const copyId = assertAtomicRpcId(result, 'copy_id', 'add_new_copy_to_slot')
    return Response.json({ success: true, copyId })
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    )
  }
}
