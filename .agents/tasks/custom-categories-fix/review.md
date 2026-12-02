# Review: custom-categories-fix
Verdict: APPROVED

Evidence (diff main...HEAD, commit 5f44359):
- Bug fix: DeckHealthTab builds rows from customRows(cards, stored) instead of stored targets only. The World Breaker reproduction test failed before and passes now (report and commit message).
- Order: most cards first, then A to Z (stated in the report). Commander/Maybeboard/Sideboard/Companion and "Other" are excluded (RESERVED_CATEGORY_NAMES, categoryNamesOnCards). Land is a normal row. Custom mode has no separate Lands row, so there is no duplicate.
- Rows show editable min/max or "No target" with "Set target". Proposals show "Claude proposes N to M" with Confirm/Decline in the modal only. The first target on a card-only category creates the stored row by name (add_category). Names are matched case-insensitively.
- Rename/empty: stored rows without cards stay listed with a note and a Remove button. Nothing is deleted automatically. Owner-added empty categories can be removed. Categories with cards only get "Clear target".
- Rail: applySettings uses customRows, giving one tile per category with count and range or "No target". A null categoryId is safe because custom rail rows are not buttons. Game Plan is untouched.
- Rows are computed on every render from the cards, so an open modal and a reopen both follow changes. Autosave, no Save button. Default-mode targets are untouched.
- No schema change, no drafts, no database writes. The report follows the AGENTS.md format and lists the owner questions (Land, rename/empty, Claude proposals).
- Recorded verification: tsc shows the 4 known AddToPicklist errors. eslint shows the 1 known error. npm test passes except one intermittent unrelated card-details test.

No blockers.
