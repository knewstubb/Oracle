// Talks to mtgsingles.co.nz (with browser-fetcher.ts). The shop's owner gave permission on the condition we do not spam.
// Live fetching is OFF unless WISHLIST_PRICE_FETCH_ENABLED=true. Never faster than one search per MIN_INTERVAL_MS.

export const USER_AGENT = 'OracleApp (personal collection tool; contact via the owner)'
export const MIN_INTERVAL_MS = 1100
export const BROWSER_INTERVAL_MS = 2000

export interface Listing {
  storeName: string
  priceCents: number
  inStock: boolean
  finish: 'nonfoil' | 'foil' | 'etched' | null
  url: string | null
}

export type FetchOutcome =
  | { ok: true; listings: Listing[] }
  | { ok: false; reason: 'disabled' | 'rate_limited' | 'blocked' | 'error'; stop: boolean }

export function isFetchEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.WISHLIST_PRICE_FETCH_ENABLED === 'true'
}

// The site's own search service. Direct calls get a Cloudflare 403 until the shop allow-lists us (2026-12-01), so the
// working route today is the browser fetcher (browser-fetcher.ts), which loads the shop's normal search page.
export const MTGSINGLES_DEFAULT_SEARCH_URL = 'https://api.mtgsingles.co.nz/MtgSingle'
export function buildSearchUrl(cardName: string, env: Record<string, string | undefined> = process.env): string | null {
  const base = env.MTGSINGLES_SEARCH_URL || MTGSINGLES_DEFAULT_SEARCH_URL
  return `${base}${base.includes('?') ? '&' : '?'}query=${encodeURIComponent(cardName)}&isSinglesOnly=true`
}

const priceOf = (v: unknown): number => (typeof v === 'number' ? v : /\d/.test(String(v ?? '')) ? Number(String(v).replace(/[^0-9.]/g, '')) : NaN)
// "NZ/CardMerchantNelson" -> "Card Merchant Nelson"
const storeLabel = (raw: string) => raw.replace(/^[A-Z]{2}\//, '').replace(/([a-z])([A-Z])/g, '$1 $2').trim()
const norm = (t: string) => t.toLowerCase().replace(/\s*\(.*?\)\s*/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()

/**
 * Reads the shop's search answer (verified 2026-12-02): an array of
 * { store: "NZ/Name", title, price: "$2.40", features: ["Foil"], availableQty, url }.
 * Defensive: skips anything that does not look right. When cardName is given, only listings of that card count.
 */
export function parseListings(json: unknown, cardName?: string): Listing[] {
  const arr = Array.isArray(json)
    ? json
    : Array.isArray((json as { results?: unknown })?.results)
      ? (json as { results: unknown[] }).results
      : Array.isArray((json as { listings?: unknown })?.listings)
        ? (json as { listings: unknown[] }).listings
        : Array.isArray((json as { data?: unknown })?.data)
          ? (json as { data: unknown[] }).data
          : []
  const wanted = cardName ? norm(cardName) : null
  const out: Listing[] = []
  for (const e of arr as Record<string, unknown>[]) {
    if (!e || typeof e !== 'object') continue
    const rawStore = String(e.store ?? e.storeName ?? e.vendor ?? '').trim()
    if (/^[A-Z]{2}\//.test(rawStore) && !rawStore.startsWith('NZ/')) continue
    const store = storeLabel(rawStore)
    const price = priceOf(e.price)
    if (!store || !Number.isFinite(price) || price < 0) continue
    if (wanted && typeof e.title === 'string' && norm(e.title) !== wanted && !norm(e.title).startsWith(wanted + ' ')) continue
    const features = Array.isArray(e.features) ? (e.features as unknown[]).map((x) => String(x).toLowerCase()) : []
    const f = String(e.finish ?? '').toLowerCase()
    const finish: Listing['finish'] = features.includes('etched') || f === 'etched' ? 'etched'
      : features.includes('foil') || f === 'foil' ? 'foil'
      : f === 'nonfoil' || f === 'normal' || features.length === 0 ? 'nonfoil' : null
    out.push({
      storeName: store,
      priceCents: Math.round(price * 100),
      inStock: e.inStock === undefined ? (e.availableQty == null ? true : Number(e.availableQty) > 0) : Boolean(e.inStock),
      finish,
      url: typeof e.url === 'string' ? e.url : null,
    })
  }
  return out
}

export type Fetcher = (cardName: string) => Promise<FetchOutcome>

export async function fetchListings(cardName: string, fetchImpl: typeof fetch = fetch, env: Record<string, string | undefined> = process.env): Promise<FetchOutcome> {
  if (!isFetchEnabled(env)) return { ok: false, reason: 'disabled', stop: true }
  const url = buildSearchUrl(cardName, env)
  if (!url) return { ok: false, reason: 'disabled', stop: true }
  try {
    const res = await fetchImpl(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } })
    if (res.status === 429) return { ok: false, reason: 'rate_limited', stop: true }
    if (res.status === 403) return { ok: false, reason: 'blocked', stop: true }
    if (!res.ok) return { ok: false, reason: 'error', stop: false }
    return { ok: true, listings: parseListings(await res.json(), cardName) }
  } catch {
    return { ok: false, reason: 'error', stop: false }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export interface BatchResult {
  results: { name: string; listings: Listing[] }[]
  failed: string[]
  stoppedEarly: boolean
  stopReason?: string
}

/** One card at a time, never faster than MIN_INTERVAL_MS, stops on 429/403. */
export async function fetchBatch(names: string[], fetcher: Fetcher = fetchListings, wait: (ms: number) => Promise<unknown> = sleep, intervalMs: number = MIN_INTERVAL_MS): Promise<BatchResult> {
  const results: BatchResult['results'] = []
  const failed: string[] = []
  let streak = 0
  for (let i = 0; i < names.length; i++) {
    if (i > 0) await wait(Math.max(intervalMs, MIN_INTERVAL_MS))
    const r = await fetcher(names[i])
    if (r.ok) { streak = 0; results.push({ name: names[i], listings: r.listings }) }
    else {
      failed.push(names[i])
      // Never hammer a failing shop: three failures in a row end the run.
      if (++streak >= 3) return { results, failed: [...failed, ...names.slice(i + 1)], stoppedEarly: true, stopReason: 'repeated_errors' }
      if (r.stop) return { results, failed: [...failed, ...names.slice(i + 1)], stoppedEarly: true, stopReason: r.reason }
    }
  }
  return { results, failed, stoppedEarly: false }
}
