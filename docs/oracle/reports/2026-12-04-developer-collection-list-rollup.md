# Report: collection-list-rollup
Role: Developer
Status: DONE
Task as received: Brad's request (verbatim): "I want a toggle in the collection list for rollup. This will take all the cards in the collection that are the same (irrespective of printing) and put them into one row". Add a toolbar toggle in the collection list; when on, cards with the same card identity collapse into one row with combined quantities and sensible combined values; when off, unchanged. Keep sorting, filters and search working, remember the setting, match design tokens and row sizing, add focused tests, run typecheck, lint and related tests, commit without pushing.

## Summary for the owner
The Collection list view now has a "Roll up" button next to the list/grid switch. When it is on, every copy of the same card (any set, foil or not, real or proxy) shows as one row: the quantity is the total you own, the Set column says how many printings (for example "3 printings"), and the price column becomes "Value", the total worth of all those copies. The app remembers whether Roll up was on.

## What existed before
- "Rollup" already existed, but only for the grid view: the grid shows one tile per card and expands to printings [Confirmed: src/hooks/useCollectionRollup.ts, src/components/collection/CollectionGridView.tsx]. `CollectionRollupTab`/`RollupListPane` are used by the Allocation page, not the Collection page.
- The list view shows one row per printing + finish + proxy status, paged by physical copy on the server [Confirmed: src/app/api/collection/printings/route.ts].

## Changed files
- src/lib/collection-printing-utils.ts — `rollUpPrintingRows` (one row per card identity) and `sortPrintingRows`; optional `printingCount` on list rows
- src/app/api/collection/printings/route.ts — `rollup=true` param: combines all matching copies by oracle_id before sorting and paging, then reads deck usage for the page only
- src/hooks/useCollectionPrintings.ts — passes `rollup` and includes it in the cache key
- src/components/collection/CollectionToolbar.tsx — "Roll up" chip (Basic chip styling), persisted in localStorage `oracle:collection:listRollup`
- src/app/collection/page.tsx — rollup state, read with the view preference before the first fetch; resets to page 1 on toggle; chip shown only in list view
- src/components/collection/PrintingListView.tsx — "Value" header when rolled up; "incl. N proxy" tag on mixed rows
- tests: src/lib/collection-printing-utils.test.ts (new), route.test.ts, CollectionToolbar.test.tsx

## New decisions made (need owner confirmation)
- Combined row: quantity = total copies; Value = sum of every priced copy; Set = "N printings" (set icon and collector number hidden) when printings differ; Added = earliest copy; hover preview uses the first real (non-proxy) copy's printing.
- Proxies (when shown) are combined into the card's row and flagged "incl. N proxy"; a card that is only proxies keeps the proxy styling.
- The chip is labelled "Roll up" and is only shown in list view (grid is already one tile per card).

## Assumptions
- Card identity = `oracle_id` (falls back to the card row if missing), per the identifier rules.
- No approved brief exists for this; treated as a small owner-requested change routed by the coordinator.

## Challenges to locked decisions
- none

## Open questions
- Rolled-up list uses the slower "load everything, then page" path (the same one used today for non-name sorts). Fine for current collection size; revisit if it feels slow.

## Verification
- npx vitest --run (collection components, collection page, collection API, hooks, new utils test; .worktrees excluded) — 29 files, 327 tests passed
- npm run typecheck — clean
- npx eslint on changed areas — 0 errors (6 pre-existing warnings)
- Not checked in a live browser (needs a signed-in session with data).
