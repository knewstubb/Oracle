/* eslint-disable @typescript-eslint/no-explicit-any -- wishlist tables are not in the generated database types yet */
import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchBatch, isFetchEnabled, type Fetcher, fetchListings } from './fetcher'

export const BATCH_SIZE = 40
export const BUTTON_COOLDOWN_MS = 30 * 60_000

export type RefreshResult =
  | { ran: false; reason: 'disabled' | 'throttled' | 'nothing_to_do'; retryAfterMs?: number }
  | { ran: true; tried: number; ok: number; failed: number; stoppedEarly: boolean; stopReason?: string }

export async function runPriceRefresh(
  admin: SupabaseClient,
  trigger: 'schedule' | 'button',
  opts: { userId?: string; fetcher?: Fetcher; wait?: (ms: number) => Promise<unknown>; now?: number; intervalMs?: number } = {},
): Promise<RefreshResult> {
  const db = admin as any
  if (!isFetchEnabled()) return { ran: false, reason: 'disabled' }
  const now = opts.now ?? Date.now()

  if (trigger === 'button') {
    const { data: last } = await db.from('price_refresh_runs').select('started_at').eq('trigger', 'button').order('started_at', { ascending: false }).limit(1)
    const at = last?.[0]?.started_at ? new Date(last[0].started_at).getTime() : 0
    if (now - at < BUTTON_COOLDOWN_MS) return { ran: false, reason: 'throttled', retryAfterMs: BUTTON_COOLDOWN_MS - (now - at) }
  }

  let q = db.from('wishlist_items').select('oracle_id, card_name').is('removed_at', null)
  if (opts.userId) q = q.eq('user_id', opts.userId)
  const { data: items } = await q
  const names = new Map<string, string>()
  for (const i of (items ?? []) as { oracle_id: string; card_name: string }[]) names.set(i.oracle_id, i.card_name)
  if (names.size === 0) return { ran: false, reason: 'nothing_to_do' }

  const { data: cached } = await db.from('store_price_cache').select('oracle_id, fetched_at').in('oracle_id', [...names.keys()])
  const newest = new Map<string, string>()
  for (const c of (cached ?? []) as { oracle_id: string; fetched_at: string }[]) {
    if (!newest.has(c.oracle_id) || c.fetched_at > newest.get(c.oracle_id)!) newest.set(c.oracle_id, c.fetched_at)
  }
  const todo = [...names.keys()].sort((a, b) => (newest.get(a) ?? '').localeCompare(newest.get(b) ?? '')).slice(0, BATCH_SIZE)

  const { data: run } = await db.from('price_refresh_runs').insert({ trigger, cards_tried: todo.length }).select('id').single()
  const byName = new Map(todo.map((id) => [names.get(id)!, id]))
  const batch = await fetchBatch(todo.map((id) => names.get(id)!), opts.fetcher ?? fetchListings, opts.wait, opts.intervalMs)

  let ok = 0
  for (const r of batch.results) {
    const oracleId = byName.get(r.name)!
    if (r.listings.length === 0) {
      ok += 1
      continue
    }
    const storeIds = new Map<string, number>()
    for (const l of r.listings) {
      const key = l.storeName.toLowerCase()
      if (storeIds.has(key)) continue
      const { data: found } = await db.from('nz_stores').select('id').ilike('name', l.storeName).limit(1)
      let id = found?.[0]?.id as number | undefined
      if (!id) {
        const { data: ins } = await db.from('nz_stores').insert({ name: l.storeName }).select('id').single()
        id = ins?.id
      }
      if (id) storeIds.set(key, id)
    }
    const rows = r.listings
      .filter((l) => storeIds.has(l.storeName.toLowerCase()))
      .map((l) => ({
        oracle_id: oracleId,
        store_id: storeIds.get(l.storeName.toLowerCase()),
        finish: l.finish,
        price_nzd_cents: l.priceCents,
        in_stock: l.inStock,
        listing_url: l.url,
        fetched_at: new Date(now).toISOString(),
      }))
    await db.from('store_price_cache').delete().eq('oracle_id', oracleId)
    const { error } = await db.from('store_price_cache').insert(rows)
    if (!error) ok += 1
  }

  const failed = batch.failed.length + (batch.results.length - ok)
  if (run?.id) {
    await db.from('price_refresh_runs').update({
      finished_at: new Date().toISOString(),
      cards_ok: ok,
      cards_failed: failed,
      error_summary: batch.stopReason ?? null,
    }).eq('id', run.id)
  }
  return { ran: true, tried: todo.length, ok, failed, stoppedEarly: batch.stoppedEarly, stopReason: batch.stopReason }
}
