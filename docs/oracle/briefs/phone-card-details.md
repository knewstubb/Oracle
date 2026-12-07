# Brief: Card details on a phone (swipeable overlay)

Status: APPROVED (Gate 1) by the owner on 2026-12-07, including the under-768px width rule. Gate 2 audit: `docs/oracle/reports/2026-12-07-architect-phone-card-details-audit.md`. Gate 3 mockup: `docs/oracle/mockups/phone-card-details.html`. Date: 2026-12-07. Task size: medium-large.
Behaviour below was approved by the owner in chat on 2026-12-07 (reference: a ManaBox screenshot the owner shared; not stored in the repo). Desktop is unchanged.
Audit notes are included at the end because the owner asked for the technical points to be checked now; a separate Gate 2 audit report is still expected before design.

## Scenarios
1. **Look up a card while building.** Who: the owner, on a phone. When: scrolling a deck list. Has: a card row they want to know more about. Wants: tap the row, see the card big with its key facts, close and carry on scrolling exactly where they were.
2. **Flick through the deck.** Same, but the owner wants to look at card after card. Wants: swipe left or right to go to the next or previous card in the order they see on screen (for example: grouped by Category, sorted by name, searching "dragon" means swiping only through the dragons in that order). The header shows "4 / 12". Folded groups and the Maybeboard are included; basic land rows are not (see answers 1–3).
3. **Fix a card while flicking.** The owner notices a card is in the wrong category or needs a "Why it's here" note. Wants: change it in the overlay without losing their place, even though the change moves the card to another group in the list behind.
4. **Act on a card.** The owner wants the things today's row-tap sheet offers (price, Card details, Edit card instance, wishlist, move to or from Maybeboard, remove). Wants: tap "⋯" in the overlay header and get the same list.
5. **Dig deeper.** The owner wants copies, other printings or rulings. Wants: scroll down to folded rows (Copies, Printings, Rulings, Remove from deck) and open the one they need.
6. **A card disappears.** While the overlay is open, the card is removed (for example by Claude or on another device). Wants: the overlay says the card isn't in the deck any more, exactly as today, rather than silently jumping to another card.

## Owner decisions (approved 2026-12-07)
- Phones only. Tapping a card row opens the card details as an overlay above the deck list: dimmed background, the list visible but not tappable behind it, closes on a tap outside the card panel or on an explicit close button. The bottom navigation stays visible and not tappable.
- Today's row-tap sheet moves to a "⋯" button in the overlay header. Its actions do not change.
- Horizontal swipe goes to the next or previous card, in the order the list is showing (its current grouping, sort and search), not stored order. It stops at both ends (no wrap). The header shows the position, "n / total".
- The card picture is a sideways carousel that snaps: the current picture large (about three quarters of the screen width, card shape), the previous and next pictures peeking about 48px in at the left and right edges. At the first or last card that side is empty. Only the current card and its two neighbours load pictures.
- Below the picture, changing when a swipe settles:
  - card name, with "×N" only when there is more than one (the − / + control for basic lands is not in this slice, answer 3);
  - printing: set symbol, set name, collector number, finish;
  - price each;
  - a status badge only for exceptions (Proxy, Planned with what could fill it, Couldn't check); nothing for a normal owned original in the deck (answer 4);
  - "Why it's here" (today's autosaving field, 200 characters max);
  - Category: the main category plus "also in" chips, changed behind an Edit button.
- Further down, folded rows: Copies, Printings, Rulings, Remove from deck. They reuse what the current tabs show. The panel scrolls up and down; the picture carousel scrolls sideways.
- Out of scope for this slice: a non-swipe way to move between cards (for screen readers or keyboard).

## What must never happen
- Swiping changes or saves anything. A swipe only changes which card is shown.
- Typing in "Why it's here" and then swiping loses the text. It must save (or say clearly that it couldn't) before or as the card changes.
- A category change reshuffles the swipe order while the overlay is open, so the next card is suddenly a different one.
- The overlay shows another card's details under this card's name (for example the price or Why of the previous card after a quick swipe).
- A failed lookup shows as a confident answer (D-030): a status that couldn't be checked must not appear as "owned" with no badge, or as Unowned.
- Any change to the desktop card window, or to the collection's card details.
- The list behind loses its scroll position when the overlay closes.

## Words (to add to `docs/oracle/specs/vocabulary.md` when approved)
- **Card overlay** (phone): the swipeable card details panel that opens over the deck list. On desktop the same information stays in the **card window**.
- **Swipe order**: the cards in the order the deck list was showing when the overlay opened, including folded groups and the Maybeboard, excluding basic land rows.
- Note: the owner's wording "role" maps to the existing **Category** (main plus "also in"). The vocabulary spec proposes retiring "role", so screens should say Category.

## Owner answers (2026-12-07)
Brad answered the six Gate 1 questions on 2026-12-07 ("1. Yes, include maybeboard. 2. Yes. 3. Lets skip this for now. 4. Yes. 5. Yes. 6. Yes"). All are now owner decisions; the options he did not choose are not repeated here.
1. **Maybeboard is in the swipe order (A).** Maybeboard cards come after the main list, in the order they are shown. Example: 99 main cards and 6 Maybeboard cards; the first Maybeboard card is "100 / 105". Gate 3 design may add a small "Maybeboard" label so the change of section is clear.
2. **Folded groups are in the swipe order (A).** Folding a group only saves space in the list; its cards are still swiped through.
3. **Basic lands are left out of this feature (C).** Basic land rows (generic, specific-printing and rolled-up) keep today's behaviour, are not stops in the swipe order, and the − / + control is dropped from this slice. Example: grouped by Category, a Lands group with Command Tower, 12 Islands and Reliquary Tower; swiping goes Command Tower → Reliquary Tower, and the Island row is skipped. Non-basic lands are normal cards and are included.
4. **Status badges (A).** Show the same one-line badge the list row shows for every Planned card (for example "Planned · Unavailable, in Korvold"), Proxy for a proxy in the deck, and "Couldn't check" whenever the check failed. Nothing for a normal original in the deck.
5. **Removing (A).** The "⋯" Remove and the folded "Remove from deck" row use one confirmation. After removing, the overlay moves to the next card (or the previous one at the end of the order) and shows "Removed Sol Ring". If the removed card was the only one left, the overlay closes.
6. **Bottom navigation (A).** The bottom bar is dimmed with the rest of the page and cannot be tapped while the overlay is open.

## Not in this feature
- Desktop card window, collection card details, and the Gallery (card picture) view: on a phone, the Gallery tiles do not open card details today and will not in this slice.
- Swipe-to-act on list rows (Wishlist / Remove) stays as is.
- A non-swipe way to change card (screen reader, keyboard).
- Undo for remove (there is none today).
- Basic land rows (generic, specific-printing and rolled-up) and the − / + control for lands: they keep today's behaviour and are not in the swipe order (answer 3). Candidate for a later slice.

## Audit notes (for Architect, Designer and Developer; owner can skip)
Findings, each tagged.
- **Phone detection.** Rows use `useIsMobile(768)` (under 768px) for the tap-for-sheet behaviour, and the name button's `onClick` is `undefined` on phones so the whole-row tap (via `SwipeRow onTap`) opens the sheet. [Confirmed: src/components/CardGroupSection.tsx] The existing card window switches to its phone layout at under 640px (Tailwind `max-sm`), so 640–767px currently gets the row sheet but the desktop-shaped window. [Confirmed: src/components/card-details/CardDetailsShell.tsx] Assumption: the overlay uses the same under-768px rule as the row tap.
- **The sheet's actions live in each row.** Edit card instance, the delete confirmation, wishlist toggle and Move to/from Maybeboard are state and handlers inside `UnifiedCardRow`. [Confirmed: src/components/CardGroupSection.tsx] Once the overlay can show a card other than the one tapped (after a swipe), and the tapped row can unmount (category change), these must be lifted to the provider level or the overlay. This is the largest piece of rework.
- **Provider receives data order.** `CardsTab` passes `cards={cards}` (raw deck data, unsorted, unfiltered) to `CardDetailsProvider`, which only looks up the open card by id. [Confirmed: src/components/CardsTab.tsx, src/components/card-details/CardDetailsProvider.tsx] There is no display-order list anywhere today.
- **Display order is built in several places, not one list.** To build the swipe order the Developer must reproduce, in this order: `groupedCards` (search filter, then `sortCards`, then `applyGrouping`, commander group first, companions appended to the Commander group); then, inside each `CardGroupSection`, rolled-up basics, then generic land rows, then specific-printing land rows, then normal cards (lands are pulled ahead of other cards in their group; basic land rows are skipped per answer 3, so only normal cards from each group are taken); then the Maybeboard section (raw data order, not sorted or search-filtered; included per answer 1). Basic lands are also pre-rolled in `CardsTab` (`rolledUpCards`), where the rolled entry keeps the first entry's id with a summed quantity. [Confirmed: src/components/CardsTab.tsx, src/components/CardGroupSection.tsx] Recommendation: one pure, unit-tested function that returns the ordered id list from the same inputs, used by both rendering and the overlay, so they cannot drift.
- **Groups view on a phone is one column.** Columns are `floor((width + 16) / (390 + 16))`, so under 768px it is one column and group order equals screen order. [Confirmed: src/components/CardsTab.tsx `UnifiedGroupsLayout`] If ever two columns, reading order would differ from `groupedCards` order.
- **Snapshot the order on open.** A category save goes through `categoryMutation` and re-groups the list, which would move neighbours. The overlay should copy the ordered id list when it opens and keep it until closed; card data (name, price, Why) still reads live by id so edits show at once. [Approximate]
- **Collapsed groups** are local state inside `CardListSection`, invisible to `CardsTab`. Answer 2 includes folded groups, so this state does not need lifting. [Confirmed: src/components/card-list/CardListSection.tsx]
- **Land rows don't open details.** `RolledUpBasicRow`, `GenericLandRow` and `SpecificLandRow` have no card-window hook, and each stands for several `deck_cards` ids. [Confirmed: src/components/CardGroupSection.tsx] Answer 3: out of scope; the ordering function skips these rows (generic slots and basic lands with a printing, the same test `CardGroupSection` uses) and their phone behaviour does not change.
- **Prefetch for neighbours.** `prefetchDeckOverview(queryClient, deckId, cardId)` exists and is exposed as `prefetch` on the provider; it skips fresh data (30s stale time). Call it for the previous and next id when a card settles. Copies/Printings and Rulings load per card after the Overview; they need not be prefetched for neighbours. [Confirmed: src/components/card-details/useCardDetailsData.ts]
- **"Card left the deck".** `CardDetails` receives `card` undefined when the id is no longer in `cards` and shows "This card isn't in this deck any more." with Close, using the remembered name. [Confirmed: src/components/card-details/CardDetails.tsx] Keep this; decide in design whether swiping is still allowed from that state (recommendation: yes, the neighbours come from the snapshot).
- **Two remove paths.** The row's remove is optimistic with a pop-up confirm and rollback; the card window's remove has an inline Remove / Keep and closes on success. [Confirmed: CardGroupSection.tsx, CardDetails.tsx] Answer 5: one confirmation for both, then advance to the neighbour from the snapshot (close if none is left).
- **Why it's here** saves through `useAutosave`, which sends pending text when the field unmounts. [Confirmed: src/hooks/useAutosave.ts] Swiping will unmount it, so text should save; a failure on unmount has nowhere visible to report, so the Tester must check a failed save while swiping. The field shows only when `data.whyAvailable` is true. [Confirmed: src/components/card-details/OverviewTab.tsx]
- **Category editor** already exists in the Overview tab (main category select, "also in" chips with add/remove). The overlay puts it behind Edit. [Confirmed: OverviewTab.tsx]
- **Status values.** Slot status has nine values (original, proxy, in_hand, available, alternate, claimed, unowned, generic_land, failed) plus lifecycle planned / sleeved; the provider maps `generic_land` to `original`. [Confirmed: src/lib/card-status.ts, CardDetailsProvider.tsx] `CardSlotBadge` already renders the right badge; answer 4 says when.
- **Printings preview changes the picture.** Hovering a printing sets `previewId`, which replaces the shown image. In a carousel this must change only the current slide. [Confirmed: CardDetails.tsx]
- **Shared shell.** `CardDetailsShell` is also used by the collection card details. [Confirmed: src/components/card-details/CollectionCardDetails.tsx] The phone overlay should be a new phone-only component, not a change to the shell, to keep desktop and collection unchanged.
- **Bottom navigation** is part of the page layout (not floating). The current dialog backdrop is `fixed inset-0 z-50`, so it already covers and blocks the bar; answer 6 needs no change. [Confirmed: src/components/AppNav.tsx, src/components/ui/dialog.tsx]
- **Gallery view** tiles have no card-window hook. [Confirmed: src/components/CardsTab.tsx `GridView`]

Locked decisions touched: D-014 (quiet default, loud exception; supports the badge rule), D-025 (Planned headline), D-030 (failed checks visible). None in conflict.

Risks
- Lifting row-owned actions into the overlay touches the most-used component on the deck page; regressions on desktop are possible. Slice it so the desktop path is untouched.
- Display order duplicated in two places would drift; one shared function is required.
- Gesture conflict: horizontal carousel swipe versus vertical panel scroll and the browser's edge-swipe "back" on iOS. Needs real-device testing (Tester).
- No separate test account yet (process Gate 4): saving Why or categories from the overlay must be flagged untested until one exists.

## Next step
Approved 2026-12-07, including: the overlay applies to screens under 768px wide, the same width at which tapping a row opens today's sheet. Next: Gate 2 audit (Architect, read-only) confirms the notes above and lists what will be deleted (the phone row-tap sheet as a separate surface), then Gate 3 mockup (Designer).
