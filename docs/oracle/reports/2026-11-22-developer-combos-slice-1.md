# Report: combos slice 1
Role: Developer
Status: DONE
Task as received: Step 8 of the combos slice 1 task. Update docs/oracle/backlog.md and backlog-details.md (including the item to align the Cards tab word 'Available' to 'Open' in a later task, and slice 2 EDHREC scores still waiting for owner approval of its stored-data draft) and docs/oracle/feature-inventory.md. Write this report with an owner click-through list, before and after counts, migration status, the vocabulary.md conflict and chip wording, what is untested and why, challenges to locked decisions, and the main-moved check. No secrets in any file. Commit on the branch and stop (no push, merge or rebase).

## Summary for the owner
The deck page has a working Combos tab. It lists combos you already have ("In your deck") and combos one card away, each card with a status chip. You can add an owned missing card to the deck and undo it, and Claude can read the saved combos or ask for a fresh check. It is built on a branch, not merged or pushed, and waits for your click-through. EDHREC card scores are not started: they wait for your approval of the stored-data draft.

## Owner click-through list
Use a deck that has a few combos. Nothing here touches your real data except Add to deck.
1. Open a deck and click the Combos tab. Expect "In your deck" and "One card away" lists, or a prompt to check.
2. First check: click the check button. Expect placeholder cards and a "Checking…" button, then the two lists.
3. Saved list: leave and reopen the tab. The list shows at once with a Checked date (it re-checks itself only if the deck changed).
4. Check again: the saved list stays visible while it runs.
5. Add to deck and Undo: on a missing card you own (chip Open or Proxy), click Add to deck. Expect "Added … as Planned." with Undo. Click Undo and the card goes back. Try it on a Maybeboard card too ("Moved … as Planned." / "Moved … back to the Maybeboard.").
6. A claimed card: find a missing card held by another deck. Expect the chip "Claimed by <deck>" and no Add to deck button.
7. Spellbook down: hard to trigger by hand. If Commander Spellbook is unreachable, a deck with a saved list shows "Out of date" with an amber notice and a Try again button. A deck with no saved list shows "Couldn't check combos", never "No combos".
8. Claude: ask Claude "what combos are in my <deck>?" (reads the saved list), then "check combos again for <deck>" (fresh check).

## Chips chosen
Original, Proxy, Planned (dashed outline with a dashed-ring icon), Open, Claimed by <deck>, Unowned, and "On your Maybeboard". A Planned card counts as in the deck (owner answer Q1). "In deck" is not a chip: the heading "In your deck" says it.

## Vocabulary conflicts (vocabulary.md NOT edited, needs owner approval, D-043)
- Planned / In deck: vocabulary uses these as placement words. Combos uses Planned as a chip and leaves "In deck" to the section heading. The vocabulary gives Planned no icon; D-012 needs one, so a dashed ring was added (new, mockup and app only).
- Open vs Available: Combos says Open, the Cards tab says Available. Backlog item POLISH-02 aligns the Cards tab in a later task, after you approve the vocabulary change.
- "Claimed by <deck>" (brief and convention) vs vocabulary "Unavailable" plus "In <deck>". Combos follows the brief.
- "On your Maybeboard" is new wording.

## Migration status
Applied and verified. 20261122130000_deck_combo_checks is on the hosted database. A rolled-back trial passed first, then it was applied. Read-only check: table empty, row security on, one select policy, anonymous users have no access, signed-in users read only their own rows, only the server key can save. Old deck_combos untouched. The EDHREC scores draft (20261122140000) is NOT applied.

## Counts, before (main 15a9cb7) and after (branch)
- npm test: about 3797 pass, 10 skipped, to 3895 pass, 10 skipped, 0 failed
- tsc: 0 errors, to 0 errors
- lint: 1 error (PicklistV2), to 1 error (same file), 183 warnings
- build: passed with `next build --webpack` (default Turbopack fails because the worktree node_modules is a symlink)
- connector tests: 490 pass, to 509 pass, 4 skipped
This step changed docs only and ran no checks. The counts come from the earlier test step (commit 508cdaa) and the review.

## Changed files
- docs/oracle/backlog.md — combos built and awaiting click-through; EDHREC waiting; POLISH-02 kept
- docs/oracle/backlog-details.md — COMBO-01, EDH-01 and POLISH-02 status
- docs/oracle/feature-inventory.md — row 98 updated, row 98a added for the two Claude tools
- docs/oracle/reports/2026-11-22-developer-combos-slice-1.md — this report

## New decisions made (need owner confirmation)
- Chip set and the dashed-ring icon for Planned (above).
- A Maybeboard card that is Claimed or Unowned shows its chips and no Add to deck button.
- Maybeboard toast wording (above).

## Assumptions
- Docs date the owner answers 2026-11-22 (the plan said 2026-11-26).

## Untested, and why
- Real Commander Spellbook calls: mocked in tests, and the browser check used a dead address to simulate it being down.
- Cooldown, 20 second hard stop: fake timers only.
- Failed Add to deck and failed Undo toasts, and "Show 12 more": not clicked.
- Phone width: the Combos tab is hidden below the sm width by design.
- Sleeve on a Claimed card: no such action in slice 1.
- Browser check ran on a second test account on port 3100 only. The owner's own account and data were not used.

## Gotcha for browser checks
The owner's shell has automatic sign-in variables set. A dev server started from it signs in as the owner. Start it with those two variables unset.

## Challenges to locked decisions
- none

## Main-moved check
main is still at 15a9cb7. It has not moved. No rebase was done; the rebase and fast-forward wait for your approval.

## Open questions
- Approve the vocabulary change (Open for Available, Claimed, Planned chip) so POLISH-02 can start?
- Approve the EDHREC stored-data draft so slice 2 can start?

## Verification
- git rev-parse main — 15a9cb7
- listening-port and process check — no dev servers running (port 3100 stopped earlier)
- grep of the changed docs for secrets — none written
- Tests, tsc, lint, build, connector: not re-run (docs-only step); results above are from commit 508cdaa
