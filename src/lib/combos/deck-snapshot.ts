// What the deck holds right now, as the Combos tab needs it: which cards are in the main list (and as what),
// which are on the Maybeboard, what to send to Commander Spellbook, and the deck fingerprint.
// Read-only. Every query carries the user id. Cards are identified by oracle_id (D-003); a deck card whose
// oracle_id cannot be found is reported in `unresolved`, never matched by name.
import { isCountableCard } from '../deck-list-data'
import { isCommanderRow, isCompanion } from '../command-zone'
import { deckFingerprint } from '../deck-fingerprint'
import type { LookupClient } from '../owned-copy-lookup'
export type SlotStatus = 'original' | 'planned' | 'proxy'
export interface DeckSnapshot {
  deckId: number
  deckName: string
  /** Main-list and commander cards in the deck now, by oracle_id. A Planned card counts as in the deck. */
  inDeck: Map<string, SlotStatus>
  /** Cards on this deck's Maybeboard (never in the deck, D-005): oracle_id to the Maybeboard slot id. */
  maybeboard: Map<string, number>
  /** What goes to Spellbook: main-list cards (not commanders) by name, and commanders by name. */
  main: { name: string; quantity: number }[]
  commanders: { name: string }[]
  /** Names of counted cards with no oracle_id. When not empty the deck cannot be fingerprinted or checked. */
  unresolved: string[]
  /** null when `unresolved` is not empty. */
  fingerprint: string | null
}
interface SlotRow {
  id: number
  card_name: string
  quantity: number | null
  categories: string | null
  copy_id: number | null
  ownership_status: string | null
  scryfall_id: string | null
  is_generic: boolean | null
  is_commander: boolean | null
  command_zone_role: string | null
}
const CHUNK = 100
const RANK: Record<SlotStatus, number> = { original: 3, proxy: 2, planned: 1 }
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
function slotStatus(r: SlotRow): SlotStatus {
  if (r.copy_id == null) return 'planned'
  return r.ownership_status === 'proxy' ? 'proxy' : 'original'
}
/** Throws when the deck is not the user's (callers confirm that first) or a read fails. */
export async function loadDeckSnapshot(client: LookupClient, userId: string, deckId: number): Promise<DeckSnapshot> {
  const deckRows = await read(client.from('decks').select('id, name').eq('id', deckId).eq('user_id', userId), 'deck')
  if (deckRows.length === 0) throw new Error('Deck not found')
  const slots = (await read(
    client
      .from('deck_cards')
      .select('id, card_name, quantity, categories, copy_id, ownership_status, scryfall_id, is_generic, is_commander, command_zone_role')
      .eq('deck_id', deckId)
      .eq('user_id', userId)
      .order('id', { ascending: true }),
    'deck cards',
  )) as unknown as SlotRow[]
  // Generic placeholders and the companion are not part of the combo question.
  const rows = slots.filter((r) => !r.is_generic && !isCompanion(r))
  const oracleOf = new Map<number, string>() // slot id to oracle_id
  const scryIds = [...new Set(rows.map((r) => r.scryfall_id).filter((x): x is string => !!x))]
  const byPrinting = new Map<string, string>()
  for (const part of chunks(scryIds)) {
    for (const r of await read(client.from('ref_printings').select('scryfall_id, oracle_id').in('scryfall_id', part), 'card data')) {
      byPrinting.set(String(r.scryfall_id), String(r.oracle_id))
    }
  }
  for (const r of rows) {
    const o = r.scryfall_id ? byPrinting.get(r.scryfall_id) : undefined
    if (o) oracleOf.set(r.id, o)
  }
  // A sleeved slot without a usable printing id: the copy's card identity knows the oracle_id.
  const need = rows.filter((r) => !oracleOf.has(r.id) && r.copy_id != null)
  if (need.length) {
    const copyCard = new Map<number, number>()
    for (const part of chunks([...new Set(need.map((r) => r.copy_id as number))])) {
      for (const r of await read(client.from('user_copies').select('id, card_id').eq('user_id', userId).in('id', part), 'copies')) {
        copyCard.set(Number(r.id), Number(r.card_id))
      }
    }
    const cardOracle = new Map<number, string>()
    for (const part of chunks([...new Set(copyCard.values())])) {
      for (const r of await read(client.from('user_cards').select('id, oracle_id').eq('user_id', userId).in('id', part), 'owned cards')) {
        cardOracle.set(Number(r.id), String(r.oracle_id))
      }
    }
    for (const r of need) {
      const card = copyCard.get(r.copy_id as number)
      const o = card !== undefined ? cardOracle.get(card) : undefined
      if (o) oracleOf.set(r.id, o)
    }
  }
  const inDeck = new Map<string, SlotStatus>()
  const maybeboard = new Map<string, number>()
  const main: { name: string; quantity: number }[] = []
  const commanders: { name: string }[] = []
  const mainIds: string[] = []
  const commanderIds: string[] = []
  const unresolved: string[] = []
  for (const r of rows) {
    const oracle = oracleOf.get(r.id)
    const counted = isCountableCard(r.categories)
    if (!oracle) {
      if (counted) unresolved.push(r.card_name)
      continue
    }
    if (!counted) {
      if (categoryIsMaybeboard(r.categories) && !maybeboard.has(oracle)) maybeboard.set(oracle, r.id)
      continue
    }
    const st = slotStatus(r)
    const had = inDeck.get(oracle)
    if (!had || RANK[st] > RANK[had]) inDeck.set(oracle, st)
    if (isCommanderRow(r)) {
      commanders.push({ name: r.card_name })
      commanderIds.push(oracle)
    } else {
      main.push({ name: r.card_name, quantity: r.quantity ?? 1 })
      mainIds.push(oracle)
    }
  }
  return {
    deckId,
    deckName: String(deckRows[0].name),
    inDeck,
    maybeboard,
    main,
    commanders,
    unresolved,
    fingerprint: unresolved.length === 0 ? deckFingerprint(mainIds, commanderIds) : null,
  }
}
function categoryIsMaybeboard(raw: string | null): boolean {
  if (!raw) return false
  try {
    const v = JSON.parse(raw)
    if (Array.isArray(v)) return v[0] === 'Maybeboard'
  } catch {
    /* comma form */
  }
  return raw.split(',')[0]?.trim() === 'Maybeboard'
}
