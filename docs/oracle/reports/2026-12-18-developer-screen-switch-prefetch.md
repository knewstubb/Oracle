# Report: screen-switch-prefetch
Role: Developer
Status: DONE
Task as received: Brad says: "Can we cache more. Switchig between screens is still really slow". Investigate actual navigation latency/cause in Oracle and improve it safely. Focus on screen-to-screen transitions (Decks list, Collection, Wishlist, deck page, Binders/storage), not generic 'cache everything'. The app already has React Query defaults (5 min staleTime, 1 hour gcTime), Collection caches, deck tile prefetch, prior page-speed batches. Measure or profile baseline if feasible (desktop and phone-width production-like local build); identify whether delays are route server loads, repeated refetches, uncached queries, or rendering. Then implement the best bounded improvement if clearly safe, e.g. route/data prefetch on navigation intent and reuse of existing query cache. Do NOT simply extend freshness for user-owned data; edits/owned counts/prices must refresh through current invalidation behavior. Do NOT add server cache for user-specific data or weaken auth. Do not change the already-approved phone saved-data semantics. Add focused tests and measure before/after if feasible. If measurement points to a different root cause requiring broad or behavior-changing work, provide a concrete brief proposal and stop rather than guessing. Preserve all unrelated changes; status is clean except untracked .agents/tasks/oracle_app-combos-aunie-ool-2026-12-02/, leave untouched. No DB writes/migrations, no push, no PR. Commit only task changes. Report diagnosis, what got faster and how verified, limitations.

## Summary for the owner
Switching screens was slow because each screen only started asking for its cards when you arrived, and the first answer takes 1 to 2 seconds. Now, a few seconds after the app opens, it quietly loads Collection, Decks and Wishlist in the background, and it also starts loading a screen (or a binder) the moment you point at, tab to or press its link. So the first visit to Collection or Wishlist usually shows straight away instead of after 1 to 3 seconds. Opening a single deck is still about 1.5 seconds; that needs a separate fix to the deck's own loading, proposed below.

## Diagnosis
- The screens' code and layouts arrive fast (about 0.1 to 0.3 s on the live site). The wait is each screen's first data request, which only started after arrival. [Confirmed: live trace against oracle-alpha-two.vercel.app, server region sin1]
- Repeat visits within 5 minutes were already instant (~20 ms): the cache works. Background refreshes are not the cause; they show the saved data while refreshing. [Confirmed: measurements below]
- Rendering is not the cause (no long tasks in the traces).
- Opening a deck is held up by one slow request (`/api/decks/:id`, about 1.5 s live), not by navigation. [Confirmed: live desktop trace]

## What changed
- Background warm-up: once per app load, after the current screen has finished loading and the browser is idle, the app loads the opening data for the other main screens one at a time (Collection first, then Decks, then Wishlist). It skips sign-in pages, hidden tabs, Data Saver and 2G connections. [Confirmed: src/hooks/useScreenPrefetch.ts, src/lib/screen-prefetch.ts]
- Intent prefetch: hovering, focusing or pressing a Decks / Collection / Wishlist link (desktop rail and phone tab bar) starts loading that screen. On Collection, the same applies to binder links in the rail and the phone binder sheet.
- Shared definitions: the Decks, Wishlist and Collection screens now read their first data through shared definitions (same names, same freshness times), so a prefetch fills exactly what the screen reads. [Confirmed: src/lib/screen-queries.ts, src/lib/collection-list-query.ts]
- Nothing gets fresher-for-longer. Prefetching skips data that is still fresh and refetches stale or edited data exactly as a visit would. Edits still refresh through the existing invalidations. No server caching. The phone saved copy is untouched: restore still never overwrites data already loaded, and warm-up fetches save the same way a visit does.

## Changed files
- src/lib/screen-queries.ts — new: shared first-load definitions for Decks, deck details, Wishlist short/stores, binders overview, system places, collection value
- src/lib/collection-list-query.ts — new: works out which Collection list to load (view, binder, filters) and the remembered List/Grid choice
- src/lib/screen-prefetch.ts — new: prefetch a screen; warm-up rules
- src/lib/prefetch-intent.ts — new: hover/focus/press handlers
- src/hooks/useScreenPrefetch.ts — new: intent handler plus once-per-load warm-up
- src/hooks/useCollectionPrintings.ts, src/hooks/useCollectionRollup.ts — export their query definitions (behaviour unchanged)
- src/components/storage/useStorageOverview.ts — uses the shared definition
- src/app/page.tsx, src/app/wishlist/page.tsx, src/app/collection/page.tsx — use the shared definitions; Collection prefetches binders on intent
- src/components/AppNav.tsx — nav links trigger intent prefetch; warm-up starts here
- src/components/storage/BindersRail.tsx — optional `onIntent` on binder links and phone sheet rows
- src/lib/__tests__/screen-prefetch.test.tsx, src/components/AppNav.test.tsx, src/components/storage/BindersRail.test.tsx — tests

## New decisions made (need owner confirmation)
- The app now makes about 9 extra background requests once per app load (when not on Data Saver / 2G) so other screens open instantly. Each is the same request a visit would make.

## Assumptions
- Warming Collection first is the best order, as it was the slowest first visit.
- Desktop deck tiles' own server prefetching was left as is.

## Challenges to locked decisions
- none

## Open questions / proposal (separate work)
- Deck page open (~1.5 s live): the deck's own data request is slow on the server. Proposal: profile and speed up that endpoint (for example, split the slow parts out like the deck list's "details"), and/or show the deck tile's already-known name/commander while it loads. Behaviour-neutral, but outside this bounded task.

## Verification
Production build run locally (`next build` + `next start`), real account, Playwright, desktop 1440×900 and iPhone 14. "Ready" = no skeleton or spinner for 400 ms. Local numbers are higher than live because each request crosses NZ→Singapore to the database.

| First visit after opening on Decks | Before | After (2.5 s on Decks) | After (10 s on Decks) |
|---|---|---|---|
| Desktop → Collection | 2.1–3.3 s (rows at ~1 s, rail/totals up to 4.7 s) | 0.9 s | rows, rail and totals from cache, 0 requests for them; 0.9 s is only the next batch loading below |
| Phone → Collection | 1.8–2.5 s | 1.0 s | 0.03 s, 0 requests |
| Wishlist | already ~0.02 s (fast data) | 0.02 s | 0.02 s, 0 requests |
| Deck open | 0.7–1.8 s | unchanged | unchanged |
| Revisits | ~0.02 s | ~0.02 s | ~0.02 s |

Binder switches: the measurement script could not click a binder on phone (it fell back to a full page load), so the binder hover/press prefetch is covered by tests, not timed.

- `npx tsc --noEmit -p .` — clean
- `npx eslint` on changed files — no new problems (one pre-existing unused-variable warning in Collection page)
- `npx vitest run --dir src` — 347 files, 4062 passed, 10 skipped
- New tests: prefetched Collection list is read by the screen with no second request (desktop grid and phone list); fresh data is not refetched but edited (invalidated) data is; Wishlist entries filled; warm-up skips sign-in, hidden tab, Data Saver, 2G; warm-up skips the open screen; nav and binder links prefetch on hover/focus but not for the open one.
- Not measured on the live site after the change (not deployed).
