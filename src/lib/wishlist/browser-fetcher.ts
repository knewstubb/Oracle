// Fetches prices by opening the shop's normal search page in a plain, honest headless Chromium (no stealth tricks,
// no challenge solving). Runs only on the owner's computer (scripts/refresh-wishlist-prices.ts); serverless hosting
// cannot run a browser. One search at a time; the caller spaces them (BROWSER_INTERVAL_MS).
import { parseListings, type FetchOutcome, type Fetcher } from './fetcher'

export interface BrowserFetcher {
  fetch: Fetcher
  close: () => Promise<void>
}

const SITE = 'https://mtgsingles.co.nz'

export async function createBrowserFetcher(opts: { executablePath?: string } = {}): Promise<BrowserFetcher> {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({ headless: true, executablePath: opts.executablePath || process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined })
  const context = await browser.newContext()
  // Skip pictures, fonts and the home page carousels: fewer requests to the shop, same search answer.
  await context.route('**/*', (route) => {
    const req = route.request()
    const type = req.resourceType()
    if (type === 'image' || type === 'font' || type === 'media') return route.abort()
    if (req.url().includes('/MtgSingle/Carousel')) return route.abort()
    return route.continue()
  })
  const page = await context.newPage()

  const fetchOne = async (cardName: string): Promise<FetchOutcome> => {
    try {
      const answer = page.waitForResponse((r) => r.url().includes('api.mtgsingles.co.nz/MtgSingle?') && !r.url().includes('Carousel'), { timeout: 30_000 })
      const nav = await page.goto(`${SITE}/card/${encodeURIComponent(cardName)}?isExactMatch=true`, { waitUntil: 'domcontentloaded', timeout: 30_000 })
      if (nav && (nav.status() === 429)) return { ok: false, reason: 'rate_limited', stop: true }
      if (nav && nav.status() === 403) return { ok: false, reason: 'blocked', stop: true }
      const res = await answer
      if (res.status() === 429) return { ok: false, reason: 'rate_limited', stop: true }
      if (res.status() === 403) return { ok: false, reason: 'blocked', stop: true }
      if (!res.ok()) return { ok: false, reason: 'error', stop: false }
      return { ok: true, listings: parseListings(await res.json(), cardName) }
    } catch {
      // A challenge or block page means stop, not retry.
      const title = await page.title().catch(() => '')
      if (/just a moment|attention required|access denied|blocked/i.test(title)) return { ok: false, reason: 'blocked', stop: true }
      return { ok: false, reason: 'error', stop: false }
    }
  }
  return { fetch: fetchOne, close: () => browser.close() }
}
