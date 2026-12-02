// Small helpers for the two combo routes.
import type { LookupClient } from '../owned-copy-lookup'
import type { ComboErrorCode } from '../../../docs/oracle/contracts/combos-and-edhrec-scores.types'
/** true = the deck is this user's, false = missing or someone else's (same answer for both), 'error' = the read failed. */
export async function deckIsUsers(client: LookupClient, userId: string, deckId: number): Promise<boolean | 'error'> {
  const { data, error } = await client.from('decks').select('id').eq('id', deckId).eq('user_id', userId).maybeSingle()
  if (error) return 'error'
  return !!data
}
export function errorResponse(code: ComboErrorCode, message: string, retryable: boolean, status: number): Response {
  return Response.json({ ok: false, error: { code, message, retryable } }, { status })
}
