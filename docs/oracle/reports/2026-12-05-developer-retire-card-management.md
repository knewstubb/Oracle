# Report: retire-card-management
Role: Developer
Status: DONE
Task as received: "Can we get rid of card managemtn now?" — close Collection Roll up parity gaps, then retire the Card Management page (nav, redirect, dead code). Commit on main, no push.

## Summary for the owner
Collection's Roll up view now has the "In a deck" and "Hide basics" filters, and "Short" counts the whole collection even inside a binder. Card Management is gone from both menus, and its old addresses open Collection with Roll up on.

## Changed files
- src/app/api/collection/printings/route.ts — inDeck/hideBasic filters, binder-scoped Short
- src/app/api/collection/printings/route.test.ts — 2 new tests
- src/app/collection/page.tsx, src/hooks/useCollectionPrintings.ts, src/components/collection/CollectionToolbar.tsx — new chips, `?rollup=1`
- src/components/AppNav.tsx (+test) — nav item removed
- next.config.ts — /allocation and /shared-cards redirect to /collection?rollup=1
- Deleted: src/app/allocation/, CollectionRollupTab, RollupListPane, RollupRow, api/collection/rollup-v2, useSelectionModel, api/collection/instances/[oracleId]/ids, lib/collection-instance-ids (and their tests)
- src/components/collection/rollup-phone.test.tsx, StorageLocationSelect.tsx — trimmed stale references

## New decisions made (need owner confirmation)
- Hide basics defaults OFF in Collection (it was ON in Card Management).

## Assumptions
- Proxy-only cards are covered because Roll up always includes proxies. Grid is not needed: Card Management never had one.

## Challenges to locked decisions
- none

## Open questions
- Whole-card hard Delete is not in the list bulk bar (per-copy delete remains in the card side panel). Add it?
- docs/oracle/feature-inventory.md still mentions Card Management.
- src/lib/allocation-rollup.ts is now unused outside tests; kept.

## Verification
- tsc clean; eslint 0 errors; vitest (excluding .worktrees) all passed
- Browser, desktop and iPhone 13, real data: redirect works, no Card Management in nav or More sheet, In a deck shows 1,097 of 2,835 cards
- Short is 0 everywhere: no active-deck demand in current data, so not exercised live
