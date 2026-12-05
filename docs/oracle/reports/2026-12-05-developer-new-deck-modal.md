# Report: new-deck-modal
Role: Developer
Status: DONE
Task as received: "When I press New Deck i want a modal to open to enter Name, format, commander name (If required), bracket (optional). Remove the existing new deck functionality with the suggested commanders"

## Summary for the owner
Every "New deck" button (Decks top bar, left + , phone bottom +, empty states, phone filter sheet) now opens one small window asking for Name, Format, Commander (only for Commander format) and Bracket (optional). Create makes the deck and opens it. The old full-page commander-suggestions screen is gone; old /decks/new links go to the Decks page and open the window.

## Changed files
- src/components/NewDeckModal.tsx — rewritten: single form dialog (bottom sheet on phone), commander search, bracket
- src/contexts/NewDeckContext.tsx — provider + useNewDeck(); mounted in providers.tsx so the nav + works on every page
- src/components/AppNav.tsx — rail and phone + are buttons that open the modal
- src/app/page.tsx — buttons use the shared modal
- src/app/decks/new/page.tsx — now only redirects to / and opens the modal
- tests: NewDeckModal.test.tsx (new), AppNav.test.tsx, page.test.tsx, page.reorder.test.tsx

## Deleted
- src/components/CommanderGrid.tsx, src/components/CommanderCard.tsx (only used by the old page)
- src/app/api/commanders/featured, src/app/api/commanders/search (only used by the old page)
- old multi-step NewDeckModal (format > method > details) and the old /decks/new page body

## Kept (still used or not part of this flow)
- /api/decks/create (the modal uses it); /api/scryfall/commanders (modal commander search)
- /api/commanders/eligible, [id]/builds, [id]/insights, names — not used by the deleted page; eligible is used by the commander picker; left alone
- ColorIdentityFilter (collection toolbar), commander-resolver (script), edhrec-client (targets)

## New decisions made (need owner confirmation)
- Bracket is only offered for Commander (the only format with a commander); saved via the existing strategy-window API after creation. Bracket 5 may fail to save (stored data stops at 4 per existing code); the deck is still created and a warning shows.
- Commander must be picked from the search list (needed for colours/ID).

## Assumptions
- "Formats needing a commander" = hasCommander in format-config (Commander only).

## Challenges to locked decisions
- none

## Open questions
- none

## Verification
- tsc --noEmit — clean; eslint on changed files — 0 errors (existing warnings only)
- vitest run src — 336 files passed
- Browser (desktop, localhost:3000): opened from left +, searched Atraxa, created a Commander deck with bracket 3, landed on the deck page showing commander and bracket 3; deck deleted afterwards. /decks/new redirected to / with modal open.
- NOT verified in browser: phone width (the app blocks framing and the browser panel can't be resized); phone sheet only covered by a unit test. Bracket 5 not tried live.
