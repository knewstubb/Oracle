# Report: phone-card-details-audit (Gate 2)
Role: Architect (run by Gene's session at the coordinator's request; read-only)
Status: DONE
Task as received: "Brad approved the brief (Gate 1), including the assumption that the overlay applies on screens under 768px wide ("Yes"). Please proceed per docs/oracle/process.md: record the approval in the brief, then do Gate 2 (read-only architecture audit: confirm the audit notes, list what will be deleted/changed, risks, and a proposed build plan) and Gate 3 (an interactive HTML phone mockup of the overlay …). … Do NOT build the feature in app code."

Brief: `docs/oracle/briefs/phone-card-details.md` (approved 2026-12-07).

## Summary for the owner
Everything the overlay needs to show already exists in the app; nothing about how data is stored has to change. The main work is moving the phone action list (edit, wishlist, move to Maybeboard, remove) out of each list row so the overlay can use it for whichever card is showing, and building one shared "order of cards on screen" so swiping always matches the list. The build is planned as four slices you can see one at a time.

## What already exists (confirmed)
- **Card window (desktop and phone today).** One dialog with a picture rail, header, tabs Overview / Printings / Copies / Rulings, and a "card left the deck" message. Under 640px it already goes full screen with a small picture strip. [Confirmed: src/components/card-details/CardDetails.tsx, CardDetailsShell.tsx]
- **Host above the list.** `CardDetailsProvider` keeps the open card id in its own state, so a category change that moves or unmounts the row does not close the window. It finds the card by id in `cards`, which is raw deck data. [Confirmed: src/components/card-details/CardDetailsProvider.tsx, src/components/CardsTab.tsx line ~611]
- **Phone row behaviour.** Under 768px, a row is wrapped in `SwipeRow` (swipe for Wishlist / Remove) and a tap opens a per-row `BottomSheet` with price, Card details, Edit card instance, wishlist, Move to/from Maybeboard and Remove. The name button's own click is disabled on phones so the whole-row tap wins. [Confirmed: src/components/CardGroupSection.tsx ~lines 299–301, 411, 565–596]
- **Data per card.** The list row already has name, quantity, set code, set name (`edition_name`), rarity, requested finish, price and picture id. Collector number, finish-correct price, Why, and printings come from the Overview read (`prefetchDeckOverview` / `useDeckOverview`, 30s fresh). Copies/Printings and Rulings load per card after the Overview. [Confirmed: src/components/CardGrid.tsx `DeckCard`, src/components/card-details/useCardDetailsData.ts, src/lib/card-details/load.ts]
- **Why it's here** autosaves after a pause and also sends on unmount, page hide and tab switch. [Confirmed: src/hooks/useAutosave.ts ~190–205, src/components/card-details/OverviewTab.tsx ~217–256]
- **Category editor** (main select, "also in" chips, add from deck) is in the Overview tab. [Confirmed: OverviewTab.tsx ~82–160]
- **Status badge.** `CardSlotBadge` already draws the Planned headline (D-025), Proxy and Couldn't check. [Confirmed: src/components/CardSlotBadge.tsx usage in CardDetails.tsx]
- **Bottom bar** is part of the page layout; the shared dialog backdrop is full-screen and already dims and blocks it (answer 6 needs no extra work). [Confirmed: src/components/AppNav.tsx ~226, src/components/ui/dialog.tsx ~35]

## Brief audit notes: confirmed or corrected
All notes in the brief are confirmed, with these additions:
- **Maybeboard rows** on a phone are rendered by the same `CardGroupSection` (one section named Maybeboard), so they get the same row tap and land-row split. [Confirmed: src/components/CardsTab.tsx ~1004]
- **Collector number is not in the list data**, only in the Overview read. On the first frame after a swipe the printing line shows set symbol, set name and finish; the collector number fills in when the Overview arrives (prefetching neighbours makes this near-instant). [Confirmed: CardGrid.tsx, load.ts]
- **List price vs finish price.** The list's `price_usd` is the card's normal price; the card window picks the price for the slot's finish. The overlay should show the Overview price once loaded and the list price before that, so a foil may briefly show the normal price. [Approximate] Recommend a skeleton for price until the Overview arrives (D-030: no confident wrong answer).
- **No automated end-to-end test** covers the phone sheet or card window today; the unit tests in CardDetails.test.tsx cover the desktop window. [Confirmed: tests/e2e, src/components/card-details/CardDetails.test.tsx]

## Locked decisions touched
- D-012 (colour plus label/icon), D-014 (quiet default, loud exception), D-025 (Planned headline), D-030 (failed checks visible). All satisfied by reusing `CardSlotBadge`. None in conflict.

## What will be deleted or changed
Deleted when the feature ships (same task, per process Gate 4):
- The per-row phone `BottomSheet` in `UnifiedCardRow` as a separate surface. Its content moves to the overlay's "⋯" sheet.
- The sheet's "Card details" item and the price line: the overlay already is the card details and shows the price (see decision D1 below).
- The card window's inline Remove / Keep confirmation on phones (the overlay uses one confirmation, answer 5). Desktop keeps its own.

Changed:
- `CardsTab` passes the on-screen order (ordered id list) to the provider, built by a new pure function.
- `CardDetailsProvider` opens the new phone overlay under 768px and the existing window otherwise; it snapshots the order on open.
- `UnifiedCardRow`: phone tap opens the overlay instead of the sheet. Edit card instance, wishlist toggle, Move to/from Maybeboard and the remove confirmation move into a shared "deck card actions" piece that both the desktop row menus and the overlay use.

Unchanged: desktop window, collection card details, Gallery view, `SwipeRow` swipe actions, land rows, `MobileCardPreview` fallback (used only when no provider is present).

## Risks
1. **Lifting row actions** touches the most-used component on the deck page. Mitigation: slice 2 does only the lift, with desktop behaviour checked before any overlay work.
2. **Order drift** if the order is computed separately from rendering. Mitigation: one pure function, unit-tested against grouping, sort, search, companions, folded groups, Maybeboard and skipped basic lands.
3. **Gestures.** Sideways carousel inside a vertically scrolling panel; iOS edge-swipe "back". Mitigation: CSS scroll-snap on the carousel only, `overscroll-behavior: contain`, start swipe a few pixels in from the edge; real-device check by the Tester.
4. **Why text on swipe.** Unmount sends pending text, but a failure after unmount has nowhere to show. Mitigation: flush before the slide changes and show a toast on failure.
5. **Remove then advance.** Optimistic removal changes the live list; neighbours come from the snapshot, so advancing is stable. Undo does not exist (unchanged).
6. **No separate test account** (process Gate 4): saves from the overlay are flagged untested until one exists.

## Proposed build plan (each slice shown to the owner before the next)
1. **Swipe order, no visible change.** Pure ordering function plus unit tests; `CardsTab` passes the ordered ids to the provider. Done when tests cover every ordering rule in the brief.
2. **Shared card actions, no visible change.** Move Edit card instance, wishlist, Move to/from Maybeboard and the remove confirmation out of the row into one shared piece; rows keep working on desktop and phone. Done when the desktop menus and phone sheet behave exactly as before.
3. **Overlay, single card.** Phone row tap opens the overlay: scrim, header (close, n / total, ⋯), big picture, details, folded rows, ⋯ sheet. Old row sheet deleted. No swipe yet. Done when the owner can open, read, edit Why and Category, use ⋯ and close on a phone.
4. **Swipe.** Carousel with peeking neighbours, stop at ends, details update on settle, neighbour prefetch, order snapshot, Maybeboard label, card-left-the-deck state, remove then advance. Done when the owner's click-through of brief scenarios 1–6 passes on a real phone.

Roles: Developer for 1–4, Tester after 3 and 4. No migration. No contract change.

## New decisions made (need owner confirmation)
- D1. The "⋯" sheet drops "Card details" and the price line (the overlay already shows both). It keeps Edit card instance, Add to / Remove from wishlist, Move to / from Maybeboard, Remove from deck, in today's order.
- D2. The one remove confirmation is today's "Remove card?" pop-up (Cancel / Remove), on top of the overlay.
- D3. Price shows a loading shimmer until the finish-correct price arrives, rather than briefly showing the normal price.

## Assumptions
- The overlay is built as a new phone-only component; the shared card window shell is not modified.

## Challenges to locked decisions
- none

## Open questions
- D1–D3 above, plus the mockup's design questions (in the Gate 3 report).

## Verification
- Read-only review of the files cited above; `grep` for tests referencing the sheet and window. No code run, no data read.
