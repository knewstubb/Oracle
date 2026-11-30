-- APPLIED to the hosted database on 2026-11-22 (owner approved; rolled-back smoke test first, then applied, then verified read-only). Hosted version number is the apply time; this file keeps 20261122130000.
-- Feature: combos and EDHREC scores, slice 1 (saved combo check per deck). Brief: docs/oracle/briefs/combos-and-edhrec-scores.md
-- Contract: docs/oracle/contracts/combos-tab.md (section 4). Audit: docs/oracle/reports/2026-11-22-gene-combos-and-edhrec-scores-audit.md
-- Numbered after the latest migration in supabase/migrations/ (20261122120000_deck_order).
-- Rollback:  supabase/drafts/20261122130000_deck_combo_checks.rollback.sql  (reversible; refuses while rows exist unless told to).
-- Rehearsal: supabase/drafts/20261122130000_deck_combo_checks.rehearsal.sql  (throwaway Postgres only, NEVER the hosted database).
--
-- What this does (and only this):
--   1. One new table public.deck_combo_checks: ONE saved combo check per deck (deck_id is the primary key). Per user (it carries user_id).
--   2. Own-row read security for signed-in users. No write permission for anyone except the server key (service_role).
--   3. One function save_deck_combo_check(...): the ONLY write path. It checks the deck belongs to the user, then saves in one statement.
-- Not destructive: no existing table, column or row is changed. The old public.deck_combos table (old text format, probably 0 rows)
-- is deliberately LEFT ALONE; its removal is a separate step that needs the owner's explicit approval (AGENTS.md rule 5).
-- Why a new table and not new columns on deck_combos: deck_combos.content is a required text column in the old unreadable format;
-- mixing old and new rows in one table would need "which format is this row?" everywhere, and the audit only guessed at the hosted
-- columns. A new table has a known shape and rolling back is one DROP.
-- Identifier note (D-003): deck_id is decks.id (the deck's own integer id). Card identity inside the saved lists is oracle_id
-- (Commander Spellbook gives oracle ids), stored in the JSON as "oracleId". No scryfall_id is stored. Names are for display only.
-- Multi-user: user_id on the row, own-row policy, and the function refuses a deck that is not the user's.
-- What is NOT saved (always read fresh): whether the owner owns a missing card, whether it is free, and whether a combo card is only
-- Planned. Saving those would let them go out of date (brief: "whether you own a card is always read fresh").
-- Failures are never saved: a failed check leaves the last good row untouched, so it can be shown as Out of date (D-030).
BEGIN;
DO $$ BEGIN
  IF to_regclass('public.deck_combo_checks') IS NOT NULL THEN
    RAISE EXCEPTION 'deck_combo_checks already exists';
  END IF;
  IF to_regclass('public.decks') IS NULL THEN
    RAISE EXCEPTION 'public.decks not found';
  END IF;
END $$;

CREATE TABLE public.deck_combo_checks (
  deck_id           integer     PRIMARY KEY REFERENCES public.decks(id) ON DELETE CASCADE,
  user_id           uuid        NOT NULL,
  deck_fingerprint  text        NOT NULL CHECK (deck_fingerprint ~ '^v[0-9]+:[0-9a-f]{64}$'),
  shape_version     integer     NOT NULL DEFAULT 1 CHECK (shape_version >= 1),
  checked_at        timestamptz NOT NULL DEFAULT now(),
  in_deck           jsonb       NOT NULL DEFAULT '[]'::jsonb,
  one_away          jsonb       NOT NULL DEFAULT '[]'::jsonb,
  in_deck_total     integer     NOT NULL DEFAULT 0 CHECK (in_deck_total >= 0),
  one_away_total    integer     NOT NULL DEFAULT 0 CHECK (one_away_total >= 0),
  CONSTRAINT deck_combo_checks_in_deck_is_list  CHECK (jsonb_typeof(in_deck) = 'array'  AND jsonb_array_length(in_deck)  <= 200),
  CONSTRAINT deck_combo_checks_one_away_is_list CHECK (jsonb_typeof(one_away) = 'array' AND jsonb_array_length(one_away) <= 200),
  CONSTRAINT deck_combo_checks_totals_cover_lists CHECK (in_deck_total >= jsonb_array_length(in_deck) AND one_away_total >= jsonb_array_length(one_away))
);
-- Primary key (deck_id) serves "the saved check for this deck". This index serves "all of one user's checks" and the own-row policy.
CREATE INDEX deck_combo_checks_user_idx ON public.deck_combo_checks (user_id);

COMMENT ON TABLE  public.deck_combo_checks IS 'Saved Commander Spellbook combo check, one row per deck. Per user. Written only by save_deck_combo_check(). Contract: docs/oracle/contracts/combos-tab.md.';
COMMENT ON COLUMN public.deck_combo_checks.deck_id IS 'decks.id (the deck''s own integer id). Not a card identifier.';
COMMENT ON COLUMN public.deck_combo_checks.deck_fingerprint IS 'v1:<sha-256 hex> of the deck''s main-list oracle_ids and commander oracle_ids at check time (maybeboard, quantities, finish, Planned/sleeved ignored). A different fingerprint now = the deck changed since the check.';
COMMENT ON COLUMN public.deck_combo_checks.in_deck IS 'List of combos whose cards are all in the main list, most played first, at most 200. Card identity = "oracleId" (oracle_id, D-003) inside each combo. Shape: contract combos-tab.types.ts SavedCombo.';
COMMENT ON COLUMN public.deck_combo_checks.one_away IS 'List of combos missing exactly one card (inside the deck''s colours), most played first, at most 200. Missing card carries "oracleId" (oracle_id). Ownership is NOT saved.';
COMMENT ON COLUMN public.deck_combo_checks.in_deck_total IS 'How many combos Spellbook returned before the 200 cap. Greater than the list length means the saved list was cut and the app must say so.';

ALTER TABLE public.deck_combo_checks ENABLE ROW LEVEL SECURITY;
CREATE POLICY deck_combo_checks_own_select ON public.deck_combo_checks
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
REVOKE ALL ON TABLE public.deck_combo_checks FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.deck_combo_checks TO authenticated;
GRANT ALL ON TABLE public.deck_combo_checks TO service_role;

-- The only write path. One statement = all or nothing: either the new check replaces the deck's saved check or nothing changes.
-- Errors (message text): combo_check_invalid, deck_not_found.   Returns {"ok": true, "checked_at": "<timestamp>"}.
-- The caller (server code) passes the verified user id; the function refuses a deck that is not that user's.
CREATE FUNCTION public.save_deck_combo_check(
  p_user_id        uuid,
  p_deck_id        integer,
  p_fingerprint    text,
  p_in_deck        jsonb,
  p_one_away       jsonb,
  p_in_deck_total  integer,
  p_one_away_total integer,
  p_shape_version  integer DEFAULT 1
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_at timestamptz;
BEGIN
  IF p_user_id IS NULL OR p_deck_id IS NULL OR p_fingerprint IS NULL OR p_in_deck IS NULL OR p_one_away IS NULL
     OR p_in_deck_total IS NULL OR p_one_away_total IS NULL
     OR p_fingerprint !~ '^v[0-9]+:[0-9a-f]{64}$'
     OR jsonb_typeof(p_in_deck) <> 'array' OR jsonb_typeof(p_one_away) <> 'array'
     OR jsonb_array_length(p_in_deck) > 200 OR jsonb_array_length(p_one_away) > 200
     OR p_in_deck_total < jsonb_array_length(p_in_deck) OR p_one_away_total < jsonb_array_length(p_one_away) THEN
    RAISE EXCEPTION 'combo_check_invalid';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.decks WHERE id = p_deck_id AND user_id = p_user_id) THEN
    RAISE EXCEPTION 'deck_not_found';
  END IF;
  INSERT INTO public.deck_combo_checks AS c (deck_id, user_id, deck_fingerprint, shape_version, checked_at, in_deck, one_away, in_deck_total, one_away_total)
  VALUES (p_deck_id, p_user_id, p_fingerprint, p_shape_version, now(), p_in_deck, p_one_away, p_in_deck_total, p_one_away_total)
  ON CONFLICT (deck_id) DO UPDATE
    SET deck_fingerprint = EXCLUDED.deck_fingerprint, shape_version = EXCLUDED.shape_version, checked_at = EXCLUDED.checked_at,
        in_deck = EXCLUDED.in_deck, one_away = EXCLUDED.one_away,
        in_deck_total = EXCLUDED.in_deck_total, one_away_total = EXCLUDED.one_away_total
    WHERE c.user_id = p_user_id
  RETURNING c.checked_at INTO v_at;
  IF v_at IS NULL THEN RAISE EXCEPTION 'deck_not_found'; END IF;
  RETURN jsonb_build_object('ok', true, 'checked_at', v_at);
END;
$function$;
REVOKE ALL ON FUNCTION public.save_deck_combo_check(uuid, integer, text, jsonb, jsonb, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_deck_combo_check(uuid, integer, text, jsonb, jsonb, integer, integer, integer) TO service_role;
COMMIT;
