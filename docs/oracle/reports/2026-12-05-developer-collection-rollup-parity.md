# Report: collection-rollup-parity
Role: Developer
Status: PARTIAL
Task as received: Brad: "When i switch to rollup on collection i want to make it function more like the card management page" (hide single-instance columns; Owned/Proxy/Allocated/Short columns; alert icon when short, proxies counting as short; hover popovers listing locations; click a card for a right-hand rail listing every instance and wishlist membership; add to wishlist; "Does this pretty much cover all the functionality so we can get rid of that page?"). Card Management page and nav item must stay for now; deliver a gap list.

## Summary for the owner
Roll up on Collection now shows one row per card with Owned, Proxy, Allocated and Short columns, an alert icon when short, hover lists of where the copies are, and a right-hand panel with every copy, its location, the same copy actions Card Management offers, and Add to wishlist. It is not yet a full replacement; see the gap list. Not checked in a real browser.

## The "short" rule
Short = copies wanted by active decks − real (non-proxy) copies you own, never below 0. Proxies do not cover a need, so they count as short. Same rule as Card Management. [Confirmed: src/lib/allocation-rollup.ts]

## Changed files
- src/lib/collection-columns.ts — roll-up column set (scope flag), own saved column choice, phone default Short
- src/lib/collection-filters.ts, collection-printing-utils.ts — new sorts (owned, proxy, allocated, short), `shortfallOf`
- src/lib/allocation-rollup.ts — `fetchActiveDemand` exported, new names-filtered demand reader
- src/app/api/collection/printings/route.ts — roll-up rows now carry oracleId, demand, shortfall
- src/components/collection/PrintingListView.tsx — count cells, row click opens rail, phone layout
- src/components/collection/RollupCountCell.tsx (+test) — alert icon and hover popovers
- src/components/collection/RollupCardRail.tsx — new right rail (reuses CollectionCopiesTab, BulkActionBar, CollectionCardDetails, DeckPickerPopover)
- src/components/collection/CollectionColumnsButton.tsx, src/app/collection/page.tsx — mode-aware columns, forced proxies, rail layout
- src/hooks/useWishlist.ts — wishlist add without a deck; entries per card
- src/lib/collection-columns.test.ts — roll-up tests

## New decisions made (need owner confirmation)
- Roll up always includes proxies and hides the Proxies switch.
- Roll up keeps its own saved column choice, separate from the per-printing list.
- Wishlist add from the rail is a general wishlist entry (no deck).

## Assumptions
- Whole-card actions in the list keep using the existing bulk bar (move, assign, pull, lost).

## Gap list (Card Management can still do, Collection roll up cannot / differs)
1. Proxy-only cards: Card Management lists every card you own; roll up follows the Collection filters (check proxy-only cards appear).
2. "In a deck" filter and "Hide basic lands" default: not in roll up (Collection has its own "basics only" filter, opposite sense).
3. Inside a binder, roll up counts only that binder's copies, so Short there is not the whole-collection figure.
4. Short only counts active decks; this data currently shows no active-deck demand, so Short is 0 everywhere. Same as Card Management, but worth Brad confirming that is intended.
5. Row-level whole-card bulk delete / assign-to-storage: available per copy in the rail, not as one click on a whole card row.
6. Roll up is list view only (not Grid).
7. Row wishlist/bulk "Add to wishlist": rail only.

## Challenges to locked decisions
- none

## Open questions
- Is a real browser pass wanted before Card Management is retired?

## Verification
- npx tsc --noEmit — clean
- eslint on touched folders — no errors (existing warnings only)
- vitest (main checkout, collection/card-details/hooks/lib columns/printings route) — 288 passed; added tests for columns, sorts, shortfall rule, popover lines
- Live printings API at localhost:3000 — rows carry oracleId/demand/shortfall; sorting by allocated works
- NOT verified: UI in a browser (hover popovers, rail, phone layout); full-suite run did not finish; wishlist add against the live database
