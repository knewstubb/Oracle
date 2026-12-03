# Report: binders-rail
Role: Developer
Status: DONE
Task as received: "Lets change the layout of the page. I want a rail on the LH side of the page that lists all the binders. At the top in a fixed section there will be the system binders. Below this there will be the custom binders. The page should open on the unsorted binder. Use the same table as the table view in a deck" (plus coordinator notes: URL reflects selection, responsive, keep per-binder actions, relabel the no-location Unsorted, check Figma, tests, commit without push).

## Summary for the owner
The Binders page now has a list of binders down the left. The top "System" part stays put and holds Unsorted, No location, In your hand and Missing; your own binders (Black Binder, Bulk Box, Blue Cards…) sit below with their card counts, a + to add one and "Manage binders" at the bottom. Clicking Binders opens straight on Unsorted, and the cards show in the same grouped table as a deck's list view. On a phone the list becomes a dropdown at the top.

## Changed files
- src/components/card-list/CardListSection.tsx — new shared section + row styling, used by both the deck list and binders
- src/components/CardGroupSection.tsx — deck list now uses the shared section (no visual change)
- src/lib/type-line.ts, src/components/CardsTab.tsx — card-type ordering moved to a shared helper
- src/components/storage/BinderCardTable.tsx — binder table: type sections, qty, name with preview, set, condition, mana cost, price, Foil/Proxy, Add to Picklist, Assign
- src/components/storage/binder-rail-items.ts — which binders go in System vs Your binders; where the page opens
- src/components/storage/BindersRail.tsx — the rail (desktop) / dropdown (mobile) and manage dialog
- src/components/storage/useStorageOverview.ts — shared binder list query
- src/app/storage/layout.tsx — rail + content layout for every binder page
- src/app/storage/page.tsx — now forwards to the default Unsorted binder
- src/app/storage/[locationId]/page.tsx — binder view uses the shared table; error state; full width
- src/components/SystemPlacePages.tsx — removed the "← Binders" link (rail replaces it)
- src/lib/storage/copies.ts, src/app/api/storage/overview/route.ts — extra card details (set code, mana cost, type, price) and which binder is the default
- src/app/api/storage/unsorted/route.ts — cards with no location are titled "No location"
- src/components/storage/BindersRail.test.tsx, BinderCardTable.test.tsx — new tests

## New decisions made (need owner confirmation)
- System section = the default Unsorted binder, No location (cards with no binder), In your hand, Missing. Everything else is "Your binders".
- Cards with no binder were also called "Unsorted"; they are now "No location".
- One row per physical copy (quantity always 1) so Assign keeps working on the exact copy.
- Deck-only parts of the deck row (checkbox, status, categories, menu) are left out of the binder table.
- Add to Picklist still only appears on No location (owner decision 2026-11-16).
- Phones get a binder dropdown instead of a rail.

## Assumptions
- Figma (Page 2, "Binders — Pull list") shows a similar left list of binders; its look was borrowed loosely since it is a pull-list concept, not this page.

## Challenges to locked decisions
- none

## Open questions
- The picklist treats the default "Unsorted" binder as "Unsorted" too — worth confirming the two names don't still confuse.

## Verification
- npx tsc --noEmit -p . — pass
- npx eslint (changed areas) — 0 errors (pre-existing warnings only)
- npx vitest run --exclude '.worktrees/**' — 3925 passed, 0 failed
- Playwright screenshot at 1440px and browser canvas at phone width against local dev server — rail, redirect to Unsorted, table render correctly
