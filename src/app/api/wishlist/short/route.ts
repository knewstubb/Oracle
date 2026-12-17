import { requireAuth } from '@/lib/auth'
import { fetchOveruse, type ShortEntry } from '@/lib/reconcile-overuse'

export interface ShortInDecksCard {
  cardName: string
  scryfallId: string | null
  originalsOwned: number
  shortBy: number
  entries: ShortEntry[]
}

export interface ShortInDecksResponse {
  cards: ShortInDecksCard[]
  decks: { deckId: number; deckName: string; shortName: string }[]
}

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
    return Response.json({
      cards,
      decks: decks.map((d) => ({ deckId: d.deckId, deckName: d.deckName, shortName: d.shortName })),
    } satisfies ShortInDecksResponse)
  } catch (error) {
    console.error('Failed to load short-in-decks cards:', error)
    return Response.json({ error: 'Failed to load cards that are short in decks' }, { status: 500 })
  }
}
