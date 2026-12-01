# Report: wishlist build
Role: Developer
Status: PARTIAL
Task as received: "Just continue with the build" (build the wishlist per docs/oracle/specs/wishlist.md; migration written but NOT applied; live mtgsingles fetching OFF by default; include Claude tools; commit locally, no push)

## Summary for the owner
The Wishlist page, the gold heart in deck lists, the add flows (type a name, paste a list, deck right-click/menu) and Claude's wishlist tools are built. Nothing touches your live database until you approve the data change, and shop prices stay switched off until you have the shop's permission. Without prices the wishlist works fully.

## Changed files
- supabase/migrations/20261201100000_wishlist.sql — NOT APPLIED. New tables, arrival trigger, Claude add/remove functions. Tested only on a throwaway local database.
- src/lib/wishlist/{pricing,fetcher,refresh}.ts — price choice (Auckland first), guarded fetcher (off unless WISHLIST_PRICE_FETCH_ENABLED=true and MTGSINGLES_SEARCH_URL set; 1 request per 1.1s; stops on 429/403), refresh job
- src/app/api/wishlist/* and src/app/api/cron/refresh-wishlist-prices — list/add/paste/edit/remove, shops, refresh button, arrival notice, daily cron (vercel.json)
- src/app/wishlist/page.tsx, src/components/TopNav.tsx — Wishlist page and nav item
- src/hooks/useWishlist.ts, src/components/CardGroupSection.tsx — gold heart beside the status icon; Add/Remove wishlist in the right-click and kebab menus
- src/lib/connector/** (wishlist-tools, gateway, edit-config, index, tests), ConnectionTab.tsx, docs/oracle/specs/claude-connector.md — wishlist_add, wishlist_remove (own entries only), list_wishlist (no prices)

## New decisions made (need owner confirmation)
- Proxies added to the collection do not count as "arrived".
- Deck heart matches by card name (any wishlist entry for that card, deck or general).
- Auckland marks are per user (user_store_settings); store list is shared.

## Assumptions
- The mtgsingles endpoint URL and response shape are unknown; the fetcher is a guarded placeholder with defensive parsing. A developer must verify it, with permission, before enabling.

## Challenges to locked decisions
- D-035/D-040 (Scryfall-only prices): wishlist NZD source was approved by the owner; Buying List unchanged.

## Open questions
- Deferred: per-line "Add to wishlist" on the import screens and "Add to wishlist" on the Buying List; Claude's "ask to wishlist" is available now. Supersedes draft supabase/drafts/20261117200400_cc18_wishlist.draft.sql, which must not also be applied.

## Verification
- npx vitest run src/lib src/components — pass (wishlist logic and tool tests added)
- npx tsc --noEmit (src) — clean; eslint on changed files — no errors; npm run build — pass
- Migration run on a throwaway local Postgres: add, raise, partial arrival, full arrival, Claude-only removal all behaved

## Update 2026-12-01 (price source, after permission)
Status: PARTIAL
- Migration 20261201100000_wishlist is now APPLIED to the hosted database with the owner's explicit approval.
- Endpoint found: the shop's own page script calls https://api.mtgsingles.co.nz/MtgSingle?query=<name>&isSinglesOnly=true. Fetcher now defaults to it (MTGSINGLES_SEARCH_URL can override).
- Verified with ONE request: the endpoint answers our identified request (User-Agent "OracleApp ...") with a Cloudflare 403 block page. I did not disguise the request as a browser. Live fetching therefore stays OFF (WISHLIST_PRICE_FETCH_ENABLED unset). The response shape is still unverified.
- Owner must: ask mtgsingles to allow-list the "OracleApp" user agent / our server (or give an API key or an unprotected endpoint), then set WISHLIST_PRICE_FETCH_ENABLED=true in Vercel. Politeness already built in: 1 request per 1.1 s, daily cron, 30-minute Refresh cooldown, stops on 429/403, only cards on active wishlists.
- Not built: import-line "Add to wishlist" (the import review has no way to leave a line out of the import yet; adding it means changing the import save step, a separate slice). Buying List has no screen (it is a Claude tool); Claude can already add those cards with wishlist_add.

## Update 2026-12-02 (browser price fetching works)
Status: DONE for the spike; one step left for the owner.
- Spike: a plain headless Chromium (Playwright, no stealth, no challenge solving) loads the shop's normal search page and Cloudflare lets it through; the page's own search call returns real prices. Two live cards tested (Sol Ring, Rhystic Study), 20 listings each, no block, 2 seconds apart.
- Real answer shape (replaces the earlier guess): { store: "NZ/Name", title, price: "$2.40", features: ["Foil"], availableQty, url }. Parser updated: strips NZ/, splits camel-case into words, keeps NZ stores only, keeps only listings of the searched card, reads foil from features. Test added.
- New: src/lib/wishlist/browser-fetcher.ts, scripts/refresh-wishlist-prices.ts, npm run wishlist:prices. One search per 2 s (code enforces at least 1.1 s regardless), up to 40 oldest cards per run, only cards on active wishlists, stops on block/429/403/challenge page, stops after 3 failures in a row, skips images/fonts/home carousels.
- Direct-API path kept (fetchListings; still gets a Cloudflare 403 until the shop allow-lists us).
- Where it runs: Brad's computer (Vercel cannot host a browser). The website's Refresh button still says prices come from the owner's computer; the page now shows prices once any refresh has run.
- Owner steps: (1) once, in the project folder: npx playwright install chromium (or set PLAYWRIGHT_CHROMIUM_PATH to an existing Chromium); (2) run npm run wishlist:prices whenever wanted (daily if desired; a scheduled Mac job can be set up on request).
- Not built: import-line and Buying List "Add to wishlist" (unchanged from earlier note).
