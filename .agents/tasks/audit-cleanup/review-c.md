# Review: group C (commits e6d09e5..cf5f189)
Verdict: APPROVED. No blockers.

## Evidence
- Upgrade, Strategy removal: grep of src, scripts, tests and package.json finds no remaining reference to StrategyTab, UpgradeTab, StrategyGuide, upgrade-candidates, upgrade-pairing, dead-weight-classifier, or an /upgrade or tab=strategy link. `tsc --noEmit` re-run on HEAD: 0 errors in src. dead-weight/dismiss route kept (CardGrid calls it).
- Build picker: BuildSelector and /api/decks/[id]/build are not in the group's diff. The picker is still mounted in the deck page header outside the tabs, and page.test keeps the "Build picker" assertion. The owner can still change a build. The open question of its final home is recorded in progress.md.
- Combos: kept, with a small "Out of date" label (vocabulary.md's word and history icon). Wording is an owner question in progress.md.
- Analysis: trimmed against the rail, with a stated list of what was removed and kept (Proxies, ratings, mana base, categories, gaps). Something is left, so nothing was decided silently.
- Collection status filter: the four labels and the rule are recorded (vocabulary.md lines 139 and 303, backlog O-007, existing computeStatus). Counts match the grid's rollup (deck_cards.quantity over the card's copies). Failed reads return 500, not an empty list. The proxies-only case and the "Short" word are listed as owner questions. The slot words (Original, Claimed and so on) describe one deck slot, so not using them for card totals is reasonable.
- Clear All Data: shown only when NODE_ENV is not production, the same check as the reset route. Two tests added. Browser screenshots c-07 (visible locally) and c-11 (hidden in production mode).
- Connector: no connector, mcp or oauth files in the group's diff. The coder recorded 490 passed, 4 skipped, 0 failed on the last commit. `npm run build` passed on the last commit, per the commit message.
- Tests: commit messages record 3898 -> 3793 pass (10 skipped). Removed tests all belong to removed code (upgrade routes and libs, StrategyTab). Edited tests only drop the removed tabs or rename labels with the same assertions. 16 tests added. None weakened.
- Screenshots: c-01 to c-11 exist. Simulated and untested items are flagged (Combos label, empty home, filtering real cards, connector screen in the browser, "the library" read as the Component Library).

## Not blockers (recorded by the coder)
- Combos tab shows the empty message when its load fails (D-030 gap, pre-existing).
- Routes with no app caller are left as follow-ups.
- I did not re-run the full suite or the build. I relied on the recorded results.
