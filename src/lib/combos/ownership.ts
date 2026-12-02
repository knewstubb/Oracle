// Ownership of the missing card of each "one card away" combo, read fresh from the signed-in user's collection.
// Same rules as the Claude tool list_deck_cards_by_ownership / owned-copy-lookup (contract combos-tab.md section 7):
//  - matched by oracle_id only, no name fallback (D-003); every query carries the user id
//  - a copy is held by a deck only when a deck_cards row points at it (copy_id); a Planned slot holds nothing (D-025)
//  - a copy marked Missing or In your hand is not free (copy-availability.ts)
// Result per card: open (a free original), proxy (only a free proxy), claimed (every copy is in other decks, with that
// deck's name), unowned (no copy). A failed read throws; the caller turns that into `unknown`, never `unowned` (D-030).
import type { LookupClient } from '../owned-copy-lookup'
import { isSupplyEligible } from '../copy-availability'
import type { Ownership, OwnershipInfo } from '../../../docs/oracle/contracts/combos-and-edhrec-scores.types'
const CHUNK = 100
type Row = Record<string, unknown>
async function read(q: PromiseLike<{ data: unknown; error: unknown }>, what: string): Promise<Row[]> {
  const { data, error } = await q
  if (error || !Array.isArray(data)) throw new Error(`Could not read ${what}`)
  return data as Row[]
}
function chunks<T>(items: T[]): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += CHUNK) out.push(items.slice(i, i + CHUNK))
  return out
}
export async function readOwnership(client: LookupClient, userId: string, deckId: number, oracleIds: string[]): Promise<Map<string, OwnershipInfo>> {
  const out = new Map<string, OwnershipInfo>()
  const wanted = [...new Set(oracleIds)]
  if (wanted.length === 0) return out
  const cardOracle = new Map<number, string>()
  for (const part of chunks(wanted)) {
    for (const r of await read(client.from('user_cards').select('id, oracle_id').eq('user_id', userId).in('oracle_id', part), 'owned cards')) {
      cardOracle.set(Number(r.id), String(r.oracle_id))
    }
  }
  const copies: { id: number; oracleId: string; isProxy: boolean; supply: boolean }[] = []
  for (const part of chunks([...cardOracle.keys()])) {
    for (const r of await read(
      client.from('user_copies').select('id, card_id, is_proxy, missing, in_hand').eq('user_id', userId).in('card_id', part),
      'owned copies',
    )) {
      copies.push({
        id: Number(r.id),
        oracleId: cardOracle.get(Number(r.card_id)) as string,
        isProxy: r.is_proxy === true,
        supply: isSupplyEligible({ is_proxy: r.is_proxy === true, missing: r.missing === true, in_hand: r.in_hand === true }),
      })
    }
  }
  const holders = new Map<number, number[]>() // copy id to the decks whose slots hold it
  for (const part of chunks(copies.map((c) => c.id))) {
    for (const r of await read(client.from('deck_cards').select('copy_id, deck_id').eq('user_id', userId).in('copy_id', part), 'sleeved copies')) {
      if (r.copy_id == null) continue
      const k = Number(r.copy_id)
      holders.set(k, [...(holders.get(k) ?? []), Number(r.deck_id)])
    }
  }
  const otherDeckIds = [...new Set([...holders.values()].flat().filter((d) => d !== deckId))]
  const deckName = new Map<number, string>()
  for (const part of chunks(otherDeckIds)) {
    for (const r of await read(client.from('decks').select('id, name').eq('user_id', userId).in('id', part), 'decks')) {
      deckName.set(Number(r.id), String(r.name))
    }
  }
  for (const oracleId of wanted) {
    const mine = copies.filter((c) => c.oracleId === oracleId)
    // Free = eligible and held by no other deck (a slot of this very deck, for example on its Maybeboard, does not block).
    const heldElsewhere = (c: { id: number }) => (holders.get(c.id) ?? []).filter((d) => d !== deckId)
    const free = mine.filter((c) => c.supply && heldElsewhere(c).length === 0)
    let ownership: Ownership
    let info: OwnershipInfo
    if (free.some((c) => !c.isProxy)) {
      ownership = 'open'
      info = { ownership }
    } else if (free.length > 0) {
      ownership = 'proxy'
      info = { ownership }
    } else {
      // Real copies first, then proxies; the lowest deck id among them.
      const held = [...mine].sort((a, b) => Number(a.isProxy) - Number(b.isProxy)).flatMap((c) => heldElsewhere(c))
      const claimedBy = held.length ? held.reduce((a, b) => (a <= b ? a : b)) : undefined
      if (claimedBy !== undefined) {
        info = { ownership: 'claimed', claimedByDeckId: claimedBy, claimedByDeckName: deckName.get(claimedBy) ?? `deck #${claimedBy}` }
      } else {
        info = { ownership: 'unowned' }
      }
    }
    out.set(oracleId, info)
  }
  return out
}
