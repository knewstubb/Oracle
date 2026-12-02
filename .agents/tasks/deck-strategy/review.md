# Deck strategy store (DB-6 design, unapplied draft, mockup v4)

The branch adds a strategy-items contract, an unapplied DB-6 draft with rollback, an optional DB-6b win-condition copy, a spec update, mockup v4, an approval pack and an architect report. Items are short and separate, labelled "Set by you" or "Proposed by Claude", and an item can name no cards. Claude's rewording of an owner item sits beside it, and Notes are append-only. A job can optionally link to an item, shown as "Serves: ...", and the link never changes a count. Staleness is read from update times with no stored state. No application code, decisions.md or status.md is touched, and nothing is applied to a database.

Watch for: the open-point labels are not uniform (confirmed, minor), and the DB-3 and DB-5 rollback files were edited (confirmed, disclosed, safe).

**Verdict**: APPROVED

## High-level view

The items and link store is additive (two tables, new functions, two widened allow-lists). It sits on top of the DB-5 front doors by renaming them to `*_pre_strategy`, so no DB-2 or DB-5 function body is rewritten. The rollback restores the DB-5 text and grants.

The coder's recorded results are in the commit message: test_db6 111 PASS/0 FAIL, test_chain 16/0 (all six, two orders, reverse rollback exact), test_db1..5 at 51/84/56/52/44 PASS/0 FAIL. I did not re-run them. The saved outputs agree: test_db6.out has no FAIL, and test_chain.out C-11 and C-21 show the fingerprint before DB-1 equal to the fingerprint after full rollback (8797325131d8a83a9c6de0822dc1a46d both sides).

Locked D-060 is respected: Claude sets health numbers, the owner can override, and category stays separate. The contract also proposes changing D-060's fallback order (bracket first). That is marked "owner to confirm", and decisions.md is untouched.

<details><summary>Issues (4)</summary>

1. **Open-point labels not uniform** (confirmed) — contract section 17 items (f) and (g) say only "Recommendation" and "Recommendation: accept". The exact phrase "recommendation, owner to confirm" appears nowhere. Other items use "Recommendation, owner to confirm", and 11a and T13 say "owner to confirm". Make (f) and (g) match and use the same phrase in the report, since the task asked for that wording.
2. **Edited existing rollback drafts** (confirmed, informational) — one guard line was added to each of the DB-3 and DB-5 rollback files (refuse while DB-6 is applied). The approval pack discloses it. Both are unapplied drafts and C-10, C-11 and C-21 pass. No action needed beyond the owner knowing.
3. **Jargon in owner-facing report text** (confirmed, minor) — architect report question 4 says "one extra layer of request handling". The AGENTS.md plain-words rule wants this phrased by what the owner would see, for example "a second approval step and more to test".
4. **Delete does not mark numbers stale** (confirmed, disclosed) — contract 11 says deleting an item or point leaves no update time, so the Strategy tab will not say "changed". The contract does not promise otherwise, but the mockup and report wording ("when you change the strategy") could be read as covering deletes. Add one plain line to the spec or report.

</details>

<details><summary>Details</summary>

### Consistency with the owner decisions

Short separate items, with the labels and both parties editing, match the contract (T-rules), the mockup states J, K and L, and the spec 8.6. The kinds are Aim, What the commander enables, Win condition and Play it like, beside the existing strategy points. An item names no cards, and the mockup empty state says so. Claude's reword is proposed beside the owner's item and applies only on Accept. Notes are append-only (`add_to_notes`, section 10), and the old replace field is removed from the connector schema. That is a later code change. The draft does not touch `deck_strategy`, so the Notes rule is design-only here, which fits "no code". The small read-then-write gap is stated honestly in section 10.

The link is optional and requires a job. It is shown as "Serves: ..." in the card window (mockup 9a, 9b, 9c; spec 6.3a). The hint reads "doesn't change any health count", and the Counts as section never mentions it. Spec 10.3 was corrected so a job never changes a count, and only strategy points do. A card has one category, and the mockup shows one Category field separate from Job and Serves. Staleness comes from `get_deck_strategy_staleness`, a read over update times with no new column or table (contract 11, mockup state L). The numbers stay set by Claude with an owner override, per D-060.

### Additive and rollback

The draft only creates tables and functions, enables row security, and widens the two allow-lists. The deletes in it act only on rows that DB-6 itself created (undo of Claude rows, owner delete). DB-6b only inserts, tags its rows with a fixed reason, never changes `deck_strategy.win_condition`, and refuses rollback if a copied row was edited or linked. DB-6 rollback refuses while rows or log history exist unless the data-loss setting is set. This is consistent with AGENTS.md rule 5.

### Diff noise

The test_db1..5 .out files changed only in worktree paths and generated ids. test_chain.sh was rewritten to include DB-6, which is expected.

### Untouched

decisions.md, status.md and every file under src are absent from the diff. The one edit to `contracts/card-roles-and-deck-jobs.md` is a single DB-6 pointer line. Spec changes are text only.

</details>

## Files
Contract, types, spec, mockup, two reports, DB-6 and DB-6b drafts with rollbacks, two one-line rollback guards, evidence scripts and outputs. Full diff: `git diff main...HEAD` in the deck-strategy worktree.
