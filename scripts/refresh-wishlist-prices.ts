// Refreshes wishlist prices from mtgsingles.co.nz using a plain headless browser. Run on the owner's computer:
//   npm run wishlist:prices
// One search every 2 seconds, up to 40 cards per run, stops at the first block. Needs .env.local (Supabase keys).
import * as dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })
import { createClient } from '@supabase/supabase-js'
import { createBrowserFetcher } from '../src/lib/wishlist/browser-fetcher'
import { BROWSER_INTERVAL_MS } from '../src/lib/wishlist/fetcher'
import { runPriceRefresh } from '../src/lib/wishlist/refresh'

async function main() {
  process.env.WISHLIST_PRICE_FETCH_ENABLED = 'true'
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
  const browser = await createBrowserFetcher()
  try {
    const result = await runPriceRefresh(admin, 'schedule', { fetcher: browser.fetch, intervalMs: BROWSER_INTERVAL_MS })
    console.log(JSON.stringify(result))
  } finally {
    await browser.close()
  }
}
main().catch((e) => { console.error(e); process.exit(1) })
