# Report: combos-and-edhrec-scores (Gate 3 design and stored-data drafts)
Role: Designer and Architect (close-out)
Status: DONE
Task as received: Continue feature "combos and EDHREC card scores": Gate 3 design (Combos tab mockup and spec) and stored-data drafts only; no production code; nothing applied to the hosted database

## Summary for the owner
The Combos tab is designed as a clickable mockup with a written spec, and two stored-data changes are drafted and rehearsed on a throwaway database. Nothing was applied to the hosted database and no app code changed. You need to approve the mockup, and separately each stored-data change, before building starts.

## Changed files
- docs/oracle/mockups/combos-tab.html — Combos tab mockup, every state
- docs/oracle/specs/combos-tab.md — spec: states, copy, errors, accessibility, tests
- docs/oracle/contracts/combos-tab.md — saved-combos contract
- docs/oracle/contracts/edhrec-card-scores.md — saved-scores contract
- docs/oracle/contracts/claude-connector-combos-and-edhrec-scores.md — four Claude tools
- docs/oracle/contracts/combos-and-edhrec-scores.types.ts — shared types (compiles under tsc --strict)
- supabase/drafts/20261122130000_deck_combo_checks.draft.sql, .rollback.sql, .rehearsal.sql — slice 1 stored data
- supabase/drafts/20261122140000_edhrec_card_scores.draft.sql, .rollback.sql, .rehearsal.sql — slice 2 stored data
- docs/oracle/plans/2026-11-22-combos-and-edhrec-scores-slice-plan.md — build slices 1a to 2b
- docs/oracle/reports/2026-11-26-designer-combos-tab.md, 2026-11-22-architect-combos-and-edhrec-scores-contracts.md — step reports
- docs/oracle/backlog.md, backlog-details.md — updated in plain words (earlier commit)

## New decisions made (need owner confirmation)
- Combos are per user (saved per deck, no Spellbook data copied). EDHREC scores are shared (public, same for everyone, no user id). Ownership and in-deck flags are always worked out from the user's own collection and never saved.
- Combos go in a new table, not new columns on the old `deck_combos` table (old required text column in an unreadable format; hosted columns known only from the audit).
- Scores go in a new table keyed by EDHREC slug, not the empty `ref_edhrec_recommendations` (that one is keyed to `ref_commanders`, has no "no page" state or fetched date, and refresh would delete and re-insert). This differs from the audit's "probably no structural change".
- A commander with no EDHREC page waits 14 days before a retry (7 days is a one-line change).
- A 403 from EDHREC is not saved as "no page"; slice 2a checks what EDHREC really returns.
- Claude-triggered checks and refreshes need a narrow server-key write path limited to the two save functions. D-034a does not cover it; proposed wording is in the connector contract.
- Wording exception: "Checked <date>" and "Check again" instead of the vocabulary's "Last checked + Refresh" (D-043).
- Owner must supply contact text for the `OUTBOUND_CONTACT` setting used in request headers.
- EDHREC permission must be asked before any public multi-user version (Q7).

## Assumptions
- Combo checks never expire by time; scores are fresh for 14 days.
- Spellbook gets at most one request per deck per 60 seconds; EDHREC requests are at least 1.5 seconds apart, one at a time.
- Spellbook request details and `oracle_id` coverage on deck cards are not yet checked; slice 1a covers both.
- Hosted `deck_combos` row count not re-counted.

## Challenges to locked decisions
- none. Notes for Gene: the vocabulary retires "Claimed" as a status, but the brief and the allocation terminology convention use "Claimed by <deck>". The spec follows the brief; the vocabulary and Cards tab need aligning later.

## Open questions
- See the six Designer questions (Planned-only card, order of "One card away", phone tab, Maybeboard card, "Open" vs "Available", free proxy) in the Designer report, repeated in the owner message.

## Verification
Rehearsals ran on a throwaway PostgreSQL 17 under /tmp with its own socket, then stopped and deleted. ERROR lines in the logs are deliberate refusals, each followed by a PASS.
- Slice 1: `psql -v ON_ERROR_STOP=1 -f supabase/drafts/20261122130000_deck_combo_checks.rehearsal.sql` — exit 0, 14 PASS. Covers saving and replacing one row per deck, refusing another user's deck and bad input, an atomic failure leaving the old row, own-row security with no writes for signed-in users or anon, cascade on deck delete, rollback refusing while rows exist, re-apply with the old `deck_combos` untouched.
- Slice 2: `psql -v ON_ERROR_STOP=1 -f supabase/drafts/20261122140000_edhrec_card_scores.rehearsal.sql` — exit 0, 13 PASS. Covers ok, thin and not_found rows, the 14-day refusal and whole-row replace after 14 days, ten kinds of bad input, an atomic failure leaving the old row, shared read access with no writes, rollback guard, `ref_edhrec_recommendations` untouched.
- Contract types: compiled under `tsc --strict` — passes.
- Mockup opened in a browser: default state rendered, no console errors; not every state clicked.
- `git status` in the worktree — clean before this report.
- `git diff main...HEAD --stat` — docs and `supabase/drafts/` only; nothing in `supabase/migrations/`, no app source changed.
- I did not re-run the rehearsals in this step; results are from the Architect step.
