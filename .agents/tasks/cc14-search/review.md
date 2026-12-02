# CC-14 collection search and card-library backfill (prepared only)

Adds rules-text, Legendary, commander, no-card-data filters, sorting and two new summary groupings to the connector search tools, and a dry-run-by-default script (never run) to fill the 100 missing library cards.

Watch for: Scryfall's "prepare" layout is only fixture-tested (possible); the script has had no live dry run (confirmed, no credentials in the worktree).

**Verdict**: APPROVED

## High-level view

Search changes reuse the one batched card-library read that role search already did. Text and commander checks run after the database-side filters, so no database change is needed. Rules text is now off by default in search, matching get_deck. Cards without library data never match a data filter, and the coverage note counts them.

The backfill is split into a pure mapper, a plan/guard module, and a thin script. Writes need `--apply` (or `--rollback`), `CC14_OWNER_APPROVED=yes`, and either `TEST_DB_CONFIRMED=yes` with an `--env-file`, or `--live`. Default is a dry run.

<details>
<summary>Issues (2)</summary>

1. **Layer "prepare" unverified (possible)** — mapper is generic over card_faces and fixture-tested only. Check the first live dry-run output before approving apply.
2. **Cards with a library row but no text (likely, minor)** — when roles and text are both used, the "no rules text" count uses the role-style check. Wording differs slightly from text-only searches; no wrong results.

</details>

<details>
<summary>Details</summary>

### Requested checks

No file under supabase/migrations changed (confirmed: the diff name list has zero matches). No database write exists in the search code. The only writes are in the draft script, behind `writeRefusal` in `src/lib/ref-card-backfill-plan.ts`. It refuses unless apply is set, `CC14_OWNER_APPROVED` is `yes`, and (`TEST_DB_CONFIRMED=yes` with an env file, or `--live`) holds. Rollback uses the same guard. Both paths in the script call it before touching the database (confirmed). Tests cover refusals, idempotence and rollback (33 passing per findings).

`include_rules_text` defaults to false in `search-collection.ts` (confirmed). The facts test now sends `true` explicitly, and the contract and the card-facts doc were updated.

TIDY-01: the registry test now asserts `/no prices/i` for get_deck, and the report and the final report both name it (confirmed).

### Owner isolation and sync

The new filters push down through the existing `scopedView` read, which carries user_id. The new `readLibrary` reads only the shared `ref_cards` library, as role search did before. The isolation test was extended. Contract section 14, the types file, the tool descriptions and the tests were updated together, and the registry test asserts every new input name appears in both descriptions.

### Recorded verification

Commit messages and findings record 359 pass, 4 skipped, 0 fail across connector and backfill suites. Typecheck shows only the 4 pre-existing errors. ESLint shows one pre-existing error in untouched list-decks.ts. No live database access.

</details>

<details>
<summary>File map</summary>

Full diff: `git diff b637d79...HEAD` in the cc14-search worktree.

- src/lib/connector/tools/* — new filters, sort, groupings, shared library read
- src/lib/connector/__tests__/* — new cc14 tests, TIDY-01 fix, fake view extended
- src/lib/ref-card-backfill*.ts — mapper, plan and guards, tests
- supabase/drafts/cc14-* — script, rollback SQL, README
- docs/oracle/contracts, reports — section 14, types, final report

</details>
