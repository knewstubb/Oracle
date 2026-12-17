# Report: add-new-copy-and-sleeve
Role: developer
Status: DONE
Task as received: Add an "Add new copy & sleeve" action to an unsleeved card; confirm printing and finish; add exactly one new original copy to the collection and sleeve it into the selected slot, even if other copies are owned, without touching them; if creation or sleeving fails, neither happens.

## Summary for the owner
Unsleeved cards now have an "Add new copy & sleeve" option next to "Sleeve" and "Add proxy". It asks you to confirm the printing and finish, then adds one new original copy and sleeves it, leaving any copies you already own alone. The one small database addition it needs (a single routine that does both steps together so they cannot half-happen) was approved and applied.

## Changed files
- src/components/AddNewCopyDialog.tsx (+ .test.tsx) — printing/finish confirm dialog
- src/components/StatusChipPopover.tsx — action on available/alternate/claimed/unowned slots
- src/app/api/allocation/add-new-copy/route.ts (+ .test.ts) — validated, auth-scoped single atomic call
- supabase/migrations/20261217001301_add_new_copy_to_slot.sql — applied 2026-12-17 with owner approval

## New decisions made (need owner confirmation)
- The slot's printing/finish is updated to the confirmed choice so the slot matches the sleeved copy.
- New copy is source "manual", condition/price unset, not in storage (in the deck).

## Assumptions
- "Unsleeved" = slot with no copy; generic basic slots excluded.

## Challenges to locked decisions
- none

## Open questions
- none (migration approved and applied)

## Verification
- tsc clean; vitest allocation + dialog tests pass; eslint 0 errors.
- Migration applied to live project as version 20261217001301. Rolled-back live test: wrong card, bad finish, wrong user, filled slot each created nothing; success added exactly one original copy and sleeved it (copies 4573->4574, then back to 4573 after rollback). Grants: service_role only.
- Not verified: click-through in a live browser; concurrent-request race test. Not committed or pushed.
