# Report: mobile redesign (Option A, compact bar + sheets)
Role: Developer
Status: PARTIAL
Task as received: Brad approved Option A (compact bar + bottom sheets) plus swipe actions from Option C; apply on phone widths only to Decks, Collection (incl. roll up), Deck detail, Wishlist, and the PageRail pages; desktop unchanged.

## Summary for the owner
On phones, Decks, Collection, Wishlist and every page that uses the shared left list now show a slim title plus one Filter button that opens a bottom sheet. Collection has a visible Printings / Roll up switch under the search, with all other filters in a Filter sheet. Deck detail shows a small header with chips (Overview, Health, Curve, Mana, Combos) that each open a sheet. Wishlist rows swipe left for Remove and open a sheet on tap. Desktop is unchanged.

## Changed files
- src/components/layout/BottomSheet.tsx, SwipeRow.tsx (+ BottomSheet.test.tsx) — new shared phone pieces
- src/components/layout/PageRail.tsx — phone header + Filter sheet for every rail page; PageFooter now merges className
- src/components/decks/DecksRail.tsx, src/app/page.tsx, src/app/page.test.tsx — Decks filter/sort/folders sheet, desktop bar hidden on phone
- src/components/DeckTile.tsx — slimmer phone tile; press-and-hold opens a deck actions sheet (Open, Rename, Move to folder, Delete)
- src/components/storage/BindersRail.tsx — Collection binder sheet
- src/components/collection/CollectionToolbar.tsx — phone toolbar: search, Filter sheet, Printings/Roll up switch
- src/components/deck-rail/DeckRail.tsx — phone header + stat chips with sheets
- src/app/wishlist/page.tsx — phone rows, tap sheet, swipe Remove / One fewer, "more" sheet (Paste, Refresh prices)

## New decisions made (need owner confirmation)
- Roll up is a visible switch under the search (mockup default).
- Prices are hidden on rows on phone for Wishlist-detail and deck tiles; shown when tapping a wishlist card. Deck-detail card rows were NOT changed (see below).
- Decks has no search (none exists in the app today).
- Press-and-hold on a deck tile opens its actions.

## Assumptions
- Phone = under 768px, the existing breakpoint.

## Challenges to locked decisions
- none

## Open questions
- Should the rolled-up Collection rows show "N owned · N proxy · N in decks" with a Short tag, and open the card sheet? Not built yet.

## Not done (follow-ups)
- Collection rolled-up row layout and Owned/Proxy/Allocated/Short card sheet: the existing full-screen card panel is still used on phone.
- Deck-detail card rows still show price; no row-tap price sheet or swipe actions there.
- Card Management rows and Reconcile/Picklist/Settings only get the shared header + Filter sheet, nothing deeper.
- Swipe is only on Wishlist rows.
- Wishlist has no "Got it" action (no existing endpoint).

## Verification
- npx tsc --noEmit — clean; eslint on src/components and src/app — clean
- npx vitest run (excluding .worktrees) — 3997 passed, 0 failed (before final small additions); layout tests 5 passed
- Browser (Playwright, 390px and 1440px, localhost:3000): Decks, Decks filter sheet, Collection printings and roll up, Wishlist, Deck detail Health sheet checked visually; desktop Collection screenshot unchanged. Data was still loading in several shots (slow database), so real card rows in the Collection and deck health content were not seen. Touch swipe and press-and-hold were not exercised in a real touch device.
