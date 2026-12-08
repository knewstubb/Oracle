# Report: page-speed first batch
Role: Developer
Status: DONE
Task as received: Implement the approved first batch in docs/oracle/proposals/page-speed.md (region sin1, local sign-in checks, collection value fix, deck side requests in parallel). No "last-known data" change.

## Summary for the owner
Pages should load noticeably faster once this is deployed: the server moves to Singapore next to the data, sign-in is checked on the server instead of asking Singapore each time, the collection value total no longer does ~50 trips one after another, and a deck's side panels start loading at the same time as the deck. Prices, owned counts and deck edits refresh the same way as before. Nothing is deployed or pushed yet.

## Changed files
- vercel.json — functions run in sin1 (Singapore); crons unchanged
- src/lib/auth.ts — sign-in check uses getClaims (token signature and expiry verified locally; expired tokens refreshed first; falls back to Supabase check if the project uses a shared-secret key) [Confirmed: node_modules/@supabase/auth-js GoTrueClient.getClaims]
- src/middleware.ts — same getClaims check; unavailable/signed-out handling unchanged
- src/app/api/collection/value/route.ts — copies read in fixed id order, pages fetched in parallel after a count, price lookups run in parallel; same totals logic
- src/app/decks/[id]/page.tsx — prefetches legality, health, wishlist, combos, picklist, strategy in parallel with the deck (same cache keys and freshness windows, so edits still refresh through existing invalidation)
- src/hooks/useDeckHealth.ts, src/hooks/useWishlist.ts — export shared query options for the prefetch
- src/lib/auth.test.ts, src/middleware.test.ts, src/app/api/collection/value/route.test.ts — updated for getClaims; new multi-page/ordering test

## New decisions made (need owner confirmation)
- none

## Assumptions
- Prefetching all six side queries on every deck view (not just the active tab) is acceptable; they were all already loaded on the Cards view.

## Challenges to locked decisions
- none

## Open questions
- Brad: confirm in Vercel that the project's function region is not overridden in Settings > Functions (vercel.json normally wins). Supabase JWT signing keys: if the project still uses the legacy shared secret, sign-in checks stay a network call (still correct, just no speedup); enabling asymmetric signing keys in Supabase auth settings gets the full gain.

## Verification
- npx tsc --noEmit — clean
- vitest (auth, middleware, collection API, decks page, hooks; .worktrees excluded) — all pass
- Before/after timings: not measured; they need the deployed region and live data (see proposal baselines). Re-measure after deploy.
