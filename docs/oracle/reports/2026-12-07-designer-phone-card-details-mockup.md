# Report: phone-card-details-mockup
Role: Designer
Status: DONE
Task as received: "Brad approved the brief (Gate 1), including the assumption that the overlay applies on screens under 768px wide ("Yes"). Please proceed per docs/oracle/process.md: record the approval in the brief, then do Gate 2 (read-only architecture audit: confirm the audit notes, list what will be deleted/changed, risks, and a proposed build plan) and Gate 3 (an interactive HTML phone mockup of the overlay: scrim, carousel with peeking neighbours, header with close / n of total / ⋯, details below the image, collapsed rows, and the ⋯ sheet; show the first/last-card edges and the Maybeboard boundary). Save the mockup as a file under docs/oracle/mockups/ (follow existing conventions) and check it renders at 390px width in a browser. Do NOT build the feature in app code. Commit only your docs/mockup files by explicit path on main, no push. Stop at the design approval gate and send a short plain-English handoff with the mockup path and any decisions Brad must make."

## Summary for the owner
There is now a clickable phone mockup of the new card details. Tap a card in the deck list to open it, swipe sideways to move through cards, and use ⋯ for the action list. Please confirm the four design choices below before building starts.

## Changed files
- docs/oracle/mockups/phone-card-details.html — new Gate 3 interactive phone mockup (390px frame)
- docs/oracle/reports/2026-12-07-designer-phone-card-details-mockup.md — this report
- docs/oracle/reports/2026-12-07-architect-phone-card-details-audit.md — Gate 2 audit (same commit)
- docs/oracle/briefs/phone-card-details.md — Gate 1 approval recorded

## What the mockup covers
- The overlay over a dimmed deck list and dimmed bottom bar; closes on ✕, on the dimmed area, or with Escape.
- Header: ✕, "n / total" and ⋯. A dashed "Maybeboard" tag appears next to the position once you cross into the Maybeboard.
- A sideways carousel: current card large, neighbours peeking about 40–48px and dimmed; empty side at the first and last card; pictures load only for the current card and its two neighbours.
- Details under the picture: name (×N only above 1), card type, mana cost, printing (set symbol coloured by rarity, set, number, finish only when not normal), price each, exception badge only (Proxy; Planned · Available / Unavailable with where / Unowned; Couldn't check with Try again), Why it's here with a 0 of 200 counter and Saving…/Saved, Category with "also in" chips and an Edit button.
- Folded rows: Copies, Printings, Rulings, then Remove from deck.
- The ⋯ sheet: Edit card instance, wishlist, Move to Maybeboard / Move to deck, Remove from deck.
- Remove: one "Remove card?" confirmation, then "Removed …" and the overlay moves on to the next card (previous at the end, closes if none left).
- Editing the Category moves the card to another group in the list behind, but the swipe order stays the same until the overlay closes.
- Control bar (mockup only): jump to first, middle, last main card, last card; Prev/Next for mouse users; "Card left the deck" and "Slow details" states.
- Basic land rows in the list do nothing new (owner answer 3).

## New decisions made (need owner confirmation)
- M1 Panel shape: the panel leaves a strip of the deck list visible at the top and stops just above the bottom bar.
- M2 (audit D1): the ⋯ sheet drops "Card details" and the price line from today's sheet.
- M3 (audit D2): the one remove confirmation is today's "Remove card?" pop-up.
- M4 (audit D3): price shows a short loading shimmer until the price for the card's finish is known.

## Assumptions
- The ×N quantity sits beside the name, mana cost on the right of the name line (matches today's Overview).
- Finish shows only when it is not normal (Foil, Etched).
- Card type line is shown under the name although the brief didn't list it; it costs one short line.

## Challenges to locked decisions
- none

## Open questions
- None beyond M1–M4.

## Verification
- Headless Chromium (Playwright) at 390px wide, device scale 2: frame 390px, no page overflow, no script errors.
- Opened from a row (4 / 12), jumped to first (1 / 12) and Next (2 / 12), crossed into the Maybeboard (11 / 12 with tag), opened ⋯ sheet, removed the last card (moved to 11 / 11), card-left state, Category edit kept order, closed.
- Screenshots reviewed for the open overlay, first-card edge, Maybeboard ⋯ sheet, ×3 quantity and expanded Copies row.
