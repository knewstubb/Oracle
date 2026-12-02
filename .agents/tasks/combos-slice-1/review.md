# Review: combos slice 1

Verdict: APPROVED. No blockers.

Evidence (diff 15a9cb7...HEAD, commit-message results read, suites not re-run):
- Recorded results: npm test 3895 pass / 0 fail; tsc 0 errors; lint 1 error, the same one as before (PicklistV2, unchanged); build passes with --webpack; connector tests 509 pass. An earlier ImportIntentFlow failure was shown to predate the change and is not in the final run.
- Spellbook client and deck lookup (4293ccf): 20 s stop, one request at a time, 429 wait, size limit and User-Agent are in the commit message. Names now come from uses[].card.name and the list sorts by popularity.
- Saved combos: new table deck_combo_checks. It has an own-row select policy and the only write path is save_deck_combo_check, which is service_role only and refuses a deck that isn't the user's. The old deck_combos table is untouched and no rows are deleted. The stored-data change was approved and applied.
- Combos tab (service.ts, view-builder.ts, ownership.ts, CombosPanel.tsx):
  - Every card has a chip.
  - A Planned card counts as in the deck.
  - One card away is sorted by popularity.
  - Add to deck shows only for Open and Proxy, and Maybeboard cards move with Undo.
  - Claimed by <deck>, Unowned and unknown show a chip and no button.
  - A 20 s abort covers the check. A failed check keeps the saved list, marked out of date, or shows the error block. It never shows "No combos" or an endless spinner.
  - Every query carries the user id. A deck that isn't the user's gives the same 404 as a missing one.
- Connector (727a03e): two tools added. get_deck_combos is read-only and never calls Spellbook. check_deck_combos uses its own annotations and a narrow cache-store that exposes only the save function. The deck is checked against the token's user first. Answers are paged and fitted to the size cap. Other tools are unchanged apart from the registry test update.
- Scope: no EDHREC score code. The EDHREC draft SQL is a draft file that was not applied. vocabulary.md and the Cards tab are not in the diff. No password string (grep for it found nothing) or env file in the diff. No remote contains HEAD.
