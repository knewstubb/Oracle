# Report: collection-crash-spinner
Role: Developer
Status: DONE
Task as received: Brad's report (verbatim): "The list in the collection view is better but it keeps crashing for some reason" and "can you check on why the collection keeps ending up with a spinner for 30-60 seconds every so often". Diagnose both problems in the Collection page and its API endpoints, fix the confirmed low-risk causes with focused tests, write (not apply) any database migration, commit on the current branch without pushing. Follow-up: Brad suspects the Roll up switch; check toggling Roll up mid-scroll or mid-request for races, stale requests, refetch loops and the roll-up API path.

## Summary for the owner
The long spinner happened because every new batch of the list (100 rows) read your whole collection again, one slice at a time. With Roll up on, that took 12–13 seconds per batch. When the list refreshed after an edit, it reloaded every batch you had scrolled through one after another, so 3–5 batches meant 40–65 seconds of "Updating results". Now batch 1 takes about 4 seconds, and later batches reuse it, taking about 1 second each.

The "crash" was most likely the list being replaced by "Failed to load collection data" whenever one request failed. Your computer's connection to the database drops requests now and then (the server log shows "fetch failed"). Now the rows stay on screen with a "Couldn't load the latest collection data" notice and a Try again button. No database change is needed.

## Changed files
- src/lib/batched-reads.ts — reads all 1000-row batches side by side (after a first counted batch), and chunked `.in()` lookups several at once, in order.
- src/lib/listing-snapshots.ts — keeps a listing in server memory for 2 minutes; batch 1 always reads fresh and returns a snapshot id; later batches with that id are cut from the same listing; a missing or expired snapshot, or one for a different user or filter, reads fresh.
- src/app/api/collection/printings/route.ts — the fast path and the fallback path (Roll up and the Qty/Price/Set/Rarity/Used-by sorts) use parallel reads and snapshots. The fallback copies read is now ordered by id: before, batches had no order, so rows could repeat or go missing. The fallback search now runs in the database through the card join, so the old 1,000-card cap is gone (it silently dropped matches; "e" matches 2,453 cards), and `%` and `_` are escaped. Deck-usage lookups run in parallel.
- src/app/api/collection/rollup/route.ts — the grid view's sort reads (copies, printings, card ids) are now parallel.
- src/hooks/useCollectionPrintings.ts — the page param carries the snapshot id.
- src/hooks/useCollectionRollup.ts — exposes `refetch`, `isPlaceholderData` and `isFetchNextPageError`.
- src/app/collection/page.tsx:
  - A failed refresh or next batch keeps the rows already shown and adds a notice with Try again. Try again re-requests the failed batch, or refreshes the list.
  - The full error screen now appears only when nothing valid is loaded.
  - Loading more no longer cancels a running refresh (`cancelRefetch: false`) and waits while one is running.
  - The load-more trigger stops while there is an error. Without this it would retry in a loop now that the list stays on screen.
- Tests:
  - src/lib/batched-reads.test.ts
  - src/lib/listing-snapshots.test.ts
  - src/app/api/collection/printings/route.test.ts (Roll up batch 2 reuses batch 1's snapshot; another filter cannot)
  - src/app/collection/page.test.tsx (a failed next batch keeps the rows, does not auto-retry, and Try again recovers)

## New decisions made (need owner confirmation)
- When a refresh fails, the old rows stay visible under a red notice instead of being cleared. D-030 requires failures to be shown explicitly; the notice does that.

## Assumptions
- A listing up to 2 minutes old is acceptable for batches 2+ while scrolling. It never mixes with newer data: a refresh after an edit always re-reads batch 1, and the later batches follow it.

## Challenges to locked decisions
- none

## Open questions
- none

## Diagnosis evidence
- Timing on Brad's dev server (`curl` against /api/collection/printings, 4,417 owned copies):
  - Before:
    - Roll up: 13.1 s, 12.9 s and 11.9 s for batches 1–3.
    - List: 5.9 s, then 3.6–4.5 s per batch.
  - After:
    - Roll up: 4.1–4.8 s for batch 1, then 1.1–1.5 s per batch.
    - List: 2.5–2.8 s, then 1.2–1.4 s.
    - Price sort: about 4 s.
- TanStack v5 refetches an infinite query by re-requesting every loaded page one after another [Confirmed: node_modules/@tanstack/query-core/build/modern/infiniteQueryBehavior.js]. Before, each page re-read the whole collection.
- The dev server log shows intermittent `TypeError: fetch failed` to Supabase, including "Failed to load rollup-v2: Batch cards lookup failed: TypeError: fetch failed". A single failure replaced the whole list with the error screen [Confirmed: src/app/collection/page.tsx, before this change].
- Supabase Postgres logs show no errors or timeouts. No index or migration is needed.
- Five rapid Roll up toggles mid-scroll in the browser produced no JS errors. Each toggle is its own cached list, so toggling itself did not crash. It did trigger the slow full reloads described above when going back to a list older than 5 minutes.

## Verification
- npm run typecheck — pass
- npx eslint (changed files) — 0 errors; 1 existing warning (unused `activeIsLoading`, already there before this change)
- npx vitest run src/app/api/collection src/app/collection src/hooks src/components src/lib --exclude '.worktrees/**' — 287 files, 3,673 tests passed
- Live timings against the running dev server — see above
- Not verified: the crash itself was never reproduced in the browser. The fix covers the most likely cause (a failed request replacing the list). If Brad still sees a blank or broken screen, the exact message or a screenshot will tell us more.
