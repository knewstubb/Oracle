-- DRAFT FOR OWNER APPROVAL. NOT APPLIED. Do not run on the hosted database until the owner approves (after the rehearsal below).
-- Feature: combos and EDHREC scores, slice 2 (saved EDHREC card scores per commander). Brief: docs/oracle/briefs/combos-and-edhrec-scores.md
-- Contract: docs/oracle/contracts/edhrec-card-scores.md (section 4). Audit: docs/oracle/reports/2026-11-22-gene-combos-and-edhrec-scores-audit.md
-- Numbered after slice 1 (20261122130000_deck_combo_checks) and the latest migration (20261122120000_deck_order). Independent of slice 1.
-- Rollback:  supabase/drafts/20261122140000_edhrec_card_scores.rollback.sql  (reversible; refuses while rows exist unless told to).
-- Rehearsal: supabase/drafts/20261122140000_edhrec_card_scores.rehearsal.sql  (throwaway Postgres only, NEVER the hosted database).
--
-- What this does (and only this):
--   1. One new table public.ref_edhrec_card_scores: ONE row per EDHREC commander page (key = EDHREC slug), holding that commander's
--      card list (name, inclusion, synergy, deck count, type, position) as a list, plus when it was fetched.
--   2. Shared reference data: NO user_id (EDHREC scores are public and the same for every user). Signed-in users may read; nobody but
--      the server key may write. Same pattern as ref_commander_role_targets (Deck health, approved 2026-11-11).
--   3. One function save_edhrec_card_scores(...): the ONLY write path. One row replaced in one statement. It refuses a refresh
--      of a commander that was fetched less than 14 days ago (a backstop for the owner's "at most once per two weeks each").
-- Not destructive: nothing existing is changed. The existing empty table public.ref_edhrec_recommendations is LEFT ALONE; dropping it
-- is a separate step that needs the owner's approval (AGENTS.md rule 5), after a read-only row count.
-- Why a new table and not ref_edhrec_recommendations (the audit said "probably no structural change"; the check says otherwise):
--   * It is keyed to ref_commanders.id (uuid). A deck's commander is not always a ref_commanders row (decks.commander_id can be null
--     while the commander sits in the deck's command zone), and Deck health already keys EDHREC data by EDHREC slug, which also covers
--     partner pairs ("slug1-slug2"). One key everywhere.
--   * It has one row per card and no place to say "EDHREC has no page for this commander" (brief scenario 7) or when the list was fetched.
--     Row-per-card would also need delete-and-reinsert on every refresh, which is a clear-and-recompute. One row per commander is
--     replaced atomically and never half-written.
--   * Nothing reads or writes it today (0 rows on 2026-11-20 [Confirmed: reports/2026-11-20-architect-tag-frequency-proposal.md]).
-- Identifier note (D-003): edhrec_slug is EDHREC's own commander key, not a card id. Inside "cards", the card is identified by NAME as
-- EDHREC gives it (EDHREC supplies no oracle_id or scryfall_id [Confirmed: src/lib/edhrec-client.ts parser]). Matching to the owner's
-- cards is done by the app at read time with the existing name lookup (front face of a two-faced card), the same practice as the
-- card-facts contract (CC-06). A name that does not match is reported as "could not match", never as "not owned".
-- Failures are never saved (D-030): a failed fetch leaves the previous row untouched so it can be served marked Out of date.
BEGIN;
DO $$ BEGIN
  IF to_regclass('public.ref_edhrec_card_scores') IS NOT NULL THEN
    RAISE EXCEPTION 'ref_edhrec_card_scores already exists';
  END IF;
END $$;

CREATE TABLE public.ref_edhrec_card_scores (
  edhrec_slug     text        PRIMARY KEY CHECK (edhrec_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  commander_name  text        NOT NULL CHECK (length(commander_name) > 0),
  status          text        NOT NULL CHECK (status IN ('ok', 'thin', 'not_found')),
  deck_count      integer     CHECK (deck_count IS NULL OR deck_count >= 0),
  cards           jsonb       NOT NULL DEFAULT '[]'::jsonb,
  card_count      integer     NOT NULL DEFAULT 0 CHECK (card_count >= 0),
  parser_version  integer     NOT NULL CHECK (parser_version >= 1),
  fetched_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ref_edhrec_card_scores_cards_is_list CHECK (jsonb_typeof(cards) = 'array' AND jsonb_array_length(cards) <= 400),
  CONSTRAINT ref_edhrec_card_scores_count_matches CHECK (card_count = jsonb_array_length(cards)),
  CONSTRAINT ref_edhrec_card_scores_status_matches CHECK (
    (status = 'not_found' AND card_count = 0) OR (status = 'thin' AND card_count BETWEEN 1 AND 19) OR (status = 'ok' AND card_count >= 20))
);
-- The primary key (edhrec_slug) is the only lookup the app needs. No other index.

COMMENT ON TABLE  public.ref_edhrec_card_scores IS 'EDHREC card scores (inclusion and synergy) per commander page. Shared public reference data, no user_id. Written only by save_edhrec_card_scores(). Contract: docs/oracle/contracts/edhrec-card-scores.md.';
COMMENT ON COLUMN public.ref_edhrec_card_scores.edhrec_slug IS 'EDHREC commander key, for example "korvold-fae-cursed-king"; a partner pair is both slugs joined by "-" and sorted (same rule as commanderSlug in src/lib/edhrec-client.ts). Same key as ref_commander_role_targets. Not a card identifier.';
COMMENT ON COLUMN public.ref_edhrec_card_scores.cards IS 'List of {name, inclusion 0..1, synergy -1..1, deckCount, cardType, position (1 = highest inclusion)}. "name" is the card NAME as EDHREC gives it (no oracle_id/scryfall_id exists in the source, D-003). Lands included.';
COMMENT ON COLUMN public.ref_edhrec_card_scores.status IS 'ok = 20+ cards; thin = 1 to 19 cards; not_found = EDHREC has no page (HTTP 404). A failed fetch is never saved.';
COMMENT ON COLUMN public.ref_edhrec_card_scores.fetched_at IS 'When the list was fetched. Fresh for 14 days (owner answer Q2, 2026-11-22). Every answer that uses this row shows this date.';

ALTER TABLE public.ref_edhrec_card_scores ENABLE ROW LEVEL SECURITY;
CREATE POLICY ref_edhrec_card_scores_read ON public.ref_edhrec_card_scores FOR SELECT TO authenticated USING (true);
REVOKE ALL ON TABLE public.ref_edhrec_card_scores FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.ref_edhrec_card_scores TO authenticated;
GRANT ALL ON TABLE public.ref_edhrec_card_scores TO service_role;

-- The only write path: replace one commander's row. One statement = all or nothing.
-- Errors (message text): scores_invalid, scores_fresh_enough.
-- scores_fresh_enough: a row for this slug was fetched less than 14 days ago AND parser_version is not newer. Nothing is written.
-- Returns {"ok": true, "fetched_at": "<timestamp>", "card_count": n}.
CREATE FUNCTION public.save_edhrec_card_scores(
  p_slug            text,
  p_commander_name  text,
  p_status          text,
  p_deck_count      integer,
  p_cards           jsonb,
  p_parser_version  integer
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_prev_at timestamptz; v_prev_ver integer; v_at timestamptz; v_n integer;
BEGIN
  IF p_slug IS NULL OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR p_commander_name IS NULL OR length(p_commander_name) = 0
     OR p_status IS NULL OR p_status NOT IN ('ok', 'thin', 'not_found')
     OR p_cards IS NULL OR jsonb_typeof(p_cards) <> 'array' OR jsonb_array_length(p_cards) > 400
     OR p_parser_version IS NULL OR p_parser_version < 1 OR (p_deck_count IS NOT NULL AND p_deck_count < 0) THEN
    RAISE EXCEPTION 'scores_invalid';
  END IF;
  v_n := jsonb_array_length(p_cards);
  IF (p_status = 'not_found' AND v_n <> 0) OR (p_status = 'thin' AND v_n NOT BETWEEN 1 AND 19) OR (p_status = 'ok' AND v_n < 20) THEN
    RAISE EXCEPTION 'scores_invalid';
  END IF;
  -- every card needs a name; inclusion 0..1 and synergy -1..1 when present (a missing number is allowed, a wrong one is not)
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_cards) AS c
     WHERE jsonb_typeof(c) <> 'object'
        OR jsonb_typeof(c -> 'name') IS DISTINCT FROM 'string' OR length(c ->> 'name') = 0
        OR CASE WHEN NOT (c ? 'inclusion') THEN false ELSE
             CASE jsonb_typeof(c -> 'inclusion') WHEN 'null' THEN false WHEN 'number' THEN (c ->> 'inclusion')::numeric NOT BETWEEN 0 AND 1 ELSE true END END
        OR CASE WHEN NOT (c ? 'synergy') THEN false ELSE
             CASE jsonb_typeof(c -> 'synergy') WHEN 'null' THEN false WHEN 'number' THEN (c ->> 'synergy')::numeric NOT BETWEEN -1 AND 1 ELSE true END END
  ) THEN
    RAISE EXCEPTION 'scores_invalid';
  END IF;
  -- lock this slug's row (if any) so two refreshes of the same commander cannot both pass the freshness check
  PERFORM pg_advisory_xact_lock(hashtext('edhrec_card_scores:' || p_slug));
  SELECT fetched_at, parser_version INTO v_prev_at, v_prev_ver FROM public.ref_edhrec_card_scores WHERE edhrec_slug = p_slug;
  IF FOUND AND v_prev_at > now() - interval '14 days' AND p_parser_version <= v_prev_ver THEN
    RAISE EXCEPTION 'scores_fresh_enough';
  END IF;
  INSERT INTO public.ref_edhrec_card_scores (edhrec_slug, commander_name, status, deck_count, cards, card_count, parser_version, fetched_at)
  VALUES (p_slug, p_commander_name, p_status, p_deck_count, p_cards, v_n, p_parser_version, now())
  ON CONFLICT (edhrec_slug) DO UPDATE
    SET commander_name = EXCLUDED.commander_name, status = EXCLUDED.status, deck_count = EXCLUDED.deck_count,
        cards = EXCLUDED.cards, card_count = EXCLUDED.card_count, parser_version = EXCLUDED.parser_version, fetched_at = EXCLUDED.fetched_at
  RETURNING fetched_at INTO v_at;
  RETURN jsonb_build_object('ok', true, 'fetched_at', v_at, 'card_count', v_n);
END;
$function$;
REVOKE ALL ON FUNCTION public.save_edhrec_card_scores(text, text, text, integer, jsonb, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_edhrec_card_scores(text, text, text, integer, jsonb, integer) TO service_role;
COMMIT;
