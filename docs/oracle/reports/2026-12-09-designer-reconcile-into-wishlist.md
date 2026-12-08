# Report: reconcile-into-wishlist proposal
Role: Designer
Status: DONE
Task as received: Brad's request (verbatim): "I want you to come up with a proposal to merge reconcile into the wishlist. Both of them are related to cards I do not own. How could they work better and more simply?" Design proposal only, no app code changes; audit Reconcile and Wishlist; write docs/oracle/proposals/reconcile-into-wishlist.md with options, recommendation, data implications, risks and questions; optional low-fidelity mockup; commit own files only on main; no push, no PR.

## Summary for the owner
Recommend one Wishlist page with two parts: "Short in your decks", which the app works out automatically, and "Wanted", which you and Claude keep by hand. One tap moves a short card onto your wishlist. Reconcile leaves the menu and no data change is needed. You need to decide four things, listed at the end of the proposal.

## Changed files
- docs/oracle/proposals/reconcile-into-wishlist.md — the proposal
- docs/oracle/mockups/wishlist-merged-reconcile.html — low-fidelity mockup of Option A
- docs/oracle/reports/2026-12-09-designer-reconcile-into-wishlist.md — this report

## New decisions made (need owner confirmation)
- None made; four questions are in section 7 of the proposal.

## Assumptions
- The shortage part uses the agreed D-037 rule (parked task T-37), not the rule Reconcile uses today.
- Claude's buying list should use the same shortage rule as the page.

## Challenges to locked decisions
- D-037 — it names the Reconcile page as the shortage view [Confirmed: docs/oracle/decisions.md]. Suggested change: "the shortage view is the 'Short in your decks' part of the Wishlist page". Needs owner approval.

## Open questions
- See proposal section 7 (A vs B; proxy-filled slots count as short; page name; a "bought, waiting" step).

## Verification
- Audit sources read: src/app/reconcile/page.tsx, src/lib/reconcile-overuse.ts, src/components/reconcile/OverusedCardRow.tsx, src/app/wishlist/page.tsx, src/app/api/wishlist/route.ts, supabase/migrations/20261201100000_wishlist.sql, src/lib/connector/tools/get-buying-list.ts, docs/oracle/briefs/wishlist.md, docs/oracle/specs/reconcile-original-shortages.md, backlog-details (T-29, T-37, CC-18).
- grep confirmed src/components/reconciliation/ReconciliationNav.tsx has no importers (dead code).
- No app code, database or migration touched.
