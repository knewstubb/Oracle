# Review: roles-slice1 (card window + Part A)
Verdict: APPROVED. No blockers.

Evidence:
- Part A: contract section 13 items 1-4 and 15.9, spec 17 items 9-10 and brief 7c are marked ANSWERED 2026-11-18 with "Agree" and the chosen option, matching the five owner answers. decisions.md and status.md are untouched in the diff.
- Part B: CardWindow.tsx shows picture, name, status, Category with hint "Category: where it sits in the list", read-only roles, and the single line "Jobs and strategy points are coming". No Job, strategy points, Proposed by Claude or Counts-as UI.
- The window opens from page data (provider reads `cards`). Only the roles lookup loads afterwards, with loading, error (Try again) and "no role found"/land states.
- Category save goes through the existing categoryMutation (optimistic, rejects on failure). Checkbox, quantity and chips are separate siblings of the name button, so they do not open it. Card name button and "Card details" (kebab and right-click menu) share one openCardDetails handler.
- New roles route is read-only, auth- and ownership-checked, with 404 and 500 handled. No database, connector, collection, Decks list or Picklist changes.
- Tests cover every required case (10 component tests + helper test). Recorded results: 14 pass; full suite 3680 pass, 1 failure (copy-availability) which also fails on untouched main; typecheck shows only known AddToPicklist errors. Test-plan A2 added; report written in AGENTS.md format with honest PARTIAL status (owner decks not browser-checked).
