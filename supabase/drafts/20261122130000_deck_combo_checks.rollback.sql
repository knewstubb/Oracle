-- ROLLBACK for 20261122130000_deck_combo_checks.draft.sql. APPLIED 2026-11-22.
-- Removes: save_deck_combo_check and the table deck_combo_checks (with its index, policy and constraints). Nothing else.
-- The saved checks are a copy that can be rebuilt by pressing Check again, but rebuilding costs one Spellbook request per deck,
-- so this REFUSES while any row exists unless the session first runs:  SET oracle.confirm_drop_deck_combo_checks = 'yes';
-- The old public.deck_combos table is never touched by the draft or by this rollback.
BEGIN;
DO $$
BEGIN
  IF to_regclass('public.deck_combo_checks') IS NULL THEN
    RAISE EXCEPTION 'deck_combo_checks is not applied';
  END IF;
  IF COALESCE(current_setting('oracle.confirm_drop_deck_combo_checks', true), '') <> 'yes'
     AND EXISTS (SELECT 1 FROM public.deck_combo_checks) THEN
    RAISE EXCEPTION 'cannot roll back: saved combo checks exist (set oracle.confirm_drop_deck_combo_checks = ''yes'' to discard them)';
  END IF;
END $$;
DROP FUNCTION public.save_deck_combo_check(uuid, integer, text, jsonb, jsonb, integer, integer, integer);
DROP TABLE public.deck_combo_checks;
COMMIT;
