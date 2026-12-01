// Pure price logic for the wishlist (spec: docs/oracle/specs/wishlist.md). Reads cached rows only.

export interface PriceRow {
  oracle_id: string
  store_id: number
  price_nzd_cents: number
  in_stock: boolean
  finish: string | null
  printing_id: string | null
  listing_url: string | null
  fetched_at: string
}

export interface WishlistWant {
  oracle_id: string
  quantity: number
  finish: string | null
  printing_id: string | null
}

export interface PickedPrice {
  state: 'auckland' | 'elsewhere' | 'none'
  cents: number | null
  storeId: number | null
  listingUrl: string | null
  /** An Auckland shop has it, but a cheaper in-stock listing exists elsewhere. */
  cheaperElsewhereCents: number | null
  fetchedAt: string | null
}

export type Freshness = 'fresh' | 'dated' | 'stale' | 'none'

const HOUR = 3_600_000

export function freshness(fetchedAt: string | null, now = Date.now()): Freshness {
  if (!fetchedAt) return 'none'
  const age = now - new Date(fetchedAt).getTime()
  if (age < 24 * HOUR) return 'fresh'
  if (age < 72 * HOUR) return 'dated'
  return 'stale'
}

function matches(row: PriceRow, want: WishlistWant): boolean {
  if (row.oracle_id !== want.oracle_id || !row.in_stock) return false
  if (want.finish && row.finish && row.finish !== want.finish) return false
  if (want.printing_id && row.printing_id && row.printing_id !== want.printing_id) return false
  return true
}

/** Cheapest in-stock Auckland listing; otherwise cheapest elsewhere; otherwise none. */
export function pickPrice(want: WishlistWant, rows: PriceRow[], aucklandIds: ReadonlySet<number>): PickedPrice {
  const ok = rows.filter((r) => matches(r, want))
  const none: PickedPrice = { state: 'none', cents: null, storeId: null, listingUrl: null, cheaperElsewhereCents: null, fetchedAt: null }
  if (ok.length === 0) return none
  const cheapest = (list: PriceRow[]) => list.reduce((a, b) => (b.price_nzd_cents < a.price_nzd_cents ? b : a))
  const latest = ok.reduce((a, r) => (r.fetched_at > a ? r.fetched_at : a), ok[0].fetched_at)
  const auck = ok.filter((r) => aucklandIds.has(r.store_id))
  const overall = cheapest(ok)
  if (auck.length > 0) {
    const a = cheapest(auck)
    return {
      state: 'auckland',
      cents: a.price_nzd_cents,
      storeId: a.store_id,
      listingUrl: a.listing_url,
      cheaperElsewhereCents: overall.price_nzd_cents < a.price_nzd_cents ? overall.price_nzd_cents : null,
      fetchedAt: latest,
    }
  }
  return { state: 'elsewhere', cents: overall.price_nzd_cents, storeId: overall.store_id, listingUrl: overall.listing_url, cheaperElsewhereCents: null, fetchedAt: latest }
}

export interface WishlistTotal {
  cents: number
  pricedCount: number
  unpricedCount: number
}

/** A minimum: cards with no price are left out and counted. */
export function totalOf(items: { quantity: number; price: PickedPrice }[]): WishlistTotal {
  let cents = 0
  let pricedCount = 0
  let unpricedCount = 0
  for (const i of items) {
    if (i.price.cents == null) unpricedCount += 1
    else {
      cents += i.price.cents * i.quantity
      pricedCount += 1
    }
  }
  return { cents, pricedCount, unpricedCount }
}

export function formatNzd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`
}
