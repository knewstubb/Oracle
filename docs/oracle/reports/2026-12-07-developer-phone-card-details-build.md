# Report: phone card details build
Role: Developer
Status: DONE
Task as received: Build the phone-only card details overlay for the deck page, following the approved brief, audit and mockup ("This is good. Lets build it").

## Summary for the owner
On a phone, tapping a card in a deck now opens a panel over the deck with the card art you swipe sideways, and its details underneath. It shows n / total, stops at the first and last card, and includes the Maybeboard after the main list. The old row-tap sheet is gone; the desktop window is unchanged. Not tried on a real phone, and saving a Why note or category was not exercised.

## Changed files
- src/lib/card-details/swipe-order.ts (+ .test.ts) — swipe order (list as displayed, Maybeboard last, basic land rows skipped), end-stop logic
- src/components/card-details/PhoneCardOverlay.tsx (+ .test.tsx) — the overlay
- src/components/card-details/CardDetailsProvider.tsx — phone (<768px) shows the overlay, otherwise the desktop window; order snapshotted on open
- src/components/card-details/OverviewTab.tsx — Why field and category block reusable
- src/components/CardsTab.tsx — builds and passes the swipe order
- src/components/CardGroupSection.tsx — old phone row sheet removed; row tap opens the overlay
- src/components/RemoveCardDialog.tsx — the single "Remove card?" pop-up, shared by rows and overlay
- docs/oracle/reports/screens/ — five screenshots (open, last card, ⋯ sheet, Maybeboard, desktop unchanged)

## New decisions made (need owner confirmation)
- Tapping the dimmed bottom bar closes the panel (it does not navigate). Same as tapping the scrim.
- Category is shown as a line with Edit; Why is its own field. Exception badge only for Planned / Proxy / Failed.

## Assumptions
- The phone breakpoint is under 768px (as decided). Between 640 and 767px the overlay is used instead of the old full-screen window.
- "Move to deck" from the Maybeboard puts the card in "Other" (same as today's row menu).

## Challenges to locked decisions
- none

## Open questions
- A Why note edited and then swiped away saves in the background; if that save fails there is nowhere to show the error (audit caveat). A toast would fix it.

## Verification
- npm run typecheck — pass
- eslint on card-details — 0 errors
- vitest (src card-details + swipe-order) — 98 pass, 1 fail. The failure (Why save retry in CardDetails.test) fails identically on the code before my changes.
- vitest run from the repo root also picks up .worktrees copies, which fail on a duplicate-React problem; unrelated.
- Browser, 390x844 touch emulation, real deck "TEST A" (59 cards) on the running dev server, real data: open from row (1 / 59), swipe next/prev one card at a time, no wrap at either end, only current ±1 images drawn, price shown, ⋯ sheet has no "Card details" or price, scrim tap closes, Maybeboard tag at the boundary, bottom bar tap does not navigate, Remove asks once then lands on previous card at the end (58 / 58), desktop 1280px shows the old window and no overlay.
- Remove was checked with the delete request intercepted (no card was really deleted), so the server-side delete via the overlay is not verified; it uses the same code as row removal.
- Side effect: during testing the card Conclave Tribunal in TEST A was moved to Maybeboard and back, and now sits in "Other" (its earlier category was not recorded).
- Not verified: real-device swipe feel, saving Why/category/edit-printing from the overlay (no separate test account), price shimmer timing (price loaded fast), no swipe alternative for accessibility (left out by decision), basic land rows unchanged by decision.
