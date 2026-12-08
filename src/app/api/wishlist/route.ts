/* eslint-disable @typescript-eslint/no-explicit-any -- wishlist tables are not in the generated database types yet */
import { createAdminClient } from '@/lib/supabase'
import { requireAuth } from '@/lib/auth'
import { lookupByName } from '@/lib/card-lookup'
import { parseListText } from '@/lib/import-text-parser'
import { pickPrice, totalOf, freshness, type PriceRow } from '@/lib/wishlist/pricing'
import { displayShortName } from '@/lib/deck-short-name'
import { isFetchEnabled } from '@/lib/wishlist/fetcher'

interface Row {
  id: number; oracle_id: string; card_name: string; printing_id: string | null; finish: string | null; quantity: number
  deck_id: number | null; note: string | null; added_by: string; created_at: string
  removed_at: string | null; removed_by: string | null; removed_reason: string | null
}

// GET /api/wishlist: active entries with cached prices, a total, the recently removed, and unseen arrivals.
export async function GET() {
  const auth = await requireAuth()
  if (auth instanceof Response) return auth
  const db = createAdminClient() as any
  const [{ data: all }, { data: arrivals }, { data: decks }] = await Promise.all([
    db.from('wishlist_items').select('*').eq('user_id', auth.id).order('created_at', { ascending: false }).limit(1000),
    db.from('wishlist_arrivals').select('id, card_name, quantity, fully_removed, created_at').eq('user_id', auth.id).is('seen_at', null),
    db.from('decks').select('id, name, short_name, commander_name').eq('user_id', auth.id),
  ])
  const rows = (all ?? []) as Row[]
  const active = rows.filter((r) => !r.removed_at)
  const history = rows.filter((r) => r.removed_at).slice(0, 50)
  const ids = [...new Set(active.map((r) => r.oracle_id))]
  const { data: cache } = ids.length ? await db.from('store_price_cache').select('*').in('oracle_id', ids) : { data: [] }
  const [{ data: stores }, { data: settings }, { data: runs }] = await Promise.all([
    db.from('nz_stores').select('id, name'),
    db.from('user_store_settings').select('store_id, is_auckland').eq('user_id', auth.id),
    db.from('price_refresh_runs').select('finished_at, cards_ok, cards_failed, error_summary').not('finished_at', 'is', null).order('started_at', { ascending: false }).limit(1),
  ])
  const aucklandIds = new Set<number>((settings ?? []).filter((s: any) => s.is_auckland).map((s: any) => s.store_id))
  const storeName = new Map<number, string>((stores ?? []).map((s: any) => [s.id, s.name]))
  const deckName = new Map<number, string>((decks ?? []).map((d: any) => [d.id, d.name]))
  const deckShort = new Map<number, string>((decks ?? []).map((d: any) => [d.id, displayShortName(d)]))
  const cacheRows = (cache ?? []) as PriceRow[]
  const items = active.map((r) => {
    const price = pickPrice(r, cacheRows.filter((c) => c.oracle_id === r.oracle_id), aucklandIds)
    return { ...r, deck_name: r.deck_id ? deckName.get(r.deck_id) ?? null : null, deck_short_name: r.deck_id ? deckShort.get(r.deck_id) ?? null : null, price: { ...price, storeName: price.storeId ? storeName.get(price.storeId) ?? null : null, freshness: freshness(price.fetchedAt) } }
  })
  return Response.json({
    items,
    total: totalOf(items),
    history,
    arrivals: arrivals ?? [],
    pricesEnabled: isFetchEnabled() || !!runs?.[0],
    lastRefresh: runs?.[0] ?? null,
  })
}

interface NewItem { card_name: string; quantity?: number; deck_id?: number | null; note?: string | null }

// POST /api/wishlist { items: [...] } or { text, deck_id? } (a pasted list). Adding a card already wished raises its quantity.
export async function POST(request: Request) {
  const auth = await requireAuth()
  if (auth instanceof Response) return auth
  const body = await request.json().catch(() => null)
  let items: NewItem[] = Array.isArray(body?.items) ? body.items : []
  let badLines: string[] = []
  if (typeof body?.text === 'string') {
    const parsed = parseListText(body.text)
    items = parsed.lines.map((l) => ({ card_name: l.cardName, quantity: l.quantity, deck_id: body.deck_id ?? null }))
    badLines = parsed.badLines.map((b) => b.rawLine)
  }
  if (items.length === 0 || items.length > 100) return Response.json({ error: 'bad_item_count' }, { status: 400 })
  const db = createAdminClient() as any
  if (items.some((i) => i.deck_id)) {
    const { data: decks } = await db.from('decks').select('id').eq('user_id', auth.id).in('id', items.map((i) => i.deck_id).filter(Boolean))
    const ok = new Set((decks ?? []).map((d: any) => d.id))
    if (items.some((i) => i.deck_id && !ok.has(i.deck_id))) return Response.json({ error: 'deck_not_found' }, { status: 404 })
  }
  const results: { card_name: string; outcome: 'added' | 'raised' | 'not_found' }[] = []
  for (const it of items) {
    const name = String(it.card_name ?? '').trim()
    const qty = Math.min(99, Math.max(1, Math.floor(Number(it.quantity ?? 1)) || 1))
    const { card } = name ? await lookupByName(name) : { card: null }
    if (!card) { results.push({ card_name: name, outcome: 'not_found' }); continue }
    const deckId = it.deck_id ?? null
    let q = db.from('wishlist_items').select('id, quantity').eq('user_id', auth.id).eq('oracle_id', card.oracle_id).is('removed_at', null).is('finish', null).is('printing_id', null)
    q = deckId ? q.eq('deck_id', deckId) : q.is('deck_id', null)
    const { data: existing } = await q.limit(1)
    if (existing?.[0]) {
      await db.from('wishlist_items').update({ quantity: Math.min(99, existing[0].quantity + qty) }).eq('id', existing[0].id).eq('user_id', auth.id)
      results.push({ card_name: card.name, outcome: 'raised' })
    } else {
      const { error } = await db.from('wishlist_items').insert({ user_id: auth.id, oracle_id: card.oracle_id, card_name: card.name, quantity: qty, deck_id: deckId, note: it.note ? String(it.note).slice(0, 300) : null, added_by: 'owner' })
      results.push({ card_name: card.name, outcome: error ? 'not_found' : 'added' })
    }
  }
  return Response.json({ results, badLines })
}

// PATCH /api/wishlist { id, quantity?, note?, restore? }
export async function PATCH(request: Request) {
  const auth = await requireAuth()
  if (auth instanceof Response) return auth
  const body = await request.json().catch(() => null)
  const id = Number(body?.id)
  if (!Number.isInteger(id)) return Response.json({ error: 'bad_id' }, { status: 400 })
  const patch: Record<string, unknown> = {}
  if (body.restore === true) Object.assign(patch, { removed_at: null, removed_by: null, removed_reason: null })
  if (body.quantity !== undefined) {
    const n = Math.floor(Number(body.quantity))
    if (!(n >= 1 && n <= 99)) return Response.json({ error: 'bad_quantity' }, { status: 400 })
    patch.quantity = n
  }
  if (body.note !== undefined) patch.note = body.note ? String(body.note).slice(0, 300) : null
  if (Object.keys(patch).length === 0) return Response.json({ error: 'nothing_to_change' }, { status: 400 })
  const db = createAdminClient() as any
  const { error } = await db.from('wishlist_items').update(patch).eq('id', id).eq('user_id', auth.id)
  if (error) return Response.json({ error: error.code === '23505' ? 'already_on_wishlist' : 'save_failed' }, { status: error.code === '23505' ? 409 : 500 })
  return Response.json({ ok: true })
}

// DELETE /api/wishlist?id=N is a soft remove; the owner may remove anything.
export async function DELETE(request: Request) {
  const auth = await requireAuth()
  if (auth instanceof Response) return auth
  const id = Number(new URL(request.url).searchParams.get('id'))
  if (!Number.isInteger(id)) return Response.json({ error: 'bad_id' }, { status: 400 })
  const db = createAdminClient() as any
  const { error } = await db.from('wishlist_items').update({ removed_at: new Date().toISOString(), removed_by: 'owner', removed_reason: 'removed' }).eq('id', id).eq('user_id', auth.id).is('removed_at', null)
  if (error) return Response.json({ error: 'save_failed' }, { status: 500 })
  return Response.json({ ok: true })
}
