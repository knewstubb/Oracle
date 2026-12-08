# Report: printing-swap-art
Role: Developer
Status: DONE
Task as received: Brad: "When I changed printings in a deck I ended up with this view of two cards. I want the card and background to update. Also, the cards in the swap printing screen should be smaller and it should indicate which copies I own"

## Summary for the owner
After you change a commander's printing, the deck header and the blurred background now follow the new printing and show a single image. The "Choose Printing" screen has much smaller cards (about nine per row on desktop) and shows "Own N" with the finishes on printings you own; the current printing keeps a tick and purple outline.

## Changed files
- src/lib/commander-card-flag.ts — `commanderArtIds` (art comes from the commander card itself) and `syncDeckCommanderArt` (keeps the deck's stored commander picture in step)
- src/app/decks/[id]/page.tsx — header, rail and background use `commanderArtIds`
- src/app/api/decks/[id]/cards/[cardId]/route.ts, src/app/api/cards/update-printing/route.ts — sync deck art when the primary commander's printing changes (update-printing also gained the missing owner check)
- src/components/PrintingPicker.tsx — compact auto-fill grid, "Own N" badge + finishes, `summariseOwnedCopies`
- src/components/CardGroupSection.tsx — passes current printing and copy counts to the picker
- src/lib/commander-card-flag.test.ts, src/components/PrintingPicker.test.ts — focused tests

## Root cause
[Confirmed: src/app/decks/[id]/page.tsx] Header and background read `decks.commander_scryfall_id`, which a printing swap never updated; the second image was any commander card whose printing differed from that stale value, i.e. the new printing of the same card. Live data for Ish-man already showed the mismatch (deck value 8a4eed16…, card 1dfb80fd…).

## New decisions made (need owner confirmation)
- none

## Assumptions
- Phone "Edit printing" is the card-details Printings tab, which already lists "You own" per printing and finish; left unchanged.

## Challenges to locked decisions
- none

## Open questions
- none

## Verification
- tsc --noEmit — clean
- vitest on commander-card-flag, PrintingPicker, api/cards, api/decks card routes — pass; eslint — no new warnings
- Playwright on live deck, 1440 and 390 wide: header art and background are one image, the card's current printing; picker is compact with current printing marked
- Not verified: "Own N" badge visually (Isshin has no owned copies; unit-tested), the swap-then-update flow end to end (avoided writing to real data), phone picker. Screenshots are in the session files folder.
