/**
 * Wishlist → Short in decks (formerly the Reconcile page). Rule D-037 as amended 2026-12-09.
 *
 * A card is short when more main-deck slots want it than you own original copies of. Proxies never count as supply, and a
 * slot filled by a proxy still counts as demand. Basic lands and Maybeboard cards are left out. Nothing is stored.
 *
 * Which decks are listed: slots holding a real copy are covered and left out. Real copies not placed in any deck
 * (spare) cover empty slots first, then proxy slots. What is left is short, each tagged:
 *   proxy   = the slot holds a proxy
 *   inuse   = the slot is empty and you own the card, but every real copy is in another deck
 *   unowned = the slot is empty and you own no real copy at all
 */
import { createAdminClient } from '@/lib/supabase'
import { isBasicLand } from '@/lib/basic-lands'
import { displayShortName } from '@/lib/deck-short-name'

const PAGE_SIZE = 1000

export type ShortStatus = 'inuse' | 'proxy' | 'unowned'

export interface OveruseSlot {
  cardName: string
  deckId: number
  scryfallId: string | null
  copyId: number | null
  ownershipStatus: string | null
  quantity: number | null
  categories: string | null
}

export interface OveruseDeck {
  deckId: number
  deckName: string
  shortName: string
  isActive: boolean
}

export interface ShortEntry {
  deckId: number
  status: ShortStatus
}

export interface ShortCard {
  cardName: string
  scryfallId: string | null
  originalsOwned: number
  /** Copies still needed: one per entry. */
  shortBy: number
  entries: ShortEntry[]
}

export interface OveruseResult {
  cards: ShortCard[]
  decks: OveruseDeck[]
}

function isMaybeboard(categories: string | null): boolean {
  return (categories ?? '').includes('Maybeboard')
}

type SlotKind = 'original' | 'proxy' | 'empty'

export function buildOveruse(
  slots: readonly OveruseSlot[],
  decks: readonly OveruseDeck[],
  originalsByName: ReadonlyMap<string, number>
): OveruseResult {
  const deckIds = new Set(decks.map((d) => d.deckId))
  const byCard = new Map<string, { scryfallId: string | null; slots: { deckId: number; kind: SlotKind }[] }>()

  for (const slot of slots) {
    if (isMaybeboard(slot.categories) || isBasicLand(slot.cardName) || !deckIds.has(slot.deckId)) continue
    let card = byCard.get(slot.cardName)
    if (!card) {
      card = { scryfallId: slot.scryfallId, slots: [] }
      byCard.set(slot.cardName, card)
    }
    if (!card.scryfallId && slot.scryfallId) card.scryfallId = slot.scryfallId
    const kind: SlotKind = slot.ownershipStatus === 'proxy' ? 'proxy' : slot.copyId !== null ? 'original' : 'empty'
    for (let i = 0; i < Math.max(1, slot.quantity ?? 1); i++) card.slots.push({ deckId: slot.deckId, kind })
  }

  const cards: ShortCard[] = []
  for (const [cardName, card] of byCard) {
    const owned = originalsByName.get(cardName) ?? 0
    const demand = card.slots.length
    if (demand - owned <= 0) continue
    const placed = card.slots.filter((s) => s.kind === 'original').length
    let spare = Math.max(0, owned - placed)
    const uncovered: { deckId: number; kind: SlotKind }[] = []
    for (const kind of ['empty', 'proxy'] as const) {
      for (const s of card.slots) {
        if (s.kind !== kind) continue
        if (spare > 0) spare -= 1
        else uncovered.push(s)
      }
    }
    const entries: ShortEntry[] = uncovered.map((s) => ({
      deckId: s.deckId,
      status: s.kind === 'proxy' ? 'proxy' : owned > 0 ? 'inuse' : 'unowned',
    }))
    if (entries.length === 0) continue
    const deckName = new Map(decks.map((d) => [d.deckId, d.shortName]))
    entries.sort((a, b) => (deckName.get(a.deckId) ?? '').localeCompare(deckName.get(b.deckId) ?? ''))
    cards.push({ cardName, scryfallId: card.scryfallId, originalsOwned: owned, shortBy: entries.length, entries })
  }

  cards.sort((a, b) => a.cardName.localeCompare(b.cardName))
  return { cards, decks: decks.filter((d) => cards.some((c) => c.entries.some((e) => e.deckId === d.deckId))) }
}

async function fetchAll<T>(
  load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  label: string
): Promise<T[]> {
  const rows: T[] = []
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await load(offset, offset + PAGE_SIZE - 1)
    if (error) throw new Error(`Failed to fetch ${label}: ${error.message}`)
    const page = data ?? []
    rows.push(...page)
    if (page.length < PAGE_SIZE) break
  }
  return rows
}

export async function fetchOveruse(userId: string): Promise<OveruseResult> {
  const supabase = createAdminClient()

  const [deckRows, slotRows, cardRows, copyRows] = await Promise.all([
    fetchAll(
      (from, to) =>
        supabase.from('decks').select('id, name, short_name, commander_name, is_active').eq('user_id', userId).order('id').range(from, to),
      'decks'
    ),
    fetchAll(
      (from, to) =>
        supabase
          .from('deck_cards')
          .select('card_name, deck_id, scryfall_id, copy_id, ownership_status, quantity, categories')
          .eq('user_id', userId)
          .order('id')
          .range(from, to),
      'deck cards'
    ),
    fetchAll(
      (from, to) =>
        supabase.from('user_cards').select('id, card_name').eq('user_id', userId).order('id').range(from, to),
      'cards'
    ),
    fetchAll(
      (from, to) =>
        supabase
          .from('user_copies')
          .select('id, card_id')
          .eq('user_id', userId)
          .eq('is_proxy', false)
          .eq('missing', false)
          .eq('in_hand', false)
          .order('id')
          .range(from, to),
      'copies'
    ),
  ])

  const nameByCardId = new Map(cardRows.map((c) => [c.id, c.card_name]))
  const originalsByName = new Map<string, number>()
  for (const copy of copyRows) {
    const name = nameByCardId.get(copy.card_id)
    if (name) originalsByName.set(name, (originalsByName.get(name) ?? 0) + 1)
  }

  const decks: OveruseDeck[] = deckRows.map((d) => ({
    deckId: d.id,
    deckName: d.name,
    shortName: displayShortName(d),
    isActive: d.is_active === true,
  }))

  const slots: OveruseSlot[] = slotRows.map((s) => ({
    cardName: s.card_name,
    deckId: s.deck_id,
    scryfallId: s.scryfall_id,
    copyId: s.copy_id,
    ownershipStatus: s.ownership_status,
    quantity: s.quantity,
    categories: s.categories,
  }))

  return buildOveruse(slots, decks, originalsByName)
}
