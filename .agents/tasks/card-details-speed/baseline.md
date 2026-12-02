# Card details window: BEFORE baseline (2026-11-20)

Measured on code at 9bb83f5 (worktree card-details-speed = main). No app code was changed. All database access was read-only.
The method and scripts are in `measure/` (see measure/README.md). Raw results are in `measure/results/`.

Test card: Sol Ring, which the owner has 18 copies of across ~17 decks and which has 145 printings.
- Deck context: Rocco's Secret Sauce, slot 56460.
- Collection context: oracle_id 6ad8011d-3471-4369-9d68-b264cc027487.

## Headline
- **The window itself appears at once** (3–10 ms after the click, with the picture, name and a loading block).
  **The content takes 3–4 s locally and 7–9 s on the live site (14 s for the first open).**
  All of that wait is one request, which makes 12–14 database calls **one after another**, plus 2 sign-in checks.
- Each call is one round trip to the hosted database, about 0.25 s from this Mac.
- The live site runs its functions in **Washington DC (iad1)**, but the database is in Singapore, so each live call costs about 0.5 s.
- Dev mode is not the cause: dev and production times are within ~0.3 s of each other.

## Times: click → content shown (median of the warm runs; cold = first open after a server start)

| Context | Server | Cold | Warm | Reopen same card on same page |
|---|---|---|---|---|
| Deck (browser) | dev :3000 | 4.56 s | 3.69 s (3.51–3.83) | 0.008 s (cached 30 s, no request) |
| Deck (browser) | production :3100 | 4.27 s | 3.67 s (3.49–3.88) | 0.003 s (no request) |
| Deck (request only) | dev :3000 | 3.34 s* | 3.41 s | n/a |
| Deck (request only) | production :3100 | 3.84 s | 3.43 s (3.33–3.60) | n/a |
| Deck (request only) | **live (Vercel iad1)** | **14.07 s** | **7.91 s (7.45–8.67)** | n/a |
| Collection (request only) | dev :3000 | 3.60 s | 2.97 s (2.82–3.07) | (same 30 s cache) |
| Collection (request only) | production :3100 | 4.04 s | 2.92 s (2.90–3.14) | n/a |
| Collection | live | not deployed (404) | not deployed | n/a |

\* The deck route had already been compiled by the browser run just before, so this is not a cold compile.

Window visible after the click: 3–10 ms in every run, dev and production alike. The 0.4–0.9 s extra on cold opens comes from the first
database connection (TLS setup), the Why-column probe (the 60 s cache is empty), and on dev the route compile.

The collection context could not be clicked in the browser. The only screen that opens it is the Cards list on /allocation (Tools), and
that list fails to load right now (see "Other findings"). The Collection page grid does not open this window. The window makes exactly one
request, `GET /api/collection/instances/{oracleId}/details` [Confirmed: src/components/card-details/useCollectionCardDetailsData.ts],
so that request was timed directly. The window shell is the same component as the deck window, so it appears just as fast.

## Requests the window makes
- **Deck:** one `GET /api/decks/{deck}/cards/{slot}/details` (93 KB) [Confirmed: useCardDetailsData.ts].
  Tabs (Printings, Copies, Rulings) make no further requests. They use the same answer.
- **Collection:** one `GET /api/collection/instances/{oracleId}/details` (95 KB).
- **Browser waterfall:** none. The details request starts 1–3 ms after the click. The only other requests during an open are the card picture
  from Scryfall and the page's routine `/api/connector/changes/marker` check (about 1 s, running alongside). Neither blocks the content.
- **Repeated requests:** none. Reopening within 30 s uses the cached answer (0 requests). After 30 s, or on a fresh page, it fetches again.

## Inside the request: database calls (production :3100, warm, deck)
All calls are sequential (0 overlapping in every run). Each is ~200–330 ms.

| # | Starts at | Time | Call | Note |
|---|---|---|---|---|
| 0 | 0 | ~250 | middleware sign-in check (auth/v1/user) | not logged directly. It is the gap before call 1 |
| 1 | 255 | 247 | auth/v1/user (requireAuth in the route) | **2nd sign-in check for the same request** |
| 2 | 504 | 324 | decks: ownership check | decks read **3 times** (2, 4, 11) |
| 3 | 829 | 304 | deck_cards: the slot (+ why_here) | |
| 4 | 1134 | 200 | decks: name | repeat of #2 |
| 5 | 1334 | 205 | ref_printings: oracle_id by scryfall_id | ref_printings read twice (5, 7) |
| 6 | 1541 | 236 | ref_cards: card facts | |
| 7 | 1786 | 246 | ref_printings: all 145 printings | |
| 8 | 2034 | 223 | user_cards: owned card ids | |
| 9 | 2258 | 258 | user_copies + deck slots | |
| 10 | 2517 | 254 | user_locations | |
| 11 | 2774 | 224 | decks: name/format of ~17 decks | repeat of #2 |
| 12 | 3000 | 277 | deck_cards: **every slot of those ~17 decks** (~1,700 rows), used only for each deck's status | |
| 13 | 3278 | 316 | ref_rulings | |
| | | **3,600 ms total** | | |

Cold adds 2 calls: the Why-column probe (`deck_cards select why_here limit 1`, ~320 ms, cached for 60 s afterwards) and the Tags read
(`ref_card_tags`, ~265 ms, cached in the server process afterwards).

**Collection (warm, 2.9 s):** middleware sign-in check, then auth/v1/user, user_cards, ref_printings (all printings), ref_cards, user_copies,
user_locations, deck_cards (waiting decks by name), decks (ownership filter), decks (name/format, a repeat), deck_cards (every slot of ~17
decks), ref_rulings. That is 2 sign-in checks and 10 database calls, all sequential. Cold adds ref_card_tags. The query time of most of these
calls is small. Each one's cost is almost entirely the round trip.

Many of these calls don't depend on each other and could run at the same time: facts, printings, rulings and tags only need the card's
oracle_id or name. They currently wait in line.

## Distance cost of the hosted database
- Trivial read-only query from this Mac (Auckland edge): median **250 ms**, min 200, p90 318, max 337 (20 runs). First call 347 ms.
  Supabase's own processing time on a health call was 11 ms, so nearly all of it is network distance.
- **Configured Vercel region:** none in the repo. vercel.json only has a cron, and next.config.ts and the routes set no region or
  preferredRegion. **Live function region is iad1 (Washington DC)** [Confirmed: x-vercel-id `syd1::iad1::…` on a signed-in GET to
  https://oracle-alpha-two.vercel.app]. The database is in Singapore (ap-southeast-1) [Approximate: from 2026-11-17-developer-deck-list-still-slow.md;
  not re-checked, since the Vercel CLI here has no credentials]. Not changed.
- Live warm deck request is 7.9 s for about 15 sequential round trips, which is **≈0.5 s per round trip** from iad1 to the database,
  about double the cost from this Mac.

## Where the time goes (ranked)
1. **Sequential round trips:** 13–15 calls per open, each waiting for the previous one. This is about 95% of the time locally
   (3.3 of 3.5 s) and nearly all of it live. Running independent calls together, or combining them into fewer calls, cuts this directly.
2. **Function region far from the database on live:** iad1 versus Singapore doubles every round trip (~0.5 s against ~0.25 s).
   This is why live is ~8 s while local is ~3.5 s. Changing the region needs the owner's approval in Vercel settings.
3. **Repeated and unnecessary calls:** 2 sign-in checks per request (~0.25 s local, ~0.5 s live). Decks read 3 times and ref_printings twice
   in the deck context, and decks twice in the collection context. Together that is 3–4 avoidable round trips (~0.8 s local, ~1.6 s live).
4. **Cold-only extras:** first connection, Why-column probe, Tags read, and on live the function cold start. This adds 0.4–0.9 s locally and ~6 s
   live on the first open (14.1 s against 7.9 s).
5. **Payload and processing:** small. 93–95 KB of JSON, and the per-deck status calculation over ~1,700 slots is one ~280 ms call.
   It counts as a round trip more than as work.
6. **Dev-mode compile:** at most ~0.9 s on the first open in dev only. Not the user-facing cost.

## Other findings (not card details, reported only)
- **The /allocation "Cards" list does not load** (500 on both :3000 and the production build). The rollup-v2 lookup puts ~1,000 card names
  into one database URL, and the call fails with "fetch failed" (src/lib/allocation-candidates.ts, batch size 1000). This list is the only
  place that opens the collection-context card window today.
- **The collection-context window is not on the live site yet:** its route answers 404 there.
- During the measurements, my cleanup of the production server also stopped the owner's dev server on :3000. I restarted it from the main
  checkout with `npx next dev -p 3000` (log in /tmp/oracle-dev-3000.log). It is running and answering. Port 3100 is stopped.
