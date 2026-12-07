# Report: phone-overlay-figma-match
Role: Developer
Status: DONE
Task as received: Brad approved the Figma design ("Lets go with this. Start building it"); update the phone-only card overlay to match.

## Summary for the owner
On a phone, the card overlay now floats over the deck list with a lighter, blurred grey backdrop. Neighbouring cards are full-colour but muted. "Why it's here" is now "Role". Overview, Printings, Copies and Rulings sit in a floating pill at the bottom, and each tab shows only its own content. Swiping down closes the overlay.

## Follow-up (Brad, from his phone)
- Brad clarified: the dark panel stays, and now runs full width to the bottom edge of the screen (including behind the tab pill and the bottom safe area). The scrim only shows in the strip above it.
- Removed the Remove from deck row from the main view; removal is only in the more-actions menu (same confirmation).
- Replaces the earlier note about keeping Remove on every tab.
- Verification: tsc and eslint clean; overlay tests pass; one desktop CardDetails test (Why it's here reopen) fails in this folder, and it also fails without my changes. Re-screenshot at 390x844 done.

## Second pass: follow Figma 383:962 exactly
- Cards float directly over the blurred grey scrim (no panel behind them). The dark sheet starts below the cards with a grab handle and rounded top, runs to the bottom edge, and holds the details plus the floating tab pill.
- Details now: name, set icon and set line, status chip and price chip, Role, Category chips with a + button. Type line, divider and Remove row are gone.
- Close and more-actions buttons float over the scrim in the top corners (not in Figma, kept so the overlay can be closed and a card removed). The visible n / total is hidden from sight but kept for screen readers.
- Side by side with Figma: docs/oracle/reports/screens/2026-12-07-phone-overlay-figma-vs-app.png

## Preloading for smooth swiping
- When the overlay opens, every card's details are fetched in the background, nearest to the current card first, two requests at a time. The nearest seven cards also get printings, copies and rulings. Results go in the existing query cache, so swipes show no loading state.
- Card images: nearest nine load at once; the rest load one every 120 ms. Carousel mounts images for two cards either side (was one). Nothing extra is kept in memory beyond the browser's image cache.
- Measured at 390x844 on "A rot to process" (82 cards): 17 detail requests in the first 8 s (throttled by design, nearest first), 0 loading flashes over 10 quick swipes.
- Not verified: real-device smoothness and the behaviour on slow mobile networks (far cards may still load when first reached if the user swipes much faster than two requests at a time).
- Files: usePhonePreload.ts (new), its test, PhoneCardOverlay.tsx, CardImage.tsx (URL helper exported).

## Changed files
- src/components/card-details/PhoneCardOverlay.tsx — grey blurred scrim, muted neighbours, Role label, tab pill replacing the expanding sections, swipe-down close
- src/components/card-details/PhoneCardOverlay.test.tsx — tests for Role, tabs not repeating the header, muted neighbours, swipe down
- docs/oracle/mockups/phone-card-overlay-app-build.png — browser screenshots (list, Overview, Printings, Copies, Rulings)

## New decisions made (need owner confirmation)
- Kept the small top row (close, "n / total", more-actions menu) and the Remove from deck button on every tab; the Figma frames drop the top row and show Edit printing next to Remove. Edit printing stays in the more-actions menu.

## Assumptions
- Swipe down works from anywhere on the overlay except when the details are scrolled down.

## Challenges to locked decisions
- none

## Open questions
- Should the top row and an "Edit printing" button match the Figma exactly?

## Verification
- tsc --noEmit — clean
- eslint src/components/card-details — clean
- vitest run --dir src — 3995 passed
- Browser 390x844 on deck "A rot to process" (Sol Ring) — all tabs checked visually
- Not verified: real-device swipe down (only simulated touch events in tests), swipe-down in the browser

## Round: focus lag, drag-to-dismiss, handle size
- The focused card and the details now update the moment a swipe crosses the halfway point (the old ~80ms wait was removed), so the previous card un-highlights immediately.
- Dragging down now moves the whole overlay with the finger and fades the scrim; letting go past about 120px (or a quick flick) slides it off and closes, otherwise it springs back. It only starts when the details are scrolled to the top and ignores sideways gestures.
- The grab handle is now 36x5px, fully rounded, 8px from the sheet top, subtle grey.
- Verified at 390x844 with touch input: handle measured 36x5, overlay followed the finger (translateY 120px, scrim opacity 0.76), a fast flick closed it. Typecheck, lint and full tests pass.
- Not verified: real-device drag feel and flick thresholds.

## Round: first and last card centred
- The card strip now has leading and trailing space equal to half the screen minus half a card, so card 1 and the last card snap to the centre like every other card. Measured at 390x844: first card centre 195px, last card centre 195px (screen centre 195). Screenshots are in the reports screens folder.
