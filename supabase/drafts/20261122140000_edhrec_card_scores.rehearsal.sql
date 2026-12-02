-- Throwaway-Postgres rehearsal for 20261122140000_edhrec_card_scores. NEVER run against the hosted database.
-- Usage (in a scratch database, from the repo root):  psql -v ON_ERROR_STOP=1 -f supabase/drafts/20261122140000_edhrec_card_scores.rehearsal.sql
-- Each step prints "PASS ..." or stops loudly. Step 9 deliberately triggers ERROR lines (a refused rollback, a refused second apply);
-- those are expected and are followed by a PASS line.
\set ON_ERROR_STOP on
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END $$;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
-- the existing empty table the draft must leave alone (approximate stub of its columns)
CREATE TABLE public.ref_edhrec_recommendations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), commander_id uuid NOT NULL, card_name text NOT NULL);
-- helper: n cards named "Card 1".."Card n"
CREATE FUNCTION pg_temp.cards(n int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('name', 'Card ' || i, 'inclusion', round(1 - i / 1000.0, 3), 'synergy', 0.1, 'deckCount', 1000 - i, 'cardType', 'artifact', 'position', i)), '[]'::jsonb) FROM generate_series(1, n) i $$;

-- 1. APPLY
\i supabase/drafts/20261122140000_edhrec_card_scores.draft.sql
DO $$ BEGIN
  IF to_regclass('public.ref_edhrec_card_scores') IS NULL THEN RAISE EXCEPTION 'FAIL apply'; END IF;
  RAISE NOTICE 'PASS apply';
END $$;

-- 2. SAVE (service_role): ok, thin, not_found
SET ROLE service_role;
SELECT public.save_edhrec_card_scores('korvold-fae-cursed-king', 'Korvold, Fae-Cursed King', 'ok', 40000, pg_temp.cards(100), 1);
SELECT public.save_edhrec_card_scores('brand-new-commander', 'Brand New Commander', 'thin', 12, pg_temp.cards(5), 1);
SELECT public.save_edhrec_card_scores('no-page-yet', 'No Page Yet', 'not_found', NULL, '[]'::jsonb, 1);
RESET ROLE;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.ref_edhrec_card_scores) <> 3 THEN RAISE EXCEPTION 'FAIL three saves'; END IF;
  IF (SELECT card_count FROM public.ref_edhrec_card_scores WHERE edhrec_slug = 'korvold-fae-cursed-king') <> 100 THEN RAISE EXCEPTION 'FAIL card_count'; END IF;
  IF (SELECT status FROM public.ref_edhrec_card_scores WHERE edhrec_slug = 'no-page-yet') <> 'not_found' THEN RAISE EXCEPTION 'FAIL not_found'; END IF;
  RAISE NOTICE 'PASS ok, thin and not_found rows saved; "no EDHREC page" is its own saved state, not an empty list';
END $$;

-- 3. 14-DAY RULE: a second refresh straight away is refused and changes nothing
DO $$ DECLARE before timestamptz; BEGIN
  SELECT fetched_at INTO before FROM public.ref_edhrec_card_scores WHERE edhrec_slug = 'korvold-fae-cursed-king';
  BEGIN PERFORM public.save_edhrec_card_scores('korvold-fae-cursed-king', 'Korvold, Fae-Cursed King', 'ok', 41000, pg_temp.cards(60), 1); RAISE EXCEPTION 'FAIL refresh within 14 days allowed';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'scores_fresh_enough' THEN RAISE; END IF; END;
  IF (SELECT fetched_at FROM public.ref_edhrec_card_scores WHERE edhrec_slug = 'korvold-fae-cursed-king') <> before
     OR (SELECT card_count FROM public.ref_edhrec_card_scores WHERE edhrec_slug = 'korvold-fae-cursed-king') <> 100 THEN RAISE EXCEPTION 'FAIL row changed'; END IF;
  RAISE NOTICE 'PASS refresh inside 14 days refused (scores_fresh_enough), row unchanged';
END $$;
-- 4. After 14 days it is allowed and REPLACES the row (no leftover cards from the old list)
UPDATE public.ref_edhrec_card_scores SET fetched_at = now() - interval '15 days' WHERE edhrec_slug = 'korvold-fae-cursed-king';
SELECT public.save_edhrec_card_scores('korvold-fae-cursed-king', 'Korvold, Fae-Cursed King', 'ok', 41000, pg_temp.cards(60), 1);
DO $$ BEGIN
  IF (SELECT card_count FROM public.ref_edhrec_card_scores WHERE edhrec_slug = 'korvold-fae-cursed-king') <> 60
     OR (SELECT jsonb_array_length(cards) FROM public.ref_edhrec_card_scores WHERE edhrec_slug = 'korvold-fae-cursed-king') <> 60
     OR (SELECT fetched_at FROM public.ref_edhrec_card_scores WHERE edhrec_slug = 'korvold-fae-cursed-king') < now() - interval '1 minute' THEN RAISE EXCEPTION 'FAIL replace'; END IF;
  RAISE NOTICE 'PASS after 14 days the row is replaced whole (100 cards became 60), date renewed';
END $$;
-- 5. A newer parser may re-save early (so a fix to how scores are read can be re-loaded)
SELECT public.save_edhrec_card_scores('korvold-fae-cursed-king', 'Korvold, Fae-Cursed King', 'ok', 41000, pg_temp.cards(70), 2);
DO $$ BEGIN
  IF (SELECT parser_version FROM public.ref_edhrec_card_scores WHERE edhrec_slug = 'korvold-fae-cursed-king') <> 2 THEN RAISE EXCEPTION 'FAIL parser bump'; END IF;
  RAISE NOTICE 'PASS a newer parser_version may replace a fresh row';
END $$;

-- 6. BAD INPUT REFUSED (scores_invalid), nothing written
CREATE TEMP TABLE _before AS SELECT * FROM public.ref_edhrec_card_scores;
DO $$ DECLARE t record; BEGIN
  FOR t IN SELECT * FROM (VALUES
    ('slug with capitals',   'Bad Slug', 'ok', pg_temp.cards(30)),
    ('unknown status',       'good-slug', 'failed', pg_temp.cards(30)),
    ('ok with 5 cards',      'good-slug', 'ok', pg_temp.cards(5)),
    ('not_found with cards', 'good-slug', 'not_found', pg_temp.cards(3)),
    ('thin with 25 cards',   'good-slug', 'thin', pg_temp.cards(25)),
    ('over 400 cards',       'good-slug', 'ok', pg_temp.cards(401)),
    ('card without name',    'good-slug', 'ok', pg_temp.cards(25) || '[{"inclusion":0.5}]'::jsonb),
    ('inclusion above 1',    'good-slug', 'ok', pg_temp.cards(25) || '[{"name":"X","inclusion":42}]'::jsonb),
    ('synergy as text',      'good-slug', 'ok', pg_temp.cards(25) || '[{"name":"X","synergy":"high"}]'::jsonb),
    ('not a list',           'good-slug', 'ok', '{}'::jsonb)
  ) v(label, slug, status, cards) LOOP
    BEGIN PERFORM public.save_edhrec_card_scores(t.slug, 'Good Slug', t.status, 10, t.cards, 1); RAISE EXCEPTION 'FAIL no error for %', t.label;
    EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'scores_invalid' THEN RAISE EXCEPTION 'FAIL % gave %', t.label, SQLERRM; END IF; END;
  END LOOP;
  -- a card with a missing or JSON-null number is allowed
  PERFORM public.save_edhrec_card_scores('null-numbers', 'Null Numbers', 'ok', 10, pg_temp.cards(25) || '[{"name":"X","inclusion":null},{"name":"Y"}]'::jsonb, 1);
  IF (SELECT count(*) FROM public.ref_edhrec_card_scores) <> (SELECT count(*) FROM _before) + 1 THEN RAISE EXCEPTION 'FAIL bad input wrote rows'; END IF;
  RAISE NOTICE 'PASS ten bad inputs refused, nothing written; missing or null numbers allowed';
END $$;

-- 7. FAILURE HALFWAY LEAVES THE OLD ROW (a trigger that fails the update)
UPDATE public.ref_edhrec_card_scores SET fetched_at = now() - interval '20 days' WHERE edhrec_slug = 'brand-new-commander';
CREATE FUNCTION public._boom() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''boom''; END';
CREATE TRIGGER _boom BEFORE UPDATE ON public.ref_edhrec_card_scores FOR EACH ROW EXECUTE FUNCTION public._boom();
DO $$ BEGIN
  BEGIN PERFORM public.save_edhrec_card_scores('brand-new-commander', 'Brand New Commander', 'ok', 99, pg_temp.cards(30), 1); RAISE EXCEPTION 'FAIL boom did not fire';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'boom' THEN RAISE; END IF; END;
  IF (SELECT status FROM public.ref_edhrec_card_scores WHERE edhrec_slug = 'brand-new-commander') <> 'thin'
     OR (SELECT card_count FROM public.ref_edhrec_card_scores WHERE edhrec_slug = 'brand-new-commander') <> 5 THEN RAISE EXCEPTION 'FAIL old row lost'; END IF;
  RAISE NOTICE 'PASS a failing save leaves the previous row in place';
END $$;
DROP TRIGGER _boom ON public.ref_edhrec_card_scores; DROP FUNCTION public._boom();

-- 8. SECURITY: signed-in users read (any user, shared data); nobody but the server writes; anon sees nothing
SET ROLE authenticated; SET request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
DO $$ BEGIN
  IF (SELECT count(*) FROM public.ref_edhrec_card_scores) < 3 THEN RAISE EXCEPTION 'FAIL signed-in read'; END IF;
  BEGIN INSERT INTO public.ref_edhrec_card_scores (edhrec_slug, commander_name, status, parser_version) VALUES ('x-y', 'X', 'not_found', 1); RAISE EXCEPTION 'FAIL insert allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE public.ref_edhrec_card_scores SET status = 'ok'; RAISE EXCEPTION 'FAIL update allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM public.ref_edhrec_card_scores; RAISE EXCEPTION 'FAIL delete allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.save_edhrec_card_scores('x-y', 'X', 'not_found', NULL, '[]', 1); RAISE EXCEPTION 'FAIL function callable by signed-in user';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE NOTICE 'PASS signed-in users can read, cannot insert, update, delete or call the save function';
END $$;
RESET ROLE;
SET ROLE anon;
DO $$ BEGIN
  BEGIN PERFORM count(*) FROM public.ref_edhrec_card_scores; RAISE EXCEPTION 'FAIL anon can read';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS anon cannot read'; END;
END $$;
RESET ROLE;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.ref_edhrec_recommendations) <> 0 OR to_regclass('public.ref_edhrec_recommendations') IS NULL THEN RAISE EXCEPTION 'FAIL old table'; END IF;
  RAISE NOTICE 'PASS existing ref_edhrec_recommendations untouched';
END $$;

-- 9. ROLLBACK refuses while rows exist, works with confirmation, never touches the old table; apply again; double apply refused
\set ON_ERROR_STOP off
\i supabase/drafts/20261122140000_edhrec_card_scores.rollback.sql
\set ON_ERROR_STOP on
ROLLBACK;
DO $$ BEGIN
  IF to_regclass('public.ref_edhrec_card_scores') IS NULL THEN RAISE EXCEPTION 'FAIL rollback ran without confirmation'; END IF;
  RAISE NOTICE 'PASS rollback refused while saved scores exist (the ERROR lines just above are that refusal, expected)';
END $$;
SET oracle.confirm_drop_edhrec_card_scores = 'yes';
\i supabase/drafts/20261122140000_edhrec_card_scores.rollback.sql
RESET oracle.confirm_drop_edhrec_card_scores;
DO $$ BEGIN
  IF to_regclass('public.ref_edhrec_card_scores') IS NOT NULL THEN RAISE EXCEPTION 'FAIL table still there'; END IF;
  IF to_regprocedure('public.save_edhrec_card_scores(text,text,text,integer,jsonb,integer)') IS NOT NULL THEN RAISE EXCEPTION 'FAIL function still there'; END IF;
  IF to_regclass('public.ref_edhrec_recommendations') IS NULL THEN RAISE EXCEPTION 'FAIL old table changed by rollback'; END IF;
  RAISE NOTICE 'PASS rollback with confirmation removes table and function; old table still there';
END $$;
\i supabase/drafts/20261122140000_edhrec_card_scores.draft.sql
\i supabase/drafts/20261122140000_edhrec_card_scores.rollback.sql
\i supabase/drafts/20261122140000_edhrec_card_scores.draft.sql
\set ON_ERROR_STOP off
\i supabase/drafts/20261122140000_edhrec_card_scores.draft.sql
\set ON_ERROR_STOP on
ROLLBACK;
DO $$ BEGIN
  IF to_regclass('public.ref_edhrec_card_scores') IS NULL THEN RAISE EXCEPTION 'FAIL re-apply'; END IF;
  RAISE NOTICE 'PASS apply, empty rollback without confirmation, apply again, second apply refused (expected ERROR lines above)';
END $$;
\echo REHEARSAL COMPLETE: slice 2
