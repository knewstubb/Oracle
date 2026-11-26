# Report: combos-and-edhrec-scores-contracts
Role: Architect
Status: DONE
Task as received: Stored-data drafts and contracts only for combos and EDHREC scores (brief `docs/oracle/briefs/combos-and-edhrec-scores.md`, audit `docs/oracle/reports/2026-11-22-gene-combos-and-edhrec-scores-audit.md`, spec `docs/oracle/specs/combos-tab.md`). Owner answers: Q2 combo checks never expire by time, EDHREC scores fresh 14 days; Q4 every deck with a commander; Q5 combos first, scores a separate slice; Q6 Claude may trigger a check or refresh; Q7 few, slow, polite EDHREC requests. No production code, nothing applied to the hosted database.
## Summary for the owner
Combos will be saved per deck and per user, with the date and a fingerprint of the deck's cards, so a combo list refreshes only when the deck changes or you press Check again. EDHREC scores will be saved once per commander and shared, because they are public, and "do you own it" is always worked out from your own collection. Claude gets four tools (two read, two refresh). Two small stored-data drafts are ready, rehearsed offline and not applied. Decisions for you are listed below.
## Changed files
- `docs/oracle/contracts/combos-tab.md` — combo check contract (Spellbook request, fingerprint, saved shape, freshness, routes)
- `docs/oracle/contracts/edhrec-card-scores.md` — scores contract (request politeness, shared storage, freshness, load job)
- `docs/oracle/contracts/claude-connector-combos-and-edhrec-scores.md` — the four tools, limits, never-from-another-user rules, cache-write path
- `docs/oracle/contracts/combos-and-edhrec-scores.types.ts` — reference types (compiles under `tsc --strict`)
- `supabase/drafts/20261122130000_deck_combo_checks.{draft,rollback,rehearsal}.sql` — slice 1 stored data
- `supabase/drafts/20261122140000_edhrec_card_scores.{draft,rollback,rehearsal}.sql` — slice 2 stored data
- `docs/oracle/plans/2026-11-22-combos-and-edhrec-scores-slice-plan.md` — slices 1a to 2b, tests, deletions
## New decisions made (need owner confirmation)
- Shared versus per user: combos are **per user** (the result answers "this deck"; Spellbook's data is not copied); EDHREC scores are **shared** (public and the same for everyone).
- Combos go in a **new table**, not new columns on `deck_combos` (old required text column in an unreadable format; hosted columns only known from the audit). Old table untouched.
- Scores go in a **new table, one row per commander keyed by EDHREC slug**, not the empty `ref_edhrec_recommendations`. This differs from the audit's "probably no structural change": that table is keyed to `ref_commanders`, has no place for "EDHREC has no page" or a fetched date, and a refresh would delete and re-insert rows.
- The 14-day rule is enforced in the database as a backstop and applies to "no page" commanders too (a brand-new commander waits 14 days). 7 days for that case is a one-line change.
- 403 from EDHREC is not saved as "no page" (the old client treated it so). Slice 2a checks what EDHREC really returns.
- Claude-triggered checks and refreshes need a narrow server-key write path (two functions only). Not covered by D-034a; wording proposed in the connector contract for Gene to put to the owner.
- A same-deck 60 second cooldown for Spellbook, 1.5 s minimum gap for EDHREC, request headers using a contact text from the environment (the owner supplies it).
## Assumptions
- Spellbook `find-my-combos` request body, paging and two-faced naming are `[Approximate]`; slice 1a starts with one live call and updates the contract.
- Every deck card has an `oracle_id`; slice 1a measures this read-only.
- Hosted `deck_combos` is still empty (last counted 2026-11-06); not re-checked, no database call made.
- Postgres on the host (rehearsal) is version 17; the hosted version was not checked. Hosted `decks.id` is an integer and `auth.users` exists (from `deck_combos` and earlier drafts).
- Numbers for response sizes and row counts are estimates and are measured in the build.
## Challenges to locked decisions
- none (D-034a gap noted above as a proposed recording, not a conflict). Note for Gene: the vocabulary "Last checked + Refresh" versus this tab's "Checked <date>" + "Check again" (D-043) still needs the owner's yes.
## Open questions
- Contact text for the `OUTBOUND_CONTACT` setting.
- Whether to keep the 14 days for a "no page" commander.
- Whether the owner wants a log of Claude-triggered fetches (not designed).
## Verification
- Numbering: latest migration is `20261122120000_deck_order.sql` in `supabase/migrations/`; drafts use `20261122130000` and `20261122140000`.
- Throwaway engine: `initdb` and `pg_ctl` of the local PostgreSQL 17 in `/tmp`, own socket and port, no network, then stopped and deleted. Nothing touched the hosted database.
- `psql -v ON_ERROR_STOP=1 -f supabase/drafts/20261122130000_deck_combo_checks.rehearsal.sql` — exit 0, 14 PASS lines: apply with old `deck_combos` untouched; first save; second save replaces (one row per deck, real totals kept); another user's and unknown decks refused with `deck_not_found` and nothing changed; five bad inputs refused; a failing save leaves the old check; user A sees only A's row, B sees none of A's, signed-in users cannot insert, update, delete or call the function, anon cannot read; deleting a deck removes its check; rollback refuses while a row exists, works with confirmation and leaves the old table; empty rollback needs no confirmation and re-apply works; applying twice is refused.
- `psql -v ON_ERROR_STOP=1 -f supabase/drafts/20261122140000_edhrec_card_scores.rehearsal.sql` — exit 0, 13 PASS lines: apply; ok, thin and not_found rows saved; refresh inside 14 days refused with nothing changed; after 15 days the row is replaced whole (100 cards became 60); a newer parser version may replace early; ten bad inputs refused and null or missing numbers allowed; a failing save leaves the old row; signed-in users read but cannot write or call the function, anon cannot read; existing `ref_edhrec_recommendations` untouched; rollback refuses with rows, works with confirmation; apply, empty rollback, apply again, double apply refused.
- The ERROR lines in those logs are the deliberate refusals (rollback with rows, second apply) and each is followed by a PASS.
- `tsc --noEmit --strict --target es2022 --skipLibCheck docs/oracle/contracts/combos-and-edhrec-scores.types.ts` — exit 0.
- No app build or test run (no production code changed).
