# Report: combos-tab
Role: Designer
Status: DONE
Task as received: Gate 3 design only for the deck page Combos tab (mockup + spec), no app code, no database changes.

## Summary for the owner
The Combos tab is designed: a saved list shows at once with its date and a Check again button, and the list updates itself when the deck changes. "In your deck" and "One card away" sections show each combo in plain words. Add to deck appears only for a card you own, and "Claimed by <deck>" has no button. Six behaviour questions are in the spec, the main one being whether a combo with a Planned card counts as "In your deck".

## Changed files
- docs/oracle/mockups/combos-tab.html — clickable mockup of every state
- docs/oracle/specs/combos-tab.md — spec, copy, states, questions
- docs/oracle/reports/2026-11-26-designer-combos-tab.md — this report

## New decisions made (need owner confirmation)
- See spec section 13.

## Assumptions
- Example data in the mockup is illustrative. The Architect still needs to write the contract for the saved shape.

## Challenges to locked decisions
- none (vocabulary.md vs brief on the word "Claimed": spec follows the brief; see spec section 14)

## Open questions
- Spec section 12, Q1 to Q6.

## Verification
- Opened the mockup in a browser over a local server: no console errors, default state renders. Not every state clicked through.
- No app code run, no database call.
