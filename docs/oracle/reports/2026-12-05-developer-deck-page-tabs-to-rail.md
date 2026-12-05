# Report: deck-page-tabs-to-rail
Role: Developer
Status: DONE
Task as received:
1. "Now i want to try to remove the top tab menu from the card details page: Move the picklist to a button in the deck card count section of the side rail. This will only appear if there are cards to be picked. Combos needs its own section in the side rail with a count of combos at each card qty. Analysis needs to be somewhere around the mana curve section. Put the build type inside the deck settings menu. Make the deck settings modal look more like the new designs we have for the dropdowns on the collection page. More dense. Each of these pages needs a <- Back to deck link at the top"
2. "the card lists are not filling the screen. I feel in this scenario there should be three columns."
3. "Replace the + add generic basic button with a roll up basics switch. Have it to the left of the caret."
4. "Replace the edit buttons in the side bar with View >"

## Summary for the owner
The deck page no longer has a tab bar. Picklist, Combos and Analysis now open from the side panel, and each has a "← Back to deck" link at the top. Build type has moved into a tighter Deck settings window. Card lists now fill the screen with three columns on wide screens. The Land section has a "Roll up basics" switch. The side panel "Edit" buttons now say "View >".

## Changed files
- src/app/decks/[id]/page.tsx — tab bar removed; the page shows a view chosen by `?view=` (old `?tab=` links still work), with Back to deck and a title
- src/lib/deck-view.ts (+ test) — view helpers, "cards to pick" count, combo-size table rows
- src/components/deck-rail/RailNavLinks.tsx (new) — Picklist button and view links
- src/components/deck-rail/RailCombos.tsx (new) — Combos rail section with a counts table
- src/components/deck-rail/DeckRail.tsx, RailCards.tsx, RailCurve.tsx — wiring: Picklist button, "Full analysis >" under the curve, ⋯ menu beside the deck name
- src/components/deck-rail/DeckMenu.tsx — "Deck settings" menu item
- src/components/deck-rail/RailEditLink.tsx, RailHealth.tsx, deck-strategy/StrategyBlock.tsx — "View >" label
- src/components/BuildSelector.tsx — compact "Build type" field for the settings window
- src/components/deck-strategy/DeckSettingsHost.tsx, DeckSettingsWindow.tsx, StrategyWindow.tsx, DeckHealthTab.tsx — build field in settings; denser styling to match the Collection popovers
- src/components/CombosPanel.tsx, PicklistV2.tsx — shared data queries so the rail can show counts
- src/components/CardsTab.tsx — columns fill the width (up to 3)
- src/components/card-list/CardListSection.tsx — header controls slot to the left of the caret
- src/components/CardGroupSection.tsx (+ rollup test), src/hooks/useRollUpBasics.ts — Roll up basics switch and rolled-up rows
- src/components/AddCardSearch.tsx (+ test) — generic basics can be added from Add card
- Tests updated: page.test.tsx, DeckMenu.test, DeckRail.test, railBreakpoint.test, StrategyBlock.test, DeckSettingsWindow.test, VersionHistoryPanel.test

## New decisions made (need owner confirmation)
- Combos rail table: one row per combo size (2, 3, 4+ cards). The columns are "In deck" (complete) and "1 card away".
- The Picklist button counts cards you own that still need picking: available, needs moving, or in hand. Cards you don't own are not counted.
- Analysis is a "Full analysis >" link under the mana curve.
- The ⋯ deck menu moved into the side panel beside the deck name, with a new "Deck settings" item. On a phone you expand the summary first.
- The build suggestion pop-up no longer appears when the page loads. Build type is only shown in Deck settings.
- Three columns on wide screens replaces the earlier "2 columns" layout decision (commit a76bd75).
- Roll up basics: rolled rows are read-only (switch it off to edit single printings). The setting is remembered on this device for all decks.
- "+ Add generic basic" is gone. To add a generic basic, type a basic land's name in Add card and pick the "Generic basic" option.
- "View >" on Strategy and Deck health still opens the Deck settings editor, because there is no read-only view.

## Assumptions
- "Card details page" means the deck detail page.

## Challenges to locked decisions
- none (the 2-column layout was a recent change, not a locked decision)

## Open questions
- See decisions above.

## Verification
- `npx tsc --noEmit` — clean
- eslint on changed files — 0 errors (warnings were already there)
- vitest related suites (excluding .worktrees) — all passed (final run: 12 files, 151 tests; earlier wider run: 22 files, 247 tests)
- Browser checks with Playwright against localhost:3000, deck 792901206:
  - no tabs
  - 3 columns at 1920px and 2 at 1280px
  - rail shows the View links, Full analysis and the Picklist button
  - Roll up rows show (for example) "15 Swamp, 4 printings"
  - Deck settings shows Build type ("Aristocrats")
  - Picklist, Combos and Analysis each show Back to deck
  - at 390px the phone summary works
  - no page errors

## Follow-up: sleeved icon on rolled-up basics
Task as received: "When the lands are rolled up they should still have an icon to indicate if they have been sleeved or not."
- Each rolled-up basic row now shows a sleeved icon: green tick = all copies sleeved; amber half-filled circle = some sleeved (hover says, for example, "30 of 38 sleeved"); amber ◇ = none sleeved (planned).
- Printings count as sleeved by their own lifecycle; generic copies count by the generic line's sleeved switch.
- Verification: tsc clean; eslint 0 errors; vitest 5 files / 22 tests passed (new test covers all three states); browser at deck 792901206 shows "All 3 sleeved" (Island) and "All 15 sleeved" (Swamp). The partial and none states were only checked in tests, because this deck has none.

## Follow-up: hover preview shows only the card
Task as received: "When I hover a card name and the card pops over just show the card, so not have it on a background with padding. This is for everywhere in the app."
- The shared hover preview (used by the deck, collection, picklist, reconcile, combos gaps, import, commander and status popover screens) no longer has the dark panel, border, padding or shadow box. It shows the card with rounded corners and a soft shadow on the card itself. Positioning and edge-flipping are unchanged.
- The partner commander two-card preview lost its thin border. The small image popover in the card thumbnail component lost its ring outline.
- The ownership/price strip (only shown for cards mentioned in the chat panel) still appears under the card as its own small dark pill.
- The phone tap preview is a full-screen viewer, not a hover popover, and is unchanged.
- Verification: tsc clean; eslint 0 errors; vitest 3 files / 15 tests passed (new test checks for no frame styling); browser hover on the deck page shows only the card (frame background transparent, 0 border, 0 padding).

## Follow-up: rolled-up basics show total value
Task as received: "The rolled up view should have the sum total of the card value like any other row, not the number of printings. Everything should be in line."
- The "N printings" text is replaced by the total value of all rolled-up copies (each printing's price × its quantity). It uses the same price column, format and width as other rows. Generic basics have no price, so they add nothing.
- The sleeved icon sits in the same column as other rows' status icons. A spacer stands in for the actions button that other rows have.
- The printings count and generic count moved into the tooltip on the land name.
- Verification: tsc clean; eslint 0 errors; vitest 23 tests passed (new price test). In the browser at 1920px, the Island and Swamp price right edges and icon left edges match the other land rows exactly (price right 1323px, icon left 1331px).

## Follow-up: phone Decks page tiles and top bar
Task as received: "For mobile view: - Reduce the padding above the card name text - Reduce the card radius - Reduce the size of the icons on the card corners - Remove the oracle bar at the top and the search"
- These changes are phone-only; desktop is unchanged.
- Deck tiles: less space above the name (16px → 6px). Corners are rounder-less (about 22px → 12px). The status badge shrinks from 24px to 16px and the import-conflict badge shrinks to match.
- The phone top strip (Oracle logo and search) is removed, so pages start at the top. An invisible spacer keeps content clear of the notch on notched phones.
- Search is now the first item in the bottom bar's More sheet. On phone the logo's link home is covered by the Decks tab.
- No sticky headers or side panels depended on the strip's height (searched; none found).
- Verification: tsc clean; eslint 0 errors; vitest 36 tests passed (new tests: no top strip, Search from More). In the browser at 390px there is no header, tile radius is 12px, the badge is 16px, the name top padding is 6px, and Search from More opens the search dialog. At 1440px the tile radius and 24px badge are unchanged.
