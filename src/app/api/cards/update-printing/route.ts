/**
 * POST /api/cards/update-printing
 *
 * Updates the printing (scryfall_id, set_code) on either:
 * - A physical_copies row (collection context)
 * - A deck_cards row (deck slot context)
 *
 * Body: {
 *   target: 'physical_copy' | 'deck_card'
 *   targetId: number (physical_copies.id or deck_cards.id)
 *   scryfallId: string (new scryfall printing ID)
 *   setCode: string (new set code)
 *   collectorNumber?: string
 * }
 */

import { NextRequest } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase'
import { syncDeckCommanderArt } from '@/lib/commander-card-flag'

interface UpdateBody {
  target: 'physical_copy' | 'deck_card'
  targetId: number
  scryfallId: string
  setCode: string
  collectorNumber?: string
}

export async function POST(request: NextRequest) {
  const authResult = await requireAuth()
  if (authResult instanceof Response) return authResult
  const userId = authResult.id

  let body: UpdateBody
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Invalid request body' }, { status: 400 })
  }

  const { target, targetId, scryfallId, setCode, collectorNumber } = body

  if (!target || !targetId || !scryfallId || !setCode) {
    return Response.json({ error: 'target, targetId, scryfallId, and setCode are required' }, { status: 400 })
  }

  const supabase = createAdminClient()

  if (target === 'physical_copy') {
    // Update the physical copy's printing
    const { error } = await supabase
      .from('user_copies')
      .update({ printing_id: scryfallId })
      .eq('id', targetId)
      .eq('user_id', userId)

    if (error) {
      return Response.json({ error: `Failed to update: ${error.message}` }, { status: 500 })
    }
  } else if (target === 'deck_card') {
    const { data: slot } = await supabase
      .from('deck_cards')
      .select('deck_id, card_name, is_commander, command_zone_role, decks!deck_cards_deck_id_fkey(user_id, commander_name)')
      .eq('id', targetId)
      .maybeSingle()
    const slotDeck = slot?.decks as unknown as { user_id: string; commander_name: string | null } | null
    if (!slot || !slotDeck || slotDeck.user_id !== userId) {
      return Response.json({ error: 'Card not found' }, { status: 404 })
    }

    const { error } = await supabase
      .from('deck_cards')
      .update({
        scryfall_id: scryfallId,
        set_code: setCode,
      })
      .eq('id', targetId)

    if (error) {
      return Response.json({ error: `Failed to update: ${error.message}` }, { status: 500 })
    }
    await syncDeckCommanderArt(supabase, slot.deck_id, slot, slotDeck.commander_name, scryfallId)
  } else {
    return Response.json({ error: 'Invalid target type' }, { status: 400 })
  }

  return Response.json({ success: true })
}
