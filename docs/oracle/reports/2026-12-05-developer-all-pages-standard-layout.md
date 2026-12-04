# Report: all-pages-standard-layout
Role: Developer
Status: DONE

Task as received: "Now lets update all the other pages" (apply the Collection standard layout to every other page).

## Summary for the owner
Decks, Wishlist, Picklist, Reconcile, Card Management and Settings now share the Collection layout: title at the top of a side rail, one compact bar, a footer with counts. The big title bar is gone from these pages. Nothing was checked in a real browser or on a phone.

## Changed files
- src/components/layout/PageRail.tsx — shared rail, shell, bar, search and footer
- src/app/collection/page.tsx, src/components/collection/CollectionToolbar.tsx — use the shared pieces
- src/app/page.tsx, src/components/decks/DecksRail.tsx — Decks: title and actions in rail, bar, footer
- src/app/wishlist/page.tsx — rail (All/General/For a deck/Added by Claude + decks), bar, footer
- src/components/AllDecksPicklist.tsx — rail (sections + decks), progress bar, footer
- src/app/reconcile/page.tsx — rail (All overused + decks), footer
- src/components/collection/CollectionRollupTab.tsx, RollupListPane.tsx, src/app/allocation/page.tsx — Card Management rail (All cards / In a deck), bar, footer
- src/app/settings/layout.tsx and the three settings pages — rail: General, Claude connector, Component library
- Tests updated: page.test.tsx, AllDecksPicklist.test.tsx, CollectionRollupTab.test.tsx; new PageRail.test.tsx

## New decisions made (need owner confirmation)
- Rail item choices above.

## Assumptions
- Deck detail and /decks/new left alone (own layout, no global header).
- Old global header code left dormant; no page uses it now.

## Challenges to locked decisions
- none

## Open questions
- none

## Verification
- npx tsc --noEmit — clean; eslint on touched areas — clean
- vitest on src/app, collection, decks, picklist (excluding .worktrees) — 531 passed
