# Report: UX-09 deck open speed, UX-10 icons shown as text
Role: Developer (read-only investigation)
Status: DONE (UX-09 measured and explained; UX-10 NOT reproduced, likely cause named)

## 1. Summary for the owner

**Opening a deck.** After you click a deck, the grey placeholder page shows within about 0.3 seconds. The real deck (cards, rail) appears after about 2.4 seconds. The last parts (Deck health numbers, the Picklist data) finish filling in at about 5 to 6 seconds. This is the same on the live-style build, so it is not just the development server.

**Why it is slow.**
1. The page asks the server for the deck, and the server answers by making about nine separate trips to the database, one after another. For example: "get the deck, then get its cards, then each card's price, then each card's set, then the commander's score…". Each trip costs about 0.2 seconds from this computer, so about 2 seconds in total, even for a tiny deck.
2. Everything else on the page (Deck health, legality, build, strategy and others) only starts asking for its data after the deck has arrived. So the slow part is followed by a second slow part instead of overlapping.
3. The Cards tab also asks for the whole Picklist (the slowest request, about 3.7 seconds, 70 KB) on every deck open, but never uses the answer. It is left over from an earlier change.

The hover-image preloading you asked for earlier is not a cause: it waits 1.5 seconds and then loads quietly in the background.

**Options (recommendation first).**
- **A. Remove the wasted work and let the server ask the database in parallel (recommended).** You would see the real deck at about 0.8 to 1 second instead of 2.4, and the page fully filled in at about 3 seconds instead of 6. Loading and error screens stay exactly as they are. Small to medium change.
- **B. A plus: start Deck health, legality and the rest at the same time as the deck instead of after it.** You would see the whole page, including Deck health, appear together, at about 1 to 1.5 seconds. Medium change. Deck health would still be loaded its current way; only its start time moves. Whether to change how Deck health itself is loaded is your call (see questions).
- **C. Do nothing on the server, only show more of the page earlier.** The page would show the left rail's commander picture at once, but cards still arrive at 2.4 seconds. Small, but it feels faster rather than being faster. Not recommended.

**Icons showing as text (UX-10).** I could not make it happen. I tried a hard reload with the browser cache off, and with slow mobile-style networks. The most likely cause: all the small icons (status chips, nav, badges) are drawn by a 4 MB icon font downloaded from Google. Until it arrives, the browser can show the icon's name as plain words, for example "check_circle" or "do_not_disturb_on" instead of the icon. This would show on a first visit, a cold cache or a slow connection, which matches "new deck first loads". Fix: ship the font from the app itself, preload it, and hide the icon until it is ready. Small change.

## 2. Evidence: UX-09

### Method
- Dev server `npm run dev -- -p 3002` (Turbopack worked, no `--webpack` needed), then production build (`npx next build`, `npx next start -p 3002`), both against the owner's hosted data. Only reads happened (GET requests). Servers stopped afterwards. `.next` now holds the production build output (git-ignored; the next `npm run dev` replaces it).
- Browser driven with Playwright. "Click" means click the deck tile in the library (the normal path). "Hard" means a full page load of the deck URL. Deck 1127550923 (Elfball, 100 cards, deck API payload 96 KB) is the main sample. Deck 1869466561 (tiny, 2.8 KB payload) is the small comparison.
- Times are milliseconds from the click. Single runs, so treat as ±300 ms.

### Timings (deck 1127550923)
| Run | Placeholder shown | Real deck shown (tabs present) | All requests finished |
|---|---|---|---|
| Dev, click | 326 | 2563 | about 6170 |
| Dev, hard load | 534 | 3554 | about 5055 (the picklist call did not appear in this run) |
| Production build, click | 65 | 2472 | about 6104 |
| Dev, small deck, click | 331 | 2333 | about 5580 |

Browser-reported first paint on hard load: 456 ms (dev), page response 382 ms. Page delivery is not the problem.

### Request waterfall, production build, click (start->end, size)
- 336->2400 `/api/decks/1127550923` (96 KB). Gates the page.
- 336->1524 `/api/decks/1127550923/card-statuses` (18 KB). Gates the page too (see below).
- 336->1117 `/api/connector/changes/marker` (78 B).
- Only after the deck arrives, at about 2390, nine more requests start together: legality 885, strategy-window 715, health-settings 874, build 1290, moved-slots 711, commanders/eligible x2 about 1250, **health 2837 (6.6 KB)**, **picklist 3714 (70 KB)**.
- Total 13 requests. They run together within each wave, but the two waves run one after the other.
- Small deck: the deck call still takes 1976 ms for 2.8 KB. So the cost is the number of round trips, not the data size.

### Causes
1. **Server makes about 9 sequential database calls per deck.** [Confirmed: src/app/api/decks/[id]/route.ts `GET`] In order: `decks`, `deck_cards`, `ref_cards` (batches of 200), `ref_printings` for prices, `ref_printings` again for editions (same ids, queried twice), `brew_sessions`, `ref_commanders`, commander-context synergy (if a build exists), `user_copies`. None depends on the previous except `decks`/`deck_cards` first. A direct database call from this machine takes about 0.20 s each [measured with curl: 0.202, 0.204, 0.213 s], which matches the 2.0 s total.
2. **Page-level gating, then a second wave.** [Confirmed: src/app/decks/[id]/page.tsx] The page returns `<DeckViewSkeleton />` while `isLoading || (isStatusLoading && !error)`. Rail, tabs and every child query (`useDeckHealth` in RailHealth, `legalityQueryOptions`, `StrategyBlock`, `BuildSelector`, CardsTab picklist) only mount after both gates clear. This is the one-after-another effect. The statuses gate is intentional (comment in page.tsx: status icons render with real data on first paint).
3. **Unused Picklist request.** [Confirmed: src/components/CardsTab.tsx line 361] `const { data: picklistData } = useQuery(... /api/decks/${deckId}/picklist)` is never read anywhere in the file (only `PicklistCard` import and the declaration match). An older commit (8a6fb2f) removed "redundant picklistData useQuery" and it came back later. The route recomputes card statuses again, plus candidates, moves and owned-copy lookups [Confirmed: src/app/api/decks/[id]/picklist/route.ts, `computeDeckCardStatuses`, `getBatchRankedCandidates`, `loadDeckMoveItems`, `lookupOwnedCopies`, sequential awaits]. It takes about 3.7 s and 70 KB, and it competes with Deck health for the single server process. The Picklist tab has its own query with the same key family [Confirmed: src/components/PicklistV2.tsx line 59], so it does not depend on this one.
4. **Deck health is the slowest visible request** (about 1.6 to 2.8 s, 6.6 KB). [Confirmed: src/lib/deck-health-server.ts `loadHealthCards` runs decks, deck_cards, ref text, then targets in sequence.] It shows a "Checking…" status line meanwhile [Confirmed: src/components/deck-rail/RailHealth.tsx], so D-030 is respected.
5. **Per-request auth overhead.** [Confirmed: src/middleware.ts calls `supabase.auth.getUser()`; every API route then calls `requireAuth()`, which calls `getUser()` again.] Dev log shows the proxy step at 190 to 280 ms per request. Auth health from this machine is only about 35 ms, so most of this figure is local overhead; not measured in production.
6. **Hover preloading is not involved.** [Confirmed: src/hooks/useDeckHoverPreload.ts] 1.5 s delay, then idle, low priority, 4 images at a time. Its report is docs/oracle/reports/2026-11-12-developer-deck-hover-preload.md. Images are not in the request list above.

### Dev vs production
The production build gave the same numbers as dev (deck API 2064 ms vs 2166 ms; real deck at 2472 vs 2563 ms). So the delay is not a dev-server effect. The database round trips dominate, and they are the same in both. Caveats: both ran on this laptop against the hosted database. On Vercel the server may sit much closer to the database, making each trip faster than 0.2 s; the number of trips and the two-wave structure would still apply, so the fix still helps. I did not measure Vercel itself, and `vercel.json` sets no region.

## 3. Evidence: UX-10 (not reproduced)

### What I tried
Production build, deck 1127550923, hard load with the browser cache disabled:
- No throttle: font arrived at 3.4 s, no icon ever measured as text.
- Fast mobile network (9 Mbps, 170 ms): the page painted nothing until about 10 s (the Google font stylesheet and two other external stylesheets block the first paint), then showed finished icons. Final screenshot shows status chips (Brewing, Legal for Commander) and row status circles as proper icons.
- Slow mobile network (1.6 Mbps, 150 ms): deck visible at 6.1 s, font still not loaded after 18 s. My text check found no wide text, but icon boxes are clipped to 12 px, so text could be hidden or cut. Inconclusive. Not checked: library tiles under throttle, a real phone, Safari.
- Dev server hard reload: no text icons seen either.

### Most likely code paths
- [Confirmed: src/app/layout.tsx lines 41 to 47] Icons come from `https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:...` as a plain stylesheet link, no preload and no `display` setting. [Confirmed by fetching that CSS] the `@font-face` has no `font-display`, so the browser's default applies: icons invisible for up to about 3 s, then the icon's name shows as text if the font has not arrived.
- [Confirmed: font file size] the font is 4,026,232 bytes (woff2, the full variable font). At 1.6 Mbps that is about 20 s. It is only fetched when the first icon is drawn.
- [Confirmed: src/components/StatusBadge.tsx, src/components/vocabulary/MaterialSymbol.tsx, src/components/TopNav.tsx, Sidebar.tsx, MobileHeader.tsx, CardGroupSection.tsx, CardsTab.tsx, PicklistV2.tsx] The icon is the word itself inside a `<span class="material-symbols-outlined">` (e.g. `check_circle`, `science`, `do_not_disturb_on`, `deployed_code`). 15 files use this pattern. Any delay in the font shows the word.
- [Approximate] The reported "new deck" case fits a first load when the font is not yet in the browser cache (new device, cleared cache, or font version change on Google's side: the URL contains `v387`), not something specific to new decks. The two other icon fonts (mana-font, keyrune from jsdelivr, `@latest`) are loaded the same way and would show blank or odd symbols in the same situation. The deck-page statuses gate (page.tsx) already makes sure data is ready before icons appear, so data timing is not the cause.

## 4. Recommended fix list

| # | Item | Size | Effect |
|---|---|---|---|
| 1 | Remove the unused Picklist query from CardsTab | XS | Removes the 3.7 s, 70 KB call and server contention on every deck open |
| 2 | Deck API: run independent database calls together (prices and editions in one query; commander, build score, brew session, copies in parallel after deck and cards) | S-M | Deck call from about 2.0 s to about 0.5 to 0.8 s. Keep error handling as is (500 on database error) |
| 3 | Start health, legality, build, strategy requests without waiting for the deck (prefetch from the page, or move the card-statuses gate so the deck shell renders earlier) | M | Removes the second wave. Keep skeleton, "Checking…" and Retry states (D-030) |
| 4 | Deck health server: parallelise its sequential reads | S | Health from about 1.6 to 2.8 s toward 0.7 s. See open point |
| 5 | Drop the second `getUser()` per API call by trusting the one in middleware | M, touches auth for all routes | About 50 to 200 ms per request. Needs a security review; I do not recommend it as part of this task |
| 6 | Icons: self-host a subset of Material Symbols (only the icons used), preload it, `font-display: block`, hide the icon text until ready (or switch these to SVG icons) | S-M | Fixes UX-10 likely cause; also removes about 4 MB and a Google dependency from first load |

Suggested order: 1, 2, 6, then 3. Item 4 only if the owner says yes (below).

## 5. Open questions for the owner
1. Should the fix include changes to how Deck health is loaded (items 3 and 4), or only the deck data and the unused Picklist call (items 1 and 2)? Without 3 and 4, Deck health still appears about 1 to 2 s after the deck.
2. How much faster is worth a larger change? Items 1, 2 and 6 are small and give the largest gain. Item 3 saves roughly another 1.5 s but touches the page structure.
3. Do you see the text icons mostly on a phone or after clearing the browser, and which icons (status chips, library tiles, nav)? That tells me whether to also check mobile.

## Challenges to locked decisions
none (D-030 loading and error states preserved in every proposal).

## Assumptions
- "Usable" = deck tabs and card list visible with no placeholder.
- Single run per condition; no repeated averages.

## Verification
- `npm run dev -- -p 3002` and Playwright timing runs, results above.
- `npx next build` OK, `npx next start -p 3002`, same runs.
- curl timings to hosted database (read only).
- Both servers stopped (port 3002 free). No application code, migrations or database writes changed.
