-- ROLLBACK for 20261122140000_edhrec_card_scores.draft.sql. NOT APPLIED.
-- Removes: save_edhrec_card_scores and the table ref_edhrec_card_scores (with its policy and constraints). Nothing else.
-- The saved scores are a copy of public data that can be fetched again, but a re-fetch is about 24 requests to EDHREC and the owner
-- wants those few, so this REFUSES while any row exists unless the session first runs:  SET oracle.confirm_drop_edhrec_card_scores = 'yes';
-- The existing public.ref_edhrec_recommendations table is never touched by the draft or by this rollback.
BEGIN;
DO $$
BEGIN
  IF to_regclass('public.ref_edhrec_card_scores') IS NULL THEN
    RAISE EXCEPTION 'ref_edhrec_card_scores is not applied';
  END IF;
  IF COALESCE(current_setting('oracle.confirm_drop_edhrec_card_scores', true), '') <> 'yes'
     AND EXISTS (SELECT 1 FROM public.ref_edhrec_card_scores) THEN
    RAISE EXCEPTION 'cannot roll back: saved EDHREC scores exist (set oracle.confirm_drop_edhrec_card_scores = ''yes'' to discard them)';
  END IF;
END $$;
DROP FUNCTION public.save_edhrec_card_scores(text, text, text, integer, jsonb, integer);
DROP TABLE public.ref_edhrec_card_scores;
COMMIT;
