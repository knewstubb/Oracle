/**
 * GET /api/decks/[id]/combos
 *
 * The saved combo list for one deck plus fresh facts (what the deck holds now, what the user owns).
 * Never calls Commander Spellbook (contract docs/oracle/contracts/combos-tab.md section 6).
 * The deck must belong to the signed-in user; a missing deck and someone else's deck give the same 404.
 */
import { NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase'
import { requireAuth } from '@/lib/auth'
import { getCombosView } from '@/lib/combos/service'
import { deckIsUsers, errorResponse } from '@/lib/combos/route-helpers'
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await requireAuth()
  if (authResult instanceof Response) return authResult
  const userId = authResult.id
  const deckId = parseInt((await params).id, 10)
  if (isNaN(deckId)) return errorResponse('INVALID_INPUT', 'Invalid deck ID', false, 400)
  const client = createAdminClient()
  const owned = await deckIsUsers(client, userId, deckId)
  if (owned === 'error') return errorResponse('LOOKUP_FAILED', "Couldn't read your deck. Nothing has changed.", true, 500)
  if (!owned) return errorResponse('NOT_FOUND', 'Deck not found', false, 404)
  try {
    return Response.json({ ok: true, combos: await getCombosView({ client }, userId, deckId) })
  } catch {
    return errorResponse('LOOKUP_FAILED', "Couldn't read your combos. Nothing has changed.", true, 500)
  }
}
