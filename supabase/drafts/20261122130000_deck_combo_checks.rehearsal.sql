-- Throwaway-Postgres rehearsal for 20261122130000_deck_combo_checks. NEVER run against the hosted database.
-- Usage (in a scratch database, from the repo root):  psql -v ON_ERROR_STOP=1 -f supabase/drafts/20261122130000_deck_combo_checks.rehearsal.sql
-- Each step prints "PASS ..." or stops loudly. Steps 9 and 11 deliberately trigger an ERROR (a refused rollback, a refused second apply);
-- those ERROR lines are expected and are followed by a PASS line.
\set ON_ERROR_STOP on
-- Stub of the live parts the draft touches (approximate): auth.users, auth.uid(), decks, old deck_combos, the three API roles, and
-- Supabase's habit of granting new public tables and functions to anon, authenticated and service_role.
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
CREATE TABLE public.decks (id serial PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id), name text NOT NULL);
CREATE TABLE public.deck_combos (deck_id integer PRIMARY KEY REFERENCES public.decks(id) ON DELETE CASCADE, content text NOT NULL, user_id uuid NOT NULL, generated_at timestamptz DEFAULT now());
INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
INSERT INTO public.decks (user_id, name) VALUES ('00000000-0000-0000-0000-00000000000a','Prosper'), ('00000000-0000-0000-0000-00000000000a','Korvold'), ('00000000-0000-0000-0000-00000000000b','Zur');
INSERT INTO public.deck_combos VALUES (1, '{"old":"july format"}', '00000000-0000-0000-0000-00000000000a');
CREATE TEMP TABLE _fp AS SELECT 'v1:' || repeat('a', 64) AS f1, 'v1:' || repeat('b', 64) AS f2;
GRANT SELECT ON _fp TO PUBLIC;

-- 1. APPLY
\i supabase/drafts/20261122130000_deck_combo_checks.draft.sql
DO $$ BEGIN
  IF to_regclass('public.deck_combo_checks') IS NULL THEN RAISE EXCEPTION 'FAIL apply'; END IF;
  IF (SELECT count(*) FROM public.deck_combos) <> 1 THEN RAISE EXCEPTION 'FAIL old table changed'; END IF;
  RAISE NOTICE 'PASS apply; old deck_combos untouched (1 row)';
END $$;

-- 2. SAVE (service_role), then 3. SAVE AGAIN replaces the row (still one row per deck)
SET ROLE service_role;
SELECT public.save_deck_combo_check('00000000-0000-0000-0000-00000000000a', 1, (SELECT f1 FROM _fp),
  '[{"variantId":"1-2","result":"Infinite colorless mana","cards":[{"oracleId":"x","name":"Basalt Monolith"}]}]'::jsonb, '[]'::jsonb, 1, 0);
RESET ROLE;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.deck_combo_checks) <> 1 OR (SELECT in_deck_total FROM public.deck_combo_checks WHERE deck_id = 1) <> 1 THEN RAISE EXCEPTION 'FAIL save'; END IF;
  RAISE NOTICE 'PASS first save';
END $$;
SET ROLE service_role;
SELECT public.save_deck_combo_check('00000000-0000-0000-0000-00000000000a', 1, (SELECT f2 FROM _fp), '[]'::jsonb,
  '[{"variantId":"3-4","result":"Win","missing":{"oracleId":"y","name":"Forsaken Monument"},"cards":[]}]'::jsonb, 0, 7);  -- 7 found, 1 kept (cut list)
RESET ROLE;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.deck_combo_checks) <> 1 THEN RAISE EXCEPTION 'FAIL second save made a second row'; END IF;
  IF (SELECT deck_fingerprint FROM public.deck_combo_checks WHERE deck_id = 1) <> 'v1:' || repeat('b', 64) THEN RAISE EXCEPTION 'FAIL not replaced'; END IF;
  IF (SELECT in_deck_total FROM public.deck_combo_checks WHERE deck_id = 1) <> 0 OR (SELECT one_away_total FROM public.deck_combo_checks WHERE deck_id = 1) <> 7 THEN RAISE EXCEPTION 'FAIL totals'; END IF;
  RAISE NOTICE 'PASS second save replaced the first (one row per deck, cut list keeps its real total)';
END $$;

-- 4. ANOTHER USER'S DECK IS REFUSED AND NOTHING CHANGES; unknown deck too
CREATE TEMP TABLE _before AS SELECT * FROM public.deck_combo_checks;
DO $$ DECLARE f text := 'v1:' || repeat('c', 64); BEGIN
  BEGIN PERFORM public.save_deck_combo_check('00000000-0000-0000-0000-00000000000b', 1, f, '[]', '[]', 0, 0); RAISE EXCEPTION 'FAIL no error (other user)';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'deck_not_found' THEN RAISE; END IF; END;
  BEGIN PERFORM public.save_deck_combo_check('00000000-0000-0000-0000-00000000000a', 999, f, '[]', '[]', 0, 0); RAISE EXCEPTION 'FAIL no error (unknown deck)';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'deck_not_found' THEN RAISE; END IF; END;
  BEGIN PERFORM public.save_deck_combo_check('00000000-0000-0000-0000-00000000000b', 3, f, '[]', '[]', 0, 0); -- B's own deck is allowed
  END;
  IF (SELECT count(*) FROM public.deck_combo_checks) <> 2 THEN RAISE EXCEPTION 'FAIL own deck save'; END IF;
  IF (SELECT row(deck_id,user_id,deck_fingerprint,checked_at) FROM public.deck_combo_checks WHERE deck_id = 1) IS DISTINCT FROM (SELECT row(deck_id,user_id,deck_fingerprint,checked_at) FROM _before WHERE deck_id = 1) THEN RAISE EXCEPTION 'FAIL deck 1 changed'; END IF;
  RAISE NOTICE 'PASS other user''s deck and unknown deck refused (deck_not_found), deck 1 unchanged, B can save B''s own deck';
END $$;

-- 5. BAD INPUT IS REFUSED (combo_check_invalid)
DO $$ DECLARE a uuid := '00000000-0000-0000-0000-00000000000a'; f text := 'v1:' || repeat('a', 64); t record; BEGIN
  FOR t IN SELECT * FROM (VALUES
    ('bad fingerprint', 'nothex', '[]'::jsonb, '[]'::jsonb, 0, 0),
    ('list not array',  f, '{}'::jsonb, '[]'::jsonb, 0, 0),
    ('total below list', f, '[{"a":1},{"a":2}]'::jsonb, '[]'::jsonb, 1, 0),
    ('over 200 entries', f, (SELECT jsonb_agg(i) FROM generate_series(1,201) i), '[]'::jsonb, 201, 0),
    ('negative total', f, '[]'::jsonb, '[]'::jsonb, -1, 0)
  ) v(label, fp, a1, a2, n1, n2) LOOP
    BEGIN PERFORM public.save_deck_combo_check(a, 1, t.fp, t.a1, t.a2, t.n1, t.n2); RAISE EXCEPTION 'FAIL no error for %', t.label;
    EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'combo_check_invalid' THEN RAISE EXCEPTION 'FAIL % gave %', t.label, SQLERRM; END IF; END;
  END LOOP;
  IF (SELECT deck_fingerprint FROM public.deck_combo_checks WHERE deck_id = 1) <> 'v1:' || repeat('b', 64) THEN RAISE EXCEPTION 'FAIL bad input changed the row'; END IF;
  RAISE NOTICE 'PASS five bad inputs refused, saved row unchanged';
END $$;

-- 6. FAILURE HALFWAY LEAVES THE OLD CHECK: a trigger that fails the update proves the old row survives
CREATE FUNCTION public._boom() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''boom''; END';
CREATE TRIGGER _boom BEFORE UPDATE ON public.deck_combo_checks FOR EACH ROW EXECUTE FUNCTION public._boom();
DO $$ BEGIN
  BEGIN PERFORM public.save_deck_combo_check('00000000-0000-0000-0000-00000000000a', 1, 'v1:' || repeat('d', 64), '[]', '[]', 0, 0); RAISE EXCEPTION 'FAIL boom did not fire';
  EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'boom' THEN RAISE; END IF; END;
  IF (SELECT deck_fingerprint FROM public.deck_combo_checks WHERE deck_id = 1) <> 'v1:' || repeat('b', 64) THEN RAISE EXCEPTION 'FAIL old row lost'; END IF;
  RAISE NOTICE 'PASS a failing save leaves the previous check in place';
END $$;
DROP TRIGGER _boom ON public.deck_combo_checks; DROP FUNCTION public._boom();

-- 7. SECURITY: own rows only; no writes; anon sees nothing; no direct function call
SET ROLE authenticated; SET request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
DO $$ BEGIN
  IF (SELECT count(*) FROM public.deck_combo_checks) <> 1 THEN RAISE EXCEPTION 'FAIL A should see exactly 1 row'; END IF;
  RAISE NOTICE 'PASS signed-in user A sees only A''s check';
  BEGIN INSERT INTO public.deck_combo_checks (deck_id,user_id,deck_fingerprint) VALUES (2,'00000000-0000-0000-0000-00000000000a','v1:' || repeat('a',64)); RAISE EXCEPTION 'FAIL insert allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN UPDATE public.deck_combo_checks SET in_deck_total = 5; RAISE EXCEPTION 'FAIL update allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN DELETE FROM public.deck_combo_checks; RAISE EXCEPTION 'FAIL delete allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.save_deck_combo_check('00000000-0000-0000-0000-00000000000a', 2, 'v1:' || repeat('a',64), '[]', '[]', 0, 0); RAISE EXCEPTION 'FAIL function callable by signed-in user';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE NOTICE 'PASS signed-in users cannot insert, update, delete or call the save function';
END $$;
SET request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
DO $$ BEGIN
  IF (SELECT count(*) FROM public.deck_combo_checks WHERE deck_id = 1) <> 0 THEN RAISE EXCEPTION 'FAIL B can see A''s check'; END IF;
  RAISE NOTICE 'PASS user B cannot see A''s check';
END $$;
RESET ROLE;
SET ROLE anon;
DO $$ BEGIN
  BEGIN PERFORM count(*) FROM public.deck_combo_checks; RAISE EXCEPTION 'FAIL anon can read';
  EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS anon cannot read'; END;
END $$;
RESET ROLE;

-- 8. DECK DELETED -> its check goes with it
DELETE FROM public.decks WHERE id = 3;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.deck_combo_checks WHERE deck_id = 3) THEN RAISE EXCEPTION 'FAIL cascade'; END IF;
  RAISE NOTICE 'PASS deleting a deck removes its saved check';
END $$;

-- 9. ROLLBACK refuses while rows exist, then works with the confirmation, and never touches the old table
-- (the rollback file ends the session's transaction itself, so the "refuses" check runs it in a sub-session via \set ON_ERROR_STOP off)
\set ON_ERROR_STOP off
\i supabase/drafts/20261122130000_deck_combo_checks.rollback.sql
\set ON_ERROR_STOP on
ROLLBACK;
DO $$ BEGIN
  IF to_regclass('public.deck_combo_checks') IS NULL THEN RAISE EXCEPTION 'FAIL rollback ran without confirmation'; END IF;
  RAISE NOTICE 'PASS rollback refused while a saved check exists (see the error above, expected)';
END $$;
SET oracle.confirm_drop_deck_combo_checks = 'yes';
\i supabase/drafts/20261122130000_deck_combo_checks.rollback.sql
RESET oracle.confirm_drop_deck_combo_checks;
DO $$ BEGIN
  IF to_regclass('public.deck_combo_checks') IS NOT NULL THEN RAISE EXCEPTION 'FAIL table still there'; END IF;
  IF to_regprocedure('public.save_deck_combo_check(uuid,integer,text,jsonb,jsonb,integer,integer,integer)') IS NOT NULL THEN RAISE EXCEPTION 'FAIL function still there'; END IF;
  IF (SELECT count(*) FROM public.deck_combos) <> 1 THEN RAISE EXCEPTION 'FAIL old table changed by rollback'; END IF;
  RAISE NOTICE 'PASS rollback with confirmation removes table and function; old deck_combos still has its row';
END $$;

-- 10. EMPTY-TABLE ROLLBACK NEEDS NO CONFIRMATION; APPLY AGAIN AFTER ROLLBACK WORKS
\i supabase/drafts/20261122130000_deck_combo_checks.draft.sql
\i supabase/drafts/20261122130000_deck_combo_checks.rollback.sql
\i supabase/drafts/20261122130000_deck_combo_checks.draft.sql
DO $$ BEGIN
  IF to_regclass('public.deck_combo_checks') IS NULL THEN RAISE EXCEPTION 'FAIL re-apply'; END IF;
  RAISE NOTICE 'PASS apply, empty rollback without confirmation, apply again';
END $$;
-- 11. APPLYING TWICE IS REFUSED (draft is not idempotent on purpose)
\set ON_ERROR_STOP off
\i supabase/drafts/20261122130000_deck_combo_checks.draft.sql
\set ON_ERROR_STOP on
ROLLBACK;
DO $$ BEGIN
  IF to_regclass('public.deck_combo_checks') IS NULL THEN RAISE EXCEPTION 'FAIL second apply damaged the table'; END IF;
  RAISE NOTICE 'PASS applying twice is refused and changes nothing (the ERROR lines just above are that refusal, expected)';
END $$;
\echo REHEARSAL COMPLETE: slice 1
