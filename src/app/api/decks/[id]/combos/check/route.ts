/**
 * POST /api/decks/[id]/combos/check   body { force?: boolean }
 *
 * Asks Commander Spellbook only when needed (never checked, deck changed, or force) and saves the answer.
 * Same ownership rule as the GET: the deck must be the signed-in user's, checked before anything else happens.
 * On failure the answer carries the last saved list marked stale, when one exists (contract combos-tab.md sections 5 and 6).
 */
import { NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase'
import { requireAuth } from '@/lib/auth'
import { runComboCheck } from '@/lib/combos/service'
import { deckIsUsers, errorResponse } from '@/lib/combos/route-helpers'
// A check waits up to 20 s for Spellbook (D-030), plus our own reads and save.
export const maxDuration = 30
const STATUS: Record<string, number> = {
  NOT_FOUND: 404,
  LOOKUP_FAILED: 500,
  SOURCE_UNAVAILABLE: 502,
  SOURCE_BUSY: 429,
  INVALID_INPUT: 400,
}
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await requireAuth()
  if (authResult instanceof Response) return authResult
  const userId = authResult.id
  const deckId = parseInt((await params).id, 10)
  if (isNaN(deckId)) return errorResponse('INVALID_INPUT', 'Invalid deck ID', false, 400)
  let force = false
  try {
    const body = await request.json()
    if (body && typeof body === 'object' && 'force' in body) {
      if (typeof body.force !== 'boolean') return errorResponse('INVALID_INPUT', 'force must be true or false', false, 400)
      force = body.force
    }
  } catch {
    // No body means force = false.
  }
  const client = createAdminClient()
  const owned = await deckIsUsers(client, userId, deckId)
  if (owned === 'error') return errorResponse('LOOKUP_FAILED', "Couldn't read your deck. Nothing has changed.", true, 500)
  if (!owned) return errorResponse('NOT_FOUND', 'Deck not found', false, 404)
  const result = await runComboCheck({ client }, userId, deckId, { force })
  return Response.json(result, { status: result.ok ? 200 : STATUS[result.error.code] ?? 422 })
}
