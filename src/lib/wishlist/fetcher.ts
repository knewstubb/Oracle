// The ONLY code that talks to mtgsingles.co.nz. Live fetching is OFF unless WISHLIST_PRICE_FETCH_ENABLED=true,
// which must stay off until the owner has the shop's permission and the endpoint below has been verified.

export const USER_AGENT = 'OracleApp (personal collection tool; contact via the owner)'
export const MIN_INTERVAL_MS = 1100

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

// The site's own search service (found in its public page script). As of 2026-12-01 it answers our identified
// requests with a Cloudflare 403, so live fetching needs the shop to allow-list us; the response shape is unverified.
export const MTGSINGLES_DEFAULT_SEARCH_URL = 'https://api.mtgsingles.co.nz/MtgSingle'
export function buildSearchUrl(cardName: string, env: Record<string, string | undefined> = process.env): string | null {
  const base = env.MTGSINGLES_SEARCH_URL || MTGSINGLES_DEFAULT_SEARCH_URL
  return `${base}${base.includes('?') ? '&' : '?'}query=${encodeURIComponent(cardName)}&isSinglesOnly=true`
}

/** Defensive: accepts an array (or {results|listings|data: []}) and skips any entry that does not look right. */
export function parseListings(json: unknown): Listing[] {
  const arr = Array.isArray(json)
    ? json
    : Array.isArray((json as { results?: unknown })?.results)
      ? (json as { results: unknown[] }).results
      : Array.isArray((json as { listings?: unknown })?.listings)
        ? (json as { listings: unknown[] }).listings
        : Array.isArray((json as { data?: unknown })?.data)
          ? (json as { data: unknown[] }).data
          : []
  const out: Listing[] = []
  for (const e of arr as Record<string, unknown>[]) {
    if (!e || typeof e !== 'object') continue
    const store = String(e.store ?? e.storeName ?? e.vendor ?? '').trim()
    const price = Number(e.price)
    if (!store || !Number.isFinite(price) || price < 0) continue
    const f = String(e.finish ?? '').toLowerCase()
    out.push({
      storeName: store,
      priceCents: Math.round(price * 100),
      inStock: e.inStock === undefined ? (Number(e.stock ?? 1) > 0) : Boolean(e.inStock),
      finish: f === 'foil' ? 'foil' : f === 'etched' ? 'etched' : f === 'nonfoil' || f === 'normal' ? 'nonfoil' : null,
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
    return { ok: true, listings: parseListings(await res.json()) }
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
export async function fetchBatch(names: string[], fetcher: Fetcher = fetchListings, wait: (ms: number) => Promise<unknown> = sleep): Promise<BatchResult> {
  const results: BatchResult['results'] = []
  const failed: string[] = []
  for (let i = 0; i < names.length; i++) {
    if (i > 0) await wait(MIN_INTERVAL_MS)
    const r = await fetcher(names[i])
    if (r.ok) results.push({ name: names[i], listings: r.listings })
    else {
      failed.push(names[i])
      if (r.stop) return { results, failed: [...failed, ...names.slice(i + 1)], stoppedEarly: true, stopReason: r.reason }
    }
  }
  return { results, failed, stoppedEarly: false }
}
