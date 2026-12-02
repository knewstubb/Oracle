# CC-25: Trade places left out of Claude search and counts (draft database flag)

CC-25 adds a draft `is_trade` yes/no column on storage places, with a rollback file. The connector's collection search and counts read that flag and leave Trade copies out unless `include_trade` is true or the place is named in `location`. A missing column is treated as "no Trade places", so the app is safe while the draft is unapplied. The coder's commit message records: throwaway-database test 18 pass 0 fail, connector vitest 347 passed, full vitest 3830 passed 0 failed, tsc only the 4 known AddToPicklist errors, eslint clean. I did not re-run them. The report says the same numbers.

Watch for: the draft is a flag column, not a location type 'trade' as the task worded it (confirmed, declared in the report as a decision for the owner). Buying lists and Claude's suggestions are not covered (confirmed, both declared). One report sentence about deck ownership is garbled (confirmed).

**Verdict**: APPROVED

## High-level view

The draft adds one column, default false, plus a check that only storage places can carry it. Nothing is marked automatically, so the Black Binder stays unmarked until a separate approved step. The rollback refuses while any place is marked, unless an override setting is given.

In the app, `findMatchingCopies` is the single choke point for search and counts. It reads the owner's Trade places and filters them out. A "column is_trade missing" error gives an empty list. Any other read error becomes LookupFailed, so a failure never shows as a short list.

The hard constraints hold. The diff touches none of the 20261118120* drafts, the `_ai_*` functions, card window or roles code, Picklist components, decisions.md or status.md (confirmed by a name search of the diff). The report follows the AGENTS.md format with a plain owner summary and open questions. The two open points (what "by default" means, and whether existing places get the type automatically) are flagged with the as-built behaviour, not decided.

<details>
<summary>Issues (4)</summary>

1. **Flag instead of location type (confirmed)**: the task asked for a type 'trade'. The draft uses a flag, because the picklist tick and move list functions accept only type 'storage'. The report declares it. The owner should confirm it.
2. **Buying lists and suggestions not covered (confirmed)**: the buying list works on deck slots, not places, and the suggestions sit under the do-not-touch roles code. Both are in the report's assumptions and open questions. The owner should know that "buying lists" has no effect from this slice.
3. **Garbled assumption sentence (confirmed)**: the report's third assumption ("Trade copies are already not counted as owned-and-free for decks only if Claude uses the search...") cannot be read. Rewrite it to say that deck slot ownership is unchanged.
4. **Failure not tested against a real database (possible)**: the missing-column path is matched on the text "is_trade" in the error message. The unit tests simulate that message. Check once, after the draft is reviewed, that the real PostgREST message contains the column name. If it doesn't, search degrades to LookupFailed (a clear error, not a crash or a wrong answer).

</details>

<details>
<summary>Details</summary>

### Flag column versus the requested 'trade' type

The draft's header comment explains why a new value in `user_locations.type` would break the picklist tick and move list, which accept only 'storage'. Declaring this in "New decisions" is the right handling. A check constraint keeps the flag to storage places, and existing row security covers the new column. The 18 database checks include a second user and the anonymous role.

### Degrading while the draft is unapplied

`loadTradePlaces` is only called when neither `include_trade` nor `location` is given. Before the draft, a request without those two still reads `user_locations.is_trade`, fails with the column error, and returns an empty list. The extra `place_kind, location_id` columns requested from the connector view already exist there (confirmed in the earlier view migration, `location_id` is in use). So the unapplied state behaves like today. Tests cover the missing column message and a different error giving LookupFailed.

### What "by default" covers

Only `search_collection` and `get_collection_summary` change. Naming a place in `location` includes it, which is a second small decision the report lists. The left-out note gives the count and how to include them, so Claude can tell the owner what was hidden. The noFacts coverage count also respects the exclusion, so the filter-coverage figures match the rows shown.

### Not tested

No test shows `include_trade` combined with `only_free` or `group_by location` against real data. The 11 unit tests use a mocked view.

</details>

<details>
<summary>File map</summary>

Full diff: `git diff main...HEAD` in the cc12-cc25 worktree (ignore CC-12 commit 51c3a8e).

- supabase/drafts/20261118130000_cc25_trade_locations.draft.sql: draft, adds is_trade column and check
- supabase/drafts/20261118130000_cc25_trade_locations.rollback.sql: guarded rollback
- src/lib/connector/tools/collection-query.ts: loads Trade places, filters them out, adds note
- src/lib/connector/tools/collection-filters.ts: include_trade input
- src/lib/connector/tools/collection-view.ts: optional location_id on the row type
- docs/oracle/contracts/connector-collection-search.types.ts: include_trade in contract
- src/lib/connector/__tests__: trade-places tests, view-db helper, filter list test
- docs/oracle/reports: cc25 report and throwaway-database evidence

</details>
