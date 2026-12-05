# Report: mobile-redesign-finish
Role: Developer
Status: PARTIAL
Task as received: Finish the mobile redesign items not done previously (phone widths only): (a) Collection rolled-up rows + card sheet, (b) deck detail rows with tap-for-price, swipe actions and card sheet, (c) Card Management rows on phone.

## Summary for the owner
On phones, rolled-up Collection rows are now compact (name, "N owned · N proxy · N in decks", Short tag) and tapping one opens a card sheet with Owned/Proxy/Allocated/Short, copies and actions. Deck rows no longer show prices; tapping a card opens a sheet with the price and actions, and swiping a row reveals Wishlist and Remove. Card Management has the same row pattern, but I could not see it on screen because its data failed to load.

## Changed files
- src/components/collection/rollup-phone.tsx (+ .test.tsx) — shared summary text, Short tag, stat grid
- src/components/collection/PrintingListView.tsx — phone rolled-up row
- src/components/collection/RollupCardRail.tsx — phone card bottom sheet
- src/components/CardGroupSection.tsx — deck rows: swipe, sheet, price only in sheet on phone
- src/components/collection/RollupRow.tsx, RollupListPane.tsx — Card Management phone rows, sort select
- src/components/layout/BottomSheet.test.tsx — swipe gesture tests

## New decisions made (need owner confirmation)
- Card Management swipe action is Select/Unselect; deck swipe actions are Wishlist and Remove.

## Assumptions
- Phone = under 768px; desktop unchanged.

## Challenges to locked decisions
- none

## Open questions
- Wishlist "Got it" gap carried over from the previous pass.

## Verification
- Typecheck clean; lint 0 errors; related vitest suites pass (collection, CardGroupSection, card-list, layout, rollup-phone).
- Playwright iPhone 13 touch emulation: Collection roll-up (27 real rows) and card sheet; deck detail (82 rows, no price, sheet opens, swipe reveals Wishlist/Remove) — verified.
- NOT verified: Card Management phone rows (`/api/collection/rollup-v2` returns 500 "Batch cards lookup failed: fetch failed" after ~15s, retried twice; route untouched); real device; press-and-hold; Remove flow end to end; copies table in sheet is wide and clipped at 390px.
