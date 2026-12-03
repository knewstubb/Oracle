# Report: binder actions and sorting
Role: developer
Status: DONE
Task as received: Binders page: move card to another binder; Pull (in hand, to Unsorted); checkboxes + bulk Move/Assign/Pull; mark Lost; sort by name/type/printing/price/colour; no sub-tables by type.

## Summary for the owner
Every card on the Binders page now has Move, Pull, Lost and Assign buttons, tick boxes with a bulk bar, and clickable column headings (Name, Type, Printing, Colour, Price). The list is one flat table. In your hand and Missing use the same table with Put in / Found it actions. No database change was needed.

## Changed files
- src/components/storage/BinderCardTable.tsx — flat sortable table, checkboxes, row actions
- src/components/storage/BinderBulkBar.tsx — bulk bar (Move/Assign/Pull/Lost, Put in, Found it)
- src/components/storage/BinderDetail.tsx, BinderPickerPopover.tsx, useCopyActions.ts — shared page, binder picker, action hook
- src/app/storage/[locationId]|in-hand|missing/page.tsx — use shared page
- src/app/api/storage/copy-actions, in-hand, missing routes — action and list endpoints (existing RPCs only)
- src/lib/storage/copy-actions.ts(+test), copies.ts — planning, sorting, colour identity
- src/components/storage/BinderCardTable.test.tsx — rewritten

## New decisions made (need owner confirmation)
- Pull = card marked In your hand with Unsorted as its destination (a card can only be in one place); finishing placement puts it in Unsorted.
- Bulk Assign: pick one deck; cards it has an open slot for go in, others are skipped and counted.
- Lost = Missing; Found it (from Missing) returns it to In your hand or a binder. Lost/Pull on a deck-assigned copy frees the deck slot (deck becomes short by one); not reachable from Binders today.
- Missing page no longer shows "Where to look next" suggestions.

## Assumptions
- Default storage binder is the Unsorted destination.

## Challenges to locked decisions
- none

## Open questions
- Restore the Missing "where to look next" hints?

## Verification
- tsc --noEmit — clean
- eslint on changed dirs — 0 errors
- vitest storage + lib tests — pass (remaining failures are only in .worktrees/combos-aunie-ool, unrelated)
