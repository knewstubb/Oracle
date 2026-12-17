# Report: mobile-deck-toolbar
Role: Developer
Status: DONE
Task as received: Can you come up with some ideas as to how to condense the controls at the top of the deck card list on mobile. There are currently 5 rows of ui -> Make me come mockups of how this might look -> I like option 2 -> A (labeled floating + Add card pill)

## Summary for the owner
On phones, the deck header and card-list controls now fit into two rows instead of five: the deck title row holds a single Stats button that opens a tabbed sheet for Overview, Health, Curve, Mana, and Combos, and the row below holds the card search box and a Display button for grouping, sorting, and switching between list and gallery views. A floating "+ Add card" pill sits in the bottom-right corner above the tab bar to open an Add card sheet, and Auto-Categorize moved into the deck's ⋯ menu. The desktop layout did not change.

## Changed files
- `src/lib/uncategorized-cards.ts` — shared helper to count and list cards eligible for Auto-Categorize
- `src/components/deck-rail/DeckRail.tsx` — replaced the phone stats chip row and five separate sheets with one header `Stats` button and a tabbed `Deck stats` bottom sheet
- `src/components/deck-rail/DeckMenu.tsx` — added optional `Auto-Categorize` menu item when uncategorized cards exist on phone
- `src/components/AddCardSearch.tsx` — added `layout="sheet"` mode with full-width search, clear button, `Add to Maybeboard` switch, and in-flow suggestion list
- `src/components/CardsTab.tsx` — condensed the phone toolbar to search + `Display` sheet, added the floating `+ Add card` pill and `Add card` sheet, and wired controlled Auto-Categorize open state
- `src/app/decks/[id]/page.tsx` — connected the phone `DeckMenu` Auto-Categorize action to `CardsTab`
- `src/components/deck-rail/DeckRail.test.tsx` — added phone `Stats` pill and tabbed `Deck stats` sheet test
- `src/components/deck-rail/DeckMenu.test.tsx` — added `Auto-Categorize` menu item test
- `src/components/CardsTab.mobile.test.tsx` — added mobile toolbar, Display sheet, floating `+ Add card` sheet, and Auto-Categorize tests
- `docs/oracle/mockups/mobile-deck-toolbar-options.html` — interactive HTML mockup comparing the current 5-row header and the 3 condensed options

## New decisions made (need owner confirmation)
- None (implemented owner-selected Option 2 with Option A's labeled `+ Add card` floating pill).

## Assumptions
- On phones, choosing "List" inside the Display sheet maps to the existing single-column grouped list (`groups` mode), matching how desktop Categories/Table views behave on narrow screens.

## Challenges to locked decisions
- none

## Open questions
- None.

## Verification
- `npx tsc --noEmit` — passed (exit code 0)
- `npx vitest run --exclude ".worktrees/**" src/components/deck-rail/DeckRail.test.tsx src/components/deck-rail/DeckMenu.test.tsx src/components/AddCardSearch.test.tsx src/components/CardsTab.mobile.test.tsx src/components/CardsTab.type-group.test.ts src/components/CommanderActionsOptimistic.test.tsx "src/app/decks/[id]/page.test.tsx"` — 7 test files passed, 66 tests passed
