# Report: phone-card-details-brief
Role: Gene
Status: DONE
Task as received: "Start the brief (docs/oracle/process.md) for a phone-only redesign of the deck card details. Desktop is unchanged. … Write the brief to docs/oracle/briefs/ and stop for owner approval before design or build." (full text in the coordinator message of 2026-12-07; behaviour list copied into the brief's "Owner decisions" section.)

## Summary for the owner
The brief for the swipeable phone card overlay is written and waiting for your approval. It records what you approved and asks six questions: whether the Maybeboard and folded groups are part of the swipe, how basic lands behave, which status badges show, what happens after you remove a card, and whether the bottom bar is dimmed.

## Changed files
- docs/oracle/briefs/phone-card-details.md — new Gate 1 brief with audit notes, risks and owner questions
- docs/oracle/reports/2026-12-07-gene-phone-card-details-brief.md — this report

## New decisions made (need owner confirmation)
- Overlay applies under 768px (same rule as today's row tap), not the 640px rule the card window uses.
- Recommendation that the swipe order comes from one shared ordering function used by the list as well.

## Assumptions
- "Role" in the request means the existing deck Category (main plus "also in").
- The ManaBox screenshot was not available; the written layout was used.

## Challenges to locked decisions
- none

## Open questions
- Brief questions 1–6.

## Verification
- Read-only code audit of CardDetailsProvider, CardDetails, CardDetailsShell, useCardDetailsData, OverviewTab, CardsTab, CardGroupSection, CardListSection, BottomSheet, useAutosave, AppNav — findings tagged in the brief.
- Docs only; no tests needed.
