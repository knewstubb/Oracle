# Review: automatic deck status

Verdict: APPROVED. No blockers.

Evidence checked (diff main...HEAD, commit 5ce33de, untracked report in the worktree):
- Rule: `src/lib/deck-readiness.ts` gives Draft when 0 sleeved, Playable only when all counted rows are sleeved and size is exactly 100 for Commander. 99 and 101 are Assembling. It uses `countsAsSleeved`, the same function as the tile count and header.
- Maybeboard and sideboard are filtered with `isCountableCard` in the Decks route, `computeDeckStatuses` and the connector.
- Decks page: `api/decks/route.ts` builds status from the card rows it already reads. It adds no query. `/api/decks/details` is unchanged.
- Tiles: `DeckTile.tsx` has the flask (purple), Construction (amber) and Check (green) badges, each with role=img, aria-label and title.
- No toggle: ActiveToggle, the `/active` route and their uses are deleted. `no-active-control.test.ts` guards this. `is_active` is no longer written anywhere in src.
- Connector: `list-decks.ts` and `get-deck.ts` return the computed status and the shared sleevedCount. `isActive` and `activeNote` are removed. A wording test exists.
- Database: no change. Nothing is in supabase/migrations or supabase/drafts. `decisions.md` and `status.md` are untouched in the diff.
- Docs: vocabulary.md and the test plan are updated.
- Report: exists, follows the AGENTS.md format, includes an audit and 10 open questions. Behaviour changes are raised there.
- Verification: the commit message records `npm run check` with only the 2 known failures, and a read-only check on 22 real decks with 0 disagreements. Suites were not re-run.

Non-blocking notes:
- The onboarding Brew/Active picker is kept and raised as Q4. It no longer maps to a stored flag.
- The report file is untracked, and the test-plan copy may conflict on merge. Both are already noted in the report.
- The in-app chat list_decks change (all decks listed) appears only under Changed files, not under Open questions.
