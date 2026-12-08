/**
 * GET /api/collection/value
 *
 * Returns collection value summary:
 * - totalMarketValue: sum of current Scryfall prices for all owned cards.
 *   Cards with no known price count as 0 in the total, but are also reported
 *   separately (unpricedCardCount) so the UI never presents a missing price as
 *   a real $0.00 value (D-042 / owner decision on unknown prices).
 * - totalPurchaseValue: sum of purchase prices (what was paid)
 * - gainLoss: totalMarketValue - totalPurchaseValue
 * - cardCount: total owned (non-proxy) copies
 * - unpricedCardCount: owned copies with no known price
 * - topCards: top 10 most valuable cards; price is null when unknown
 */

import { NextRequest } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase'

const PRICE_LOOKUP_CHUNK = 100

export async function GET(request: NextRequest) {
  const authResult = await requireAuth()
  if (authResult instanceof Response) return authResult
  const userId = authResult.id

  const supabase = createAdminClient()

  const PAGE_SIZE = 1000
  let totalMarketValue = 0
  const totalPurchaseValue = 0
  let cardCount = 0
  let unpricedCardCount = 0
  const cardValueMap = new Map<
    string,
    { count: number; pricedCount: number; maxPrice: number; totalValue: number; scryfallId: string | null }
  >()

  // user_copies → user_cards (card_name). Paging needs a fixed order (id) or rows
  // can repeat/go missing between pages and the totals drift.
  const fetchCopiesPage = (offset: number) =>
    supabase
      .from('user_copies')
      .select(
        `
        id,
        printing_id,
        is_proxy,
        user_cards!user_copies_card_id_fkey!inner(card_name)
      `,
        offset === 0 ? { count: 'exact' } : undefined,
      )
      .eq('user_id', userId)
      .order('id', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1)

  const first = await fetchCopiesPage(0)
  if (first.error) {
    return Response.json({ error: first.error.message }, { status: 500 })
  }
  type CopyRow = NonNullable<typeof first.data>[number]
  const copies: CopyRow[] = [...(first.data ?? [])]

  const total = first.count ?? copies.length
  if (total > PAGE_SIZE) {
    const offsets: number[] = []
    for (let o = PAGE_SIZE; o < total; o += PAGE_SIZE) offsets.push(o)
    const pages = await Promise.all(offsets.map(fetchCopiesPage))
    for (const page of pages) {
      if (page.error) {
        return Response.json({ error: page.error.message }, { status: 500 })
      }
      copies.push(...(page.data ?? []))
    }
  }

  // Price lookups run side by side. Chunked: one .in() with ~1000 ids exceeds the request URL limit.
  const uniqueIds = [
    ...new Set(copies.map(c => c.printing_id).filter((id): id is string => id !== null)),
  ]
  const priceMap = new Map<string, number>()
  const chunkResults = await Promise.all(
    Array.from({ length: Math.ceil(uniqueIds.length / PRICE_LOOKUP_CHUNK) }, (_, i) =>
      supabase
        .from('ref_printings')
        .select('scryfall_id, price_usd')
        .in('scryfall_id', uniqueIds.slice(i * PRICE_LOOKUP_CHUNK, (i + 1) * PRICE_LOOKUP_CHUNK))
        .not('price_usd', 'is', null),
    ),
  )
  for (const { data: printings, error: priceError } of chunkResults) {
    if (priceError) {
      return Response.json({ error: priceError.message }, { status: 500 })
    }
    for (const p of printings ?? []) {
      if (p.price_usd) priceMap.set(p.scryfall_id, p.price_usd)
    }
  }

  for (const copy of copies) {
    // Skip proxies for value calculation
    if (copy.is_proxy) continue

    cardCount++

    const cardName = (copy as { user_cards?: { card_name?: string } | null }).user_cards?.card_name
    if (!cardName) continue

    // `undefined` means we do not know the price — it must never be presented as a real $0.00.
    const price = copy.printing_id ? priceMap.get(copy.printing_id) : undefined
    if (price === undefined) {
      unpricedCardCount++
    }
    totalMarketValue += price ?? 0

    const existing = cardValueMap.get(cardName)
    if (existing) {
      existing.count++
      if (price !== undefined) {
        existing.pricedCount++
        existing.maxPrice = Math.max(existing.maxPrice, price)
        existing.totalValue += price
      }
    } else {
      cardValueMap.set(cardName, {
        count: 1,
        pricedCount: price !== undefined ? 1 : 0,
        maxPrice: price ?? 0,
        totalValue: price ?? 0,
        scryfallId: copy.printing_id,
      })
    }
  }

  // Top 10 most valuable. Unknown prices sort last and display as null (em
  // dash), never as a definitive $0.00.
  const topCards = Array.from(cardValueMap.entries())
    .map(([cardName, { count, pricedCount, maxPrice, totalValue, scryfallId }]) => ({
      cardName,
      copies: count,
      pricePerCopy: pricedCount > 0 ? maxPrice : null,
      totalValue: pricedCount > 0 ? Math.round(totalValue * 100) / 100 : null,
      scryfallId,
    }))
    .sort((a, b) => (b.totalValue ?? -1) - (a.totalValue ?? -1))
    .slice(0, 10)

  return Response.json({
    totalMarketValue: Math.round(totalMarketValue * 100) / 100,
    totalPurchaseValue: Math.round(totalPurchaseValue * 100) / 100,
    gainLoss: Math.round((totalMarketValue - totalPurchaseValue) * 100) / 100,
    cardCount,
    unpricedCardCount,
    topCards,
  })
}
