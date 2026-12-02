# CC-15 implementation plan: Claude creates and sets up a deck

## Owner question at the top

No owner decision blocks the build. The build produces drafts and throwaway tests only. Two things need the owner's yes before anything goes live (see "Live steps, all need owner approval").

One read-only live check is requested, not blocking: confirm that `deck_strategy` has a unique key on `deck_id` and which columns `decks` requires. Plain words for the owner: "May we read the column list of two tables in the real database, without reading or changing any of your data?" If the owner declines, the throwaway test uses the app's own save routes as the reference, and the live apply stays at "Approximate".

## Settled open points (flagged, not silent)

1. **Split of migrations.** Two separate files, each with its own rollback and its own throwaway test, applied one at a time.
   - DB-A `supabase/drafts/20261117200000_cc15a_new_change_kinds.draft.sql` (foundation): keeps all four new change kinds (`deck_create`, `deck_setup`, `box_create`, `box_move`) as the Architect wrote it, even though the two box kinds belong to CC-16 (out of scope). Reason: adding the kinds later would mean a third swap of the same log constraint and a third wrapper layer on Undo. The box kinds do nothing until CC-16, because no row of those kinds can exist and the helpers they call do not exist yet. Flagged for the owner in the report.
   - DB-B `supabase/drafts/20261117200100_cc15b_deck_create_setup.draft.sql`: the two new routines, their Undo helpers, the Undo blocker. It refuses to run unless DB-A is present (the draft already checks this).
   - Both stay in `supabase/drafts/` (not moved to `supabase/migrations/`) until the owner approves and Gene applies them. This is the CC-13 pattern (CC-13 moved to migrations only after it was applied).
2. **Build on d14e9b0.** Undo of a deck creation deletes the deck, and the log rows pointing at it get their deck reference cleared by the database. That is exactly what migration `20261117120000_ai_change_log_allow_deck_delete.sql` allows. So the DB-B throwaway test applies it first, and DB-B must be applied live AFTER it. The report says so.
3. **Architect report items needing an owner decision.** All five questions in its section 10 are already answered in status.md ("Owner answers 2026-11-17"). Q1 (bracket, yes with Undo) and the narrow delete are the only ones that touch CC-15. Q2 to Q5 belong to CC-16 to CC-18 and are out of scope. Nothing is left open for CC-15.
4. **Things the Architect marked "Approximate" that this build must settle** (each has a named check below): `decks` column defaults; `deck_strategy` unique key on `deck_id`; `set_deck_command_zone` behaviour; whether `ai_list_recent_changes` marks the new kinds owner-only.
5. **Draft changes the Developer must make** (found while reading; all small, none changes behaviour the owner approved):
   - In `ai_create_deck`, move the duplicate-name check to after the per-user advisory lock, so two parallel calls cannot both pass.
   - Commander colours: the draft stores `colour_identity` from the input, but the app's resolver returns no colours. The tool must fetch them with the existing card-facts loader and pass them in (the manual create route also stores them).
   - `deck_cards.categories`: the manual create route does not set `["Commander"]`. Keep what the manual route does (no categories) so Claude-made and hand-made decks match.
   - Format check: the manual route compares `format === 'commander'`. Use the same values from `src/lib/format-config` for the tool's format list.
   - Both draft files must be re-checked against the real migrations, not memory (signature of `set_deck_command_zone(integer, uuid, integer, integer, text, integer)` is confirmed in `supabase/migrations/20261023170100_set_deck_command_zone.sql`).

## Live steps, all need owner approval (AGENTS.md rule 5). Nothing below is run by this task.

Order, each applied alone, each after a throwaway rehearsal passed:
1. `supabase/migrations/20261117120000_ai_change_log_allow_deck_delete.sql` (from d14e9b0, not applied yet; also fixes the owner's manual delete).
2. DB-A foundation (renames Undo and Undo-blocker functions, widens the log's allowed kinds; no data changed).
3. DB-B deck create/setup (adds the first Claude-related delete: Undo of an EMPTY Claude-created deck, owner only).
4. Save the matching code to main in the same window as step 3 (code and database disagree if only one ships).
Prerequisite already met: CC-13 is applied (its file sits in `supabase/migrations/`).

## Plan

- [ ] 1. **DB-A foundation: finish, test, add rollback.** Re-read `supabase/drafts/20261117200000_cc15a_new_change_kinds.draft.sql` against `supabase/migrations/20261116190000_ai_deck_category.sql` (the wrapper pattern it copies; note the live Undo is already a wrapper over `_ai_undo_group_v1`, so the new `_prev` is a second layer, which is fine). Write `20261117200000_cc15a_new_change_kinds.rollback.sql` (restore names and constraint; refuse if any row of a new kind exists). Add `_ai_limits_new()` to the code in `src/lib/connector/edit-config.ts` as `AI_LIMITS_NEW` with an equality test beside the existing one in `src/lib/connector/__tests__/edit-tools.test.ts` (it reads the SQL and compares, like `AI_LIMITS`; read the draft until it is applied).
  Files: the two drafts above, `src/lib/connector/edit-config.ts`, `src/lib/connector/__tests__/edit-tools.test.ts`.
  Verify (throwaway database, never the hosted one): local Postgres 17 cluster, as in `docs/oracle/reports/2026-11-17-tester-cc13-verify.md` (reuse its stand-in schema and helper routines; read it first). Apply in order: the real migrations up to `20261117100000_cc13_loosen_limits.sql`, then `20261117120000`, then DB-A. Check: old kinds still work through the front doors (add, remove, undo of a `deck_add` group, a `deck_category` group); the constraint now accepts the four names and rejects an invented one; a Claude Undo of an inserted `deck_create` row returns `owner_only`; running DB-A twice refuses; rollback then restores everything and a re-apply works. Save the script and output under `docs/oracle/reports/` evidence. Then `npx vitest run src/lib/connector/__tests__/edit-tools.test.ts`, expect pass.

- [ ] 2. **DB-B deck create/setup: finish, test, add rollback.** Apply the draft changes listed in point 5 above. Write `20261117200100_cc15b_deck_create_setup.rollback.sql` (drop the functions, restore the stub `_ai_blocker_new`; refuse if any `deck_create` or `deck_setup` row exists).
  Files: `supabase/drafts/20261117200100_cc15b_deck_create_setup.draft.sql` and its rollback.
  Verify (same throwaway cluster, DB-A already applied, plus the REAL `set_deck_command_zone` migration and a `deck_strategy` stand-in with a unique key on `deck_id`). Cases, each asserted:
  - create: deck exists, empty, not active, commander row is Planned (no copy); log row `deck_create`; Commander format without a commander refused; duplicate name (different letter case) refused; 11th deck in an hour refused; 26th open empty deck refused; connection switched off refused.
  - setup: bracket 1 to 4 and null; 5 refused; notes of 4001 characters refused; commander swap; only the changed keys written; budget and table-context columns untouched; no-change returns `no_change` with no log row.
  - Undo of setup by Claude and by owner works; refused with `changed_since` when the owner edited the same field after.
  - Undo of creation: Claude gets `owner_only`; owner on an empty deck removes deck, strategy row and commander row, and the log row stays with its name snapshot and is marked undone (needs `20261117120000`; also run once WITHOUT it to record that it fails, proving the dependency); owner refused with `deck_not_empty` once any card is added, `deck_in_use` when a copy is attached, a Picklist step exists, or a folder is set; `too_old` after 7 days; `already_undone`.
  - Recent changes lists the new kinds and shows the blocker; a Claude-made deck can also be deleted by hand afterwards (the owner's original complaint).
  - isolation: a second user id gets `deck_not_found` for every setup, Undo and blocker call on the first user's deck, and sees none of its log rows.
  - rollback and re-apply.

- [ ] 3. **Claude tools (code).** Depends on 1 and 2 only for the database names.
  - `src/lib/connector/write-types.ts`: add gateway methods `createDeck` and `setDeckSetup` and result types (types file `docs/oracle/contracts/claude-connector-cc15-deck-create.types.ts` plus a short `.md` contract written first; the Architect report named `connector-cc15-18.types.ts`, but the existing files are `claude-connector-<slug>.*`, so follow that).
  - `src/lib/connector/write-gateway.ts`: two `rpc(...)` calls to `ai_create_deck` and `ai_set_deck_setup`. The user id and connection id come from the verified token (`ctx.userId`, `ctx.connectionId`); no tool input has a user id field.
  - `src/lib/connector/tools/edit-tools.ts`: strict zod inputs `createDeckInput { name 1-100, format (enum from the app's format list), commander? { name } }` and `setDeckSetupInput { deck_id, commander? { name }, strategy_notes? max 4000, bracket? 1-4 or null, at least one field }`, no `dry_run`. Handlers resolve the commander name with the existing `resolveNames`, fetch its colours with `fetchCardFacts`, pass `scryfall_id` and `oracle_id` (never match names in SQL), and shape output with the existing "Nothing was changed." refusal style.
  - `src/lib/connector/tools/index.ts`: register `create_deck` and `set_deck_setup` with `EDIT_ANNOTATIONS`; update the text of `list_decks`, `get_deck` and `undo_change` (they currently say Claude cannot set a bracket; undo text must say deck creation is owner-only).
  - `src/lib/connector/tools/bracket.ts`: change `BRACKET_WHY_EMPTY` and the header comment (no longer "Claude cannot set them"). Update `__tests__/bracket.test.ts` and any snapshot that holds this text.
  - `src/lib/connector/edit-config.ts`: add both names to `CONNECTOR_WRITE_TOOLS`. Do NOT touch `BLOCKED_TOOL_NAMES`; `delete_deck` stays blocked. Names must not start with `import_`, `sync_`, `bulk_`.
  - `src/lib/connector/change-sentences.ts` and `change-groups.ts`: `describeGroup` sentences for `deck_create` ("Claude created the deck X (format, commander).") and `deck_setup` (naming the fields changed); refusal texts for `deck_not_empty`, `deck_in_use`, `deck_gone`, `changed_since` for decks, in plain words ("Can't remove TEST C: it has a card on it now. Remove the card first or delete the deck by hand."). Check how `owner_only` reaches `ChangeLogRow` (the database's `ai_list_recent_changes` must mark `deck_create` owner-only; if not, add it in DB-B and test it in step 2).
  - Owner screen: find where Recent changes renders (search `undoAsOwner` consumers in `src/lib/connector/owner-api.ts` and the Recent changes component) and confirm a `deck_create` row shows an Undo button and the refusal text; add only what is missing.
  Verify: `npx vitest run src/lib/connector` then `npm run typecheck`, expect no new errors.

- [ ] 4. **Unit tests for each new tool** (same commit as 3, files under `src/lib/connector/__tests__/`; patterns in `edit-tools.test.ts`, `mock-db.ts`, `registry-and-isolation.test.ts`).
  Cases: create deck (name, format, commander resolved, colours passed, no user id accepted: an extra `user_id` key is rejected by the strict schema); Commander without commander refused; duplicate name refusal text; set bracket and strategy (one call, both), bracket 5 and notes over 4000 rejected, empty patch rejected; setup Undo by Claude via `undo_change`; **Undo of an empty created deck**: owner path via `undoAsOwner` returns success; **Undo refused once a card is on it**: gateway returns `deck_not_empty` and the text is plain and ends "Nothing was changed."; Claude's `undo_change` on a `deck_create` group is refused as owner-only; **Claude cannot delete**: registry test asserts no tool named `delete_deck` or anything with a delete verb, `isBlockedToolName('delete_deck')` still true, and the tool list equals the snapshot plus exactly the two new names (update the snapshot in `registry-and-isolation.test.ts`, and the destructive-hint test stays at two tools).
  Verify: `npx vitest run src/lib/connector`, all pass.

- [ ] 5. **Read-only isolation check (Tester style).** Extend `registry-and-isolation.test.ts` so both new handlers are called as owner A with owner B's deck id and with a copy of B's data present in the mock database; expect not-found errors and no write call for A. Then write a short read-only script step in the report: against the throwaway database from step 2, with two users, run each new function as user B on user A's deck and list what B can read from `ai_change_log` through the scoped (non-service) role; expect zero rows. No live database and none of the owner's real decks are touched.
  Verify: `npx vitest run src/lib/connector/__tests__/registry-and-isolation.test.ts`; step 2 isolation assertions pass.

- [ ] 6. **Full check.** Run `npm run check` in the worktree.
  Expected: only the known failures remain: TIDY-01 (one failing test) and TIDY-02 (four type errors) plus the four lint errors the CC-13 rehearsal recorded (including `PicklistV2.tsx:672`). Any other failure is fixed before finishing. Record the counts before and after.

- [ ] 7. **Test plan G2 update.** Edit "Create and set up decks (CC-15) — not built yet" in `docs/oracle/test-plan-2026-11-17.md` (main checkout; the file is untracked in the worktree, so edit there) to match what was built: heading no longer "not built yet" but "built, waiting for the database changes to be applied"; Step 1 asks for TEST C with a commander and format; step 2 sets bracket and notes and checks the Deck strategy screen and Recent changes ("Set by Claude"); step 3 covers owner Undo of the empty deck, refusal with a plain reason once a card is added, and deleting a Claude-made deck by hand; step 4 Claude cannot delete TEST A (it has no delete tool; ask and note its answer); step 5 about locked decks stays as written only if still true. Also fix line 8 ("CC-15 is not built") and the sentence in the section list that says you make TEST A and B by hand, only once the live steps are done (state "after apply" so the plan is not wrong today). Do not edit `decisions.md` or `status.md`; Gene records the D-034a amendment (wording is in the Architect report, section 2).
  Verify: re-read the section; every checkbox maps to a tool or screen that exists in step 3.

- [ ] 8. **Report.** Write `docs/oracle/reports/2026-11-17-developer-cc15-deck-create.md` in the AGENTS.md format. It must name: the two migrations and their separate tests, the d14e9b0 dependency, the live steps list above, the box kinds in DB-A, and "Challenges": D-034a "never delete a deck" versus the owner-approved narrow delete (Gene records). Start the final message with `Status: <DONE|PARTIAL|BLOCKED>`.

## Digest

Build and test commands (read from `package.json`): test `npm test` (`vitest --run`); types `npm run typecheck`; lint `npm run lint`; all three `npm run check`. No local Supabase stack in the repo (no `supabase/config.toml`); the throwaway database is a local Postgres 17 cluster (`psql` is installed at `/opt/homebrew/bin/psql`; the CC-13 Tester built one). Known failures today: TIDY-01 (1 test), TIDY-02 (4 type errors), 4 lint errors (from `docs/oracle/reports/2026-11-17-gene-cc13-rehearsal.md`; I did not run `npm run check` myself).

Worktree: `/Users/bradknewstubb/Developer/Personal/oracle_app/.worktrees/cc-15` (HEAD d14e9b0). `supabase/drafts/` in the worktree lacks the cc15 drafts; they live in the main checkout. Copy them into the worktree's `supabase/drafts/` before editing, and edit docs in the main checkout.

| File | Block to change | Covered by |
|---|---|---|
| `supabase/drafts/20261117200000_cc15a_new_change_kinds.draft.sql` (111 lines, main checkout) | whole file; `ai_undo_group` front door, `_ai_undo_blocker` front door, `_ai_limits_new()` | throwaway test (step 1) |
| `supabase/drafts/20261117200100_cc15b_deck_create_setup.draft.sql` (234 lines, main checkout) | `ai_create_deck` (move name check after lock; colours), `ai_set_deck_setup`, `_ai_undo_deck_create`, `_ai_undo_deck_setup`, `_ai_blocker_new` | throwaway test (step 2) |
| `src/lib/connector/edit-config.ts` | add `AI_LIMITS_NEW`; add two names to `CONNECTOR_WRITE_TOOLS` | `edit-tools.test.ts` equality test, registry snapshot |
| `src/lib/connector/write-types.ts` | `Gateway` interface: add `createDeck`, `setDeckSetup` | typecheck |
| `src/lib/connector/write-gateway.ts` | `createGateway()` object: two `rpc<...>(admin(), 'ai_create_deck' / 'ai_set_deck_setup', ...)` | tools tests with a stub gateway |
| `src/lib/connector/tools/edit-tools.ts` | new inputs and handlers beside `setCategoryInput` / `setCardCategory`; helpers `resolveNames`, `submit`, `fail` already there | `edit-tools.test.ts` |
| `src/lib/connector/tools/index.ts` | `CONNECTOR_TOOLS` array (edit(...) entries); `list_decks`, `get_deck`, `undo_change` text | `registry-and-isolation.test.ts` snapshot |
| `src/lib/connector/tools/bracket.ts` | `BRACKET_WHY_EMPTY` and header comment | `bracket.test.ts` |
| `src/lib/connector/change-sentences.ts` | `describeGroup` switch (add `deck_create`, `deck_setup` before `default`), `undoRefusalText` switch | new tests in `edit-tools.test.ts` |
| `docs/oracle/test-plan-2026-11-17.md` | section G2 "Create and set up decks (CC-15)", lines about 233 to 250, and line 8 | read-through |

Verified by reading: `ai_change_log` columns (`deck_id` and `other_deck_id` are `ON DELETE SET NULL`; `deck_card_id` has no foreign key; `undone_at`/`undone_by` pair check); `d14e9b0` guard lets those two columns go to NULL only when the deck is gone; the manual create route inserts `decks` with random id, `is_active false`, and the commander row without categories; `set_deck_command_zone` signature; the CC-13 `ai_list_recent_changes` loops over all rows of any kind and asks `_ai_undo_blocker`, so new kinds need only the front door; tool names `import_`, `sync_`, `bulk_` are blocked by `isBlockedToolName`.

Not verified (the throwaway test must settle): unique key on `deck_strategy.deck_id` (no migration in the repo defines the table, only its row policies); `decks` column defaults and NOT NULLs; how `ai_list_recent_changes` fills `owner_only`; everything in the two drafts has never been run.
