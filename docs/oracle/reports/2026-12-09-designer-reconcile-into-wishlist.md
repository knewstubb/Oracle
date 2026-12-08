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

## Update 2026-12-09 (owner feedback round 1)
Status: DONE
Task as received: owner feedback 1–8 (side rail toggles two modes; ignore proxies; keep "Wishlist"; no "bought" step; less explainer text; handle long deck names; expandable-row lists for both modes), relayed by Gene.

### Summary for the owner
The mockup now has two modes, Short in decks and Wanted, switched in the side rail (chips on phone). Both are plain lists whose rows open to show details and actions. Long deck names are cut off with "…" on one line in lists and wrap to two lines when a row is open. Two small questions remain: which mode opens first, and which deck a wish is tied to.

### Changed files
- docs/oracle/proposals/reconcile-into-wishlist.md — rewritten shorter; owner decisions recorded; long-name rules added
- docs/oracle/mockups/wishlist-merged-reconcile.html — rebuilt: two modes, expandable rows, realistic long names, no explainer text, phone layout; app colours and rail sizes
- docs/oracle/mockups/screenshots/wishlist-merged-{short,wanted}-{desktop,phone}.png — 1280px and 390px screenshots

### Open questions
- Default mode on open (recommend Wanted).
- Deck for "Add to Wanted" when the card is short in several decks (recommend No deck).

### Verification
- Playwright screenshots at 1280×720 and 390×844 of both modes; checked by eye: names cut off, counts and buttons stay visible, no overlap.

## Update 2026-12-09 (owner feedback round 2)
Task as received: "I don't think we should show the original copy in the short list, just in use/proxy/unowned. Use icons instead of text pills. Have a wishlist button on each row at the end of the row that can be toggled which adds/removes the card from the wanted list."

Summary for the owner: Short in decks now lists only the decks that are short. Each one shows an icon (padlock for In use, printer for Proxy, dashed card for Unowned) in place of a text tag. A heart at the end of every row adds the card to Wanted or takes it off.

Changed files:
- docs/oracle/mockups/wishlist-merged-reconcile.html — status icons (with tooltip and accessible label), footer key, heart toggle per row, and "Add N to Wanted" / "View in Wanted" buttons removed; no Real copy rows.
- docs/oracle/mockups/screenshots/wishlist-merged-{short,wanted}-{desktop,phone}.png — reshot.
- docs/oracle/proposals/reconcile-into-wishlist.md — decisions 6–7, row description, long-name line.

Assumptions:
- "In use" means you own the card but every real copy is in other decks. A proxy-filled slot shows Proxy even when you own a copy elsewhere.
- Turning the heart on adds the full short count. If the card is short in one deck, the wish is tied to that deck; otherwise it goes under No deck (still open question 2). Turning it off removes the wish.
- A short three-icon key sits in the footer because the icons alone are new.

Verification: Playwright screenshots at 1280×720 and 390×844 (2x) checked by eye. The heart stays on the first line on the phone.

## Update 2026-12-09 (owner feedback round 3)
Task as received (relayed): show the price on the collapsed row; give every deck a short name (for example "Rocco's Secret Sauce" → Norin, "All gas, no breaks" → Sepheroth) and use it in the rail and rows; put the needed count to the left of the card name and drop "short"; use a mask icon for Proxy, keep the padlock for In use, and a pink circle with a slash for Unowned.

Summary for the owner: Rows now read "2  Sol Ring … $3.20 ♥", with short deck names everywhere and the full name shown only in an opened row. Deck short names need a small data change that you must approve first.

Changed files:
- docs/oracle/mockups/wishlist-merged-reconcile.html — short names, count on the left, price column, new icons; on phones the deck name and icons share the second line.
- docs/oracle/mockups/screenshots/wishlist-merged-*.png — reshot.
- docs/oracle/proposals/reconcile-into-wishlist.md — decisions 8–9, how short names are set, data change flagged for approval.

New decisions made (need owner confirmation):
- The short name starts as the commander's first name, or the full deck name if there's no commander, and you can edit it in deck settings.

Assumptions:
- [Confirmed: supabase/migrations] Decks have no short-name or nickname field today.
- The price on a Short row is the estimated price for one copy.

Verification: Playwright screenshots at 1280×720 and 390×844 (2x) checked by eye.

## Update 2026-12-09 (owner answers)
Task as received (relayed): Wishlist opens on "Wanted" first; "Add to Wanted" uses no deck when a card is short in several decks. Record both as decided and set the mockup's default mode to Wanted.

Summary for the owner: Both answers are recorded as decisions 10 and 11. The mockup now opens on Wanted, which is listed first in the side menu. The only thing left to decide is approving the deck short-name data change.

Changed files: proposal (decisions 10–11, open questions trimmed), mockup (default mode and mode order), screenshots (reshot).

Verification: opening the mockup with no settings shows the Wanted title on both desktop and phone.
