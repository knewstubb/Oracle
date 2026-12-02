// The one write path for saved combo checks: the database function save_deck_combo_check (contract combos-tab.md section 4).
// It refuses a deck that is not the user's. Server key only; callers confirm the deck belongs to the user first.
import { createAdminClient } from '@/lib/supabase'
import type { Json } from '@/types/supabase'
import type { SavedCombo } from '../../../docs/oracle/contracts/combos-and-edhrec-scores.types'
export interface SaveCheckInput {
  userId: string
  deckId: number
  fingerprint: string
  inDeck: SavedCombo[]
  oneAway: SavedCombo[]
  inDeckTotal: number
  oneAwayTotal: number
}
/** Returns the saved timestamp. Throws when the save fails. */
export async function saveDeckComboCheck(input: SaveCheckInput): Promise<string> {
  const supabase = createAdminClient()
  const { data, error } = await supabase.rpc('save_deck_combo_check', {
    p_user_id: input.userId,
    p_deck_id: input.deckId,
    p_fingerprint: input.fingerprint,
    p_in_deck: input.inDeck as unknown as Json,
    p_one_away: input.oneAway as unknown as Json,
    p_in_deck_total: input.inDeckTotal,
    p_one_away_total: input.oneAwayTotal,
    p_shape_version: 1,
  })
  if (error) throw new Error(`Could not save the combo check: ${error.message}`)
  const at = (data as { checked_at?: unknown } | null)?.checked_at
  if (typeof at !== 'string') throw new Error('Could not save the combo check: no timestamp returned')
  return at
}
