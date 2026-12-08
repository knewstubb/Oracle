# Report: page-speed-investigation
Role: Developer
Status: DONE
Task as received: Brad (non-developer, sole owner) asked: "Is there a way to speed up page loading times. They still feel slow. Is there more caching possible?" Investigate and report; do NOT change app code yet. Measure where time goes on the main pages (Decks list, a deck page, Cards/Collection, Binders, Wishlist, card-details overlay) on the production-like build (next build + start if feasible) and in dev, desktop and phone. Look at: Supabase query count/size/waterfalls and missing indexes (read-only; use get_advisors / execute_sql SELECT only), server vs client fetching, Next.js caching options (revalidate, unstable_cache, route/data cache, static shells, streaming/Suspense, loading.tsx), client-side caching (SWR/React Query style, prefetch on nav links), image sizing/CDN/caching headers, bundle size, Vercel region vs Supabase region, and the iPhone home-screen app behaviour. Rank findings by impact vs effort and risk (esp. stale data: prices, owned counts, deck edits must stay correct after edits). Write a short plain-English proposal in docs/oracle/proposals/page-speed.md with a recommended first batch of changes and what each costs/risks, plus a report in docs/oracle/reports/. Rules: work in main checkout on branch main, commit only your docs by explicit path, do NOT push, no PR, no DB migrations or writes, don't touch .agents/tasks or .worktrees. End with a short handoff summary.

## Summary for the owner
Pages are slow because the app's server is in Washington DC while the data is in Singapore, and each request makes 4–6 back-to-back trips between them. Moving the server to Singapore, checking sign-in once instead of several times, and fixing the 20–30 s collection value total should get most pages to 1–2 s. Two decisions are needed: approve the server move, and (later) whether showing last-known data for a moment on phone launch is acceptable.

## Changed files
- docs/oracle/proposals/page-speed.md — owner-facing proposal and ranked first batch
- docs/oracle/reports/2026-12-09-developer-page-speed-investigation.md — this report

No app code, config or database changed.

## How it was measured
- Production build made with `next build` in a temp copy (`/tmp/oracle-speed`, own `node_modules` clone so the running dev server on :3000 was untouched), served with `next start -p 3100`. Build: 18 s.
- Session cookie captured from the dev server's local auto-login, reused against :3100, :3000 and the live site `https://oracle-alpha-two.vercel.app` (read-only GET page visits).
- Playwright (Chromium), desktop 1440×900 and `devices['iPhone 14']` (also with 80 ms / 10 Mbps throttling). Per page: navigation timing, every `/api/*` request (start, duration, size), all bytes by type. Polling endpoints (change-marker, app-version) excluded.
- Deck used: "Drake Expectations" (id 791847509, 101 cards).

## Findings (ranked by impact ÷ effort; all [Confirmed] unless marked)

### F1 — Server region mismatch (biggest)
- Live responses carry `x-vercel-id: syd1::iad1::…` → functions execute in **iad1 (Washington DC)**. No `regions` in `vercel.json`. [Confirmed: curl header, vercel.json]
- Supabase project `udocxsyzzvrceiuupprj` is **ap-southeast-1 (Singapore)**. [Confirmed: get_project]
- iad1↔Singapore RTT is ~230 ms [Approximate, public latency tables]. Same code run locally (NZ, ~250–350 ms per Supabase call, measured) is 2–3× faster than live.
- Fix: set function region to `sin1` (`vercel.json` `"regions": ["sin1"]` or Project Settings → Functions). Supabase hops become ~1–5 ms. NZ→sin1 replaces NZ→iad1 for the browser hop.

### F2 — Repeated sign-in round trips per request
- `src/middleware.ts` calls `supabase.auth.getUser()` (network call to Supabase Auth) on **every** page and `/api/*` request.
- Routes then call `requireAuth()` → `getAuthUser()` → `getUser()` again [Confirmed: src/lib/auth.ts]. Connector routes (`guardRoute`) call `getAuthUser()` twice more plus `getSession()` [Confirmed: src/lib/connector/cookie-guard.ts:41-54].
- Measured from NZ: `getUser` 242–254 ms warm; tiny REST read 300–367 ms. A response holding nothing (`/api/connector/pending/count`, `/health-settings`, `/wishlist/stores`) takes 0.7–2 s locally and 1.1–2.9 s live.
- The project signs tokens with **ES256** (JWKS published) → `supabase.auth.getClaims()` verifies locally after one cached JWKS fetch. Suggest: middleware keeps refreshing the session but uses `getClaims()`; `requireAuth` uses `getClaims()`; connector guard reuses one user lookup.
- Trade-off: a revoked session remains valid until access-token expiry (default 1 h). Acceptable single-user; revisit for multi-user (D-not-yet).

### F3 — `/api/collection/value` takes 15 s (local) / 20–32 s (live)
- Reads `user_copies` in 1,000-row pages, and for each page looks up `ref_printings` prices in **sequential** chunks of 100 ids → ≈ 50 sequential round trips for 4,559 copies. [Confirmed: src/app/api/collection/value/route.ts]
- Correctness bug: the paged read has **no `.order()`**, so `range()` pages are not stable — copies can be skipped or double-counted.
- Fix options: (a) one SQL function / view doing the join and sums (needs Architect + migration, ~50 ms); (b) no migration: add `.order('id')`, fetch pages and price chunks with `Promise.all` (a few seconds live before F1, < 1 s after).
- This request does not block the grid, but it fills the header total and holds a function for 20–30 s.

### F4 — Deck page waterfall
- `/api/decks/:id` and `/card-statuses` start at ~0.4 s; the other 11 requests (strategy-window, legality, health, health-settings, picklist, combos, wishlist, moved-slots, commanders/eligible ×3) only start when the deck response arrives (~2 s local, ~4–7 s live). [Confirmed: measured start times]
- Fix: prefetch those queries at page level in parallel with the deck (they only need `deckId`), as already done for card-statuses. Also consider merging the three `commanders/eligible?role=…` calls.
- Decks list has the same 2-step pattern (`/api/decks` then `/api/decks/details`) — intentional (fast tiles first); cheaper after F1/F2.

### F5 — Client cache & iPhone home-screen app
- React Query already: `staleTime` 5 min, `gcTime` 1 h, no refetch on focus [Confirmed: src/components/providers.tsx]. In-memory only — no persistence, no service worker (`public/sw.js` absent). iOS frequently discards standalone apps, so each launch is a cold load with skeletons.
- `useRefreshOnTabReturn` invalidates **all** queries on every visibility/focus return (max once per 5 s). Cached data remains visible during refetch, so it costs network, not blank screens.
- Option: `@tanstack/react-query-persist-client` with IndexedDB/localStorage (persist decks, deck detail, collection pages; exclude prices/value if preferred). Risk: stale counts shown briefly. Owner decision required.

### F6 — Next.js server caching / streaming
- All main pages are `'use client'` and static shells (`○` in build output); all data comes from `/api/*` via React Query. `loading.tsx` exists for root, collection and deck. [Confirmed: build output, page files]
- `unstable_cache`/`revalidate` for per-user data: low gain after F1–F2 and high stale-data risk (prices, owned counts, deck edits). Not recommended now. Candidate later: per-user-independent reference data (commanders eligible, legality reference, ref_cards lookups) with tag invalidation.
- Moving to Server Components + streaming would save one browser→server hop per page but is a large rewrite; not recommended.

### F7 — Database
- Tables are small (user_copies 4.6k, user_cards 2.9k, deck_cards 1.9k; ref_printings 120k). App queries in `pg_stat_statements` mostly < 60 ms mean; slowest app RPCs (bulk assignment writes) 0.4–0.65 s mean. [Confirmed: execute_sql SELECT]
- Advisors: 34 unindexed foreign keys (all on small/side tables, INFO), 89 `auth_rls_initplan` WARN (only affects queries made with the user-scoped client; most API routes use the admin client), 49 unused indexes. None explain the slowness. Optional tidy-up later via Architect.

### F8 — Assets
- First-load JS ~520–590 KB compressed; largest chunk 375 KB raw / 98 KB gz; cached `immutable` after first visit. Low priority.
- `mana-font@latest` and `keyrune@latest` from jsdelivr, render-blocking CSS, 7-day cache, unpinned version (a breaking upstream release would hit the app without a deploy). Suggest self-host and pin.
- Desktop deck page: `useDeckHoverPreload` downloads 93 `large` images (12.9 MB) on open; Scryfall images cache 1 year so this is mostly first visit. Collection grid uses `normal` (488 px) shown at 173 px — `small` is too small for retina; minor.
- Card details overlay opens in 0.03–0.12 s (reuses deck data). [Confirmed: measured]

## Measurements

Live site, desktop, cold (time when the last data request finished):

| Page | Main data done | All data done | Slowest request |
|---|---|---|---|
| Decks | 6.4 s (warm 2.8 s) | 15.7 s (warm 6.2 s) | /api/decks/details 9.3 s |
| Deck | 5.7 s (warm 4.4 s) | 14.1 s (warm 10.3 s) | /picklist 7.0 s |
| Collection | 4.4 s (grid) | 32.4 s | /collection/value 31.7 s |
| Binder (Black Binder) | 5.8–8.9 s | 23.6 s | /collection/value 22.6 s |
| Wishlist | 4.9 s | 4.9 s | /wishlist 4.0 s |

Live site, iPhone 14 emulation: Decks 5.8 s, Deck 7.1 s, Collection 22.4 s (value), Wishlist 2.8 s; throttled 4G was within noise of unthrottled (payloads are small; latency dominates).

Same build run locally (:3100, NZ→Singapore direct), desktop: Decks 3.5 s, Deck 4.5 s, Collection 15.5 s (value), Wishlist 3.2 s. Phone: Decks 3.3 s, Deck 3.5 s, Collection 15.6 s, Wishlist 3.6 s.

Dev server (:3000), desktop: Decks 4.1 s, Deck 5.1 s, Collection 15.4 s, Wishlist 3.6 s (dev adds ~0.1–0.2 s per page and ~2× JS).

Per-hop (from NZ, warm): Supabase `getUser` ~245 ms; tiny REST read ~300–370 ms; live `/api/app-version` (no Supabase) ~300 ms.

## New decisions made (need owner confirmation)
- None made. Proposed: move Vercel functions to sin1; accept up-to-1-hour sign-out lag across devices (F2); later, whether to show persisted data briefly on launch (F5).

## Assumptions
- Live latency numbers are from one NZ location at one time; variance between runs was ±30–50 %.
- Post-fix estimates (1–2 s pages) are [Approximate], derived from hop counts × measured/typical RTTs, not measured.
- Vercel plan allows choosing a single function region (true for all current plans) [Approximate].

## Challenges to locked decisions
- none

## Open questions
- Is the Vercel project on Hobby or Pro? (Only matters if we later want multiple regions.)
- F3 option (a) needs an Architect contract + migration; option (b) is migration-free. Gene to choose.

## Verification
- `npx next build` (temp copy) — success, 18 s
- Playwright timing runs against :3100, :3000 and live — results above (raw JSON kept in /tmp/oracle-speed/m, not committed)
- `curl -I https://oracle-alpha-two.vercel.app/api/app-version` — `x-vercel-id: syd1::iad1::…`
- Supabase `get_project` — region ap-southeast-1; `get_advisors(performance)`; `execute_sql` SELECTs on `pg_stat_statements`, `pg_stat_user_tables` — read-only
- `curl …/auth/v1/.well-known/jwks.json` — ES256 key present
