/**
 * "Which binder" filter for the Collection list (`location` search param).
 * A copy is in exactly one place: a binder (location_id), In your hand (in_hand), Missing (missing),
 * or nowhere. "No location" matches the Binders rail count: no binder, not in hand, not missing and not in a deck.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

export type LocationFilter =
  | { kind: 'binder'; locationId: number }
  | { kind: 'none' }
  | { kind: 'in_hand' }
  | { kind: 'missing' }

export class InvalidLocationFilter extends Error {}

/** null = whole collection. Throws InvalidLocationFilter for anything unrecognised. */
export function parseLocationFilter(raw: string | null): LocationFilter | null {
  if (raw === null || raw === '') return null
  if (raw === 'none') return { kind: 'none' }
  if (raw === 'in_hand') return { kind: 'in_hand' }
  if (raw === 'missing') return { kind: 'missing' }
  if (/^\d+$/.test(raw) && Number(raw) > 0) return { kind: 'binder', locationId: Number(raw) }
  throw new InvalidLocationFilter(`Unknown location "${raw}"`)
}

const PAGE = 1000

/** Ids of every copy in the chosen place (paged past Supabase's 1000-row cap). */
export async function loadLocationCopyIds(
  supabase: SupabaseClient,
  userId: string,
  filter: LocationFilter
): Promise<Set<number>> {
  const ids = new Set<number>()
  for (let offset = 0; ; offset += PAGE) {
    let q = supabase
      .from('user_copies')
      .select(filter.kind === 'none' ? 'id, deck_cards!deck_cards_copy_id_fkey(id)' : 'id')
      .eq('user_id', userId)
    if (filter.kind === 'binder') q = q.eq('location_id', filter.locationId)
    else if (filter.kind === 'in_hand') q = q.eq('in_hand', true)
    else if (filter.kind === 'missing') q = q.eq('missing', true)
    else q = q.is('location_id', null).eq('missing', false).eq('in_hand', false)
    const { data, error } = await q.order('id', { ascending: true }).range(offset, offset + PAGE - 1)
    if (error) throw new Error(error.message)
    const rows = (data ?? []) as unknown as Array<{ id: number; deck_cards?: { id: number }[] | null }>
    for (const r of rows) {
      if (filter.kind === 'none' && r.deck_cards && r.deck_cards.length > 0) continue
      ids.add(r.id)
    }
    if (rows.length < PAGE) break
  }
  return ids
}
