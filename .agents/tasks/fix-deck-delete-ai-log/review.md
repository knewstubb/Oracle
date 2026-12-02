# Review: fix-deck-delete-ai-log
Verdict: APPROVED. No blockers.

## Requirements check
- Cause: the foreign keys ai_change_log.deck_id and other_deck_id are ON DELETE SET NULL, and that automatic update hit the append-only guard (20261116150000 lines 82-83, 125-135). Confirmed in source.
- New migration 20261117120000_ai_change_log_allow_deck_delete.sql replaces the guard function only. The existing migration is untouched. The diff contains no data changes and nothing applied to live.
- The guard lets deck_id or other_deck_id go from set to NULL only when no decks row with that id exists. All other columns stay frozen, and the already-undone check is kept. A deck that still exists cannot be cleared by hand, and a nonexistent deck id cannot be written, so the exemption is not reachable by ordinary edits.
- Already-undone rows: a deck delete clears the reference without raising ai_change_log_already_undone, but only if undone_at and undone_by are unchanged. Any other change on an undone row is still refused.
- History kept: deck_name, other_deck_name and card_name snapshots remain. The test asserts both log rows remain after the delete.
- ai_pending_changes has no guard trigger, so its SET NULL already worked. The test covers it.

## Other blockers examined
Listing every CREATE TRIGGER in supabase/migrations shows only these: location create and rename, folders updated_at, deck_card copy identity validation, copy keep-one-place, deck_cards copy availability, and ai_change_log_guard. None is a BEFORE UPDATE or DELETE guard on a table that a deck delete cascades to or nulls, other than ai_change_log_guard. A grep of REFERENCES decks found no foreign key without CASCADE or SET NULL. The developer report lists the other SET NULL and CASCADE tables.

## Tests and evidence (from commit message and report, not re-run)
- The new db test passes 2/2 and fails 2/2 without the migration.
- npm test: 2 failed (known TIDY-01/TIDY-02), 3456 passed. Typecheck and lint show 4 pre-existing errors each, in untouched files. No new failures.
- The test covers: delete as deck_id, delete as other_deck_id, a pending row referencing the deck as both, an undone row, and refusal of edits to card_name, deck_name, deck_id=NULL on a live deck, deck_id=999, after, and approved_by_owner.
- Limitation, disclosed by the developer: the test deletes the deck row directly on a minimal schema. It does not run delete_deck_with_release. That is acceptable, because the function's delete is the same DELETE on decks and the full schema is unavailable locally. The test skips itself when Postgres is not installed.

## Live database step (needs OWNER APPROVAL)
Run only supabase/migrations/20261117120000_ai_change_log_allow_deck_delete.sql. It is one function replacement with no data change. It can be reversed by re-running the guard function from 20261116150000. The developer report states this under Open questions and flags it as needing approval. Until it is run, deleting a deck Claude edited still fails on the live app.
