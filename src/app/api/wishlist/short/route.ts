/* eslint-disable @typescript-eslint/no-explicit-any -- wishlist price tables are not in the generated database types yet */
import { createAdminClient } from '@/lib/supabase'
import { requireAuth } from '@/lib/auth'
import { fetchOveruse, type ShortEntry } from '@/lib/reconcile-overuse'
import { pickPrice, type PriceRow } from '@/lib/wishlist/pricing'

export interface ShortInDecksCard {
  cardName: string
  scryfallId: string | null
  originalsOwned: number
  shortBy: number
  entries: ShortEntry[]
  /** Estimated cost of all the copies still needed, in NZD cents. Null when no price is known. */
  priceCents: number | null
}

export interface ShortInDecksResponse {
  cards: ShortInDecksCard[]
  decks: { deckId: number; deckName: string; shortName: string }[]
}

const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n))

/**
 * GET /api/wishlist/short
 *
 * Wishlist → Short in decks: cards that more deck slots want than you own originals of (D-037). Read-only.
 */
export async function GET() {
  const auth = await requireAuth()
  if (auth instanceof Response) return auth
  try {
    const { cards, decks } = await fetchOveruse(auth.id)
    const db = createAdminClient() as any

    const oracleByScryfall = new Map<string, string>()
    const scryfallIds = [...new Set(cards.map((c) => c.scryfallId).filter((x): x is string => !!x))]
    for (const part of chunk(scryfallIds, 200)) {
      const { data } = await db.from('ref_printings').select('scryfall_id, oracle_id').in('scryfall_id', part)
      for (const r of data ?? []) oracleByScryfall.set(r.scryfall_id, r.oracle_id)
    }
    const oracleIds = [...new Set(oracleByScryfall.values())]
    const prices: PriceRow[] = []
    for (const part of chunk(oracleIds, 200)) {
      const { data } = await db.from('store_price_cache').select('*').in('oracle_id', part)
      prices.push(...((data ?? []) as PriceRow[]))
    }
    const { data: settings } = await db.from('user_store_settings').select('store_id, is_auckland').eq('user_id', auth.id)
    const aucklandIds = new Set<number>((settings ?? []).filter((s: any) => s.is_auckland).map((s: any) => s.store_id))

    const out: ShortInDecksCard[] = cards.map((c) => {
      const oracleId = c.scryfallId ? oracleByScryfall.get(c.scryfallId) : undefined
      const cents = oracleId
        ? pickPrice({ oracle_id: oracleId, quantity: c.shortBy, finish: null, printing_id: null }, prices.filter((p) => p.oracle_id === oracleId), aucklandIds).cents
        : null
      return { ...c, priceCents: cents == null ? null : cents * c.shortBy }
    })
    return Response.json({
      cards: out,
      decks: decks.map((d) => ({ deckId: d.deckId, deckName: d.deckName, shortName: d.shortName })),
    } satisfies ShortInDecksResponse)
  } catch (error) {
    console.error('Failed to load short-in-decks cards:', error)
    return Response.json({ error: 'Failed to load cards that are short in decks' }, { status: 500 })
  }
}
