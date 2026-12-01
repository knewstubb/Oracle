-- APPLIED to the hosted database on 2026-12-01 with the owner's explicit approval (migration name "wishlist").
-- Feature: Wishlist. Spec: docs/oracle/specs/wishlist.md. Brief: docs/oracle/briefs/wishlist.md.
-- Replaces supabase/drafts/20261117200400_cc18_wishlist.draft.sql (CC-18b); that draft must not also be applied.
-- Numbered after the latest migration, 20261122120000_deck_order.
--
-- What this does:
--   1. wishlist_items: cards the owner wants to buy. A row adds no copy and changes no count, deck state or allocation.
--      Finish and printing are optional (empty = any). One ACTIVE row per (user, card, deck-or-general, finish, printing).
--      Nothing is hard-deleted: "remove" sets removed_at / removed_by / removed_reason.
--   2. wishlist_arrivals: one row each time a wished card reaches the collection (so the owner can be told). Written by a trigger.
--   3. Trigger on user_copies: a new ORIGINAL copy lowers the matching wishlist entry by one, or soft-removes it at zero.
--   4. nz_stores (shared, filled by price refreshes) and user_store_settings (each owner marks which stores are in Auckland).
--   5. store_price_cache (shared public prices in NZD cents) and price_refresh_runs (what each refresh did).
--   6. ai_wishlist_add / ai_wishlist_remove: Claude's two doors. Claude removes only rows it added.
-- Identifier rules (D-003): oracle_id = the card; printing_id = a scryfall_id, only when a printing was picked. Finish is its own column.
-- Reversible: DROP the new tables, function and trigger (see end of file). The only data in them is wishlist and price data.
BEGIN;

CREATE TABLE public.wishlist_items (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id        uuid    NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  oracle_id      text    NOT NULL,
  card_name      text    NOT NULL,                          -- display only
  printing_id    text,                                      -- scryfall_id of a wanted printing; NULL = any printing
  finish         text    CHECK (finish IS NULL OR finish IN ('nonfoil','foil','etched')),   -- NULL = any finish incl. foil
  quantity       integer NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 99),
  deck_id        integer REFERENCES public.decks (id) ON DELETE SET NULL,   -- optional: wanted for this deck
  note           text    CHECK (note IS NULL OR length(note) <= 300),
  added_by       text    NOT NULL CHECK (added_by IN ('owner','claude')),
  connection_id  uuid    REFERENCES public.connector_connections (id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  removed_at     timestamptz,
  removed_by     text    CHECK (removed_by IN ('owner','claude','system')),
  removed_reason text    CHECK (removed_reason IN ('removed','acquired')),
  CONSTRAINT wishlist_removed_triple CHECK ((removed_at IS NULL) = (removed_by IS NULL) AND (removed_at IS NULL) = (removed_reason IS NULL))
);
CREATE UNIQUE INDEX wishlist_items_active_uniq ON public.wishlist_items
  (user_id, oracle_id, COALESCE(deck_id, 0), COALESCE(finish, ''), COALESCE(printing_id, '')) WHERE removed_at IS NULL;
CREATE INDEX wishlist_items_user_active ON public.wishlist_items (user_id, removed_at);
CREATE INDEX wishlist_items_user_deck ON public.wishlist_items (user_id, deck_id) WHERE deck_id IS NOT NULL;
ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY wishlist_items_own ON public.wishlist_items FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
REVOKE ALL ON public.wishlist_items FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.wishlist_items TO authenticated;   -- no DELETE: nothing is hard-deleted
GRANT ALL ON public.wishlist_items TO service_role;

CREATE TABLE public.wishlist_arrivals (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      uuid    NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  item_id      bigint  REFERENCES public.wishlist_items (id) ON DELETE SET NULL,
  card_name    text    NOT NULL,
  quantity     integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  fully_removed boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  seen_at      timestamptz
);
CREATE INDEX wishlist_arrivals_user_unseen ON public.wishlist_arrivals (user_id) WHERE seen_at IS NULL;
ALTER TABLE public.wishlist_arrivals ENABLE ROW LEVEL SECURITY;
CREATE POLICY wishlist_arrivals_own ON public.wishlist_arrivals FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
REVOKE ALL ON public.wishlist_arrivals FROM PUBLIC, anon;
GRANT SELECT ON public.wishlist_arrivals TO authenticated;
GRANT ALL ON public.wishlist_arrivals TO service_role;

-- A new original copy lowers the oldest matching active wishlist entry by one (any printing/finish unless the entry names one).
CREATE OR REPLACE FUNCTION public.wishlist_on_copy_added() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_oracle text; v_item public.wishlist_items%ROWTYPE;
BEGIN
  IF NEW.is_proxy THEN RETURN NEW; END IF;
  SELECT oracle_id INTO v_oracle FROM user_cards WHERE id = NEW.card_id AND user_id = NEW.user_id;
  IF v_oracle IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO v_item FROM wishlist_items
   WHERE user_id = NEW.user_id AND oracle_id = v_oracle AND removed_at IS NULL
     AND (finish IS NULL OR finish = COALESCE(NEW.finish, 'nonfoil'))
     AND (printing_id IS NULL OR printing_id = NEW.printing_id)
   ORDER BY (deck_id IS NULL), created_at, id LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF v_item.quantity > 1 THEN
    UPDATE wishlist_items SET quantity = quantity - 1 WHERE id = v_item.id;
  ELSE
    UPDATE wishlist_items SET removed_at = now(), removed_by = 'system', removed_reason = 'acquired' WHERE id = v_item.id;
  END IF;
  INSERT INTO wishlist_arrivals (user_id, item_id, card_name, quantity, fully_removed) VALUES (NEW.user_id, v_item.id, v_item.card_name, 1, v_item.quantity <= 1);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.wishlist_on_copy_added() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER user_copies_wishlist_arrival AFTER INSERT ON public.user_copies FOR EACH ROW EXECUTE FUNCTION public.wishlist_on_copy_added();

-- Stores seen in price results (shared; names only) and each owner's own Auckland marks.
CREATE TABLE public.nz_stores (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       text NOT NULL,
  first_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX nz_stores_name_uniq ON public.nz_stores (lower(name));
CREATE TABLE public.user_store_settings (
  user_id    uuid   NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  store_id   bigint NOT NULL REFERENCES public.nz_stores (id) ON DELETE CASCADE,
  is_auckland boolean NOT NULL DEFAULT false,
  reviewed   boolean NOT NULL DEFAULT false,   -- false = shows a "New" tag
  PRIMARY KEY (user_id, store_id)
);
ALTER TABLE public.nz_stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_store_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY nz_stores_read ON public.nz_stores FOR SELECT TO authenticated USING (true);
CREATE POLICY user_store_settings_own ON public.user_store_settings FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
REVOKE ALL ON public.nz_stores, public.user_store_settings FROM PUBLIC, anon;
GRANT SELECT ON public.nz_stores TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.user_store_settings TO authenticated;
GRANT ALL ON public.nz_stores, public.user_store_settings TO service_role;

-- Public NZD prices. Written only by the refresh job (service role). One row per store listing; replaced on each good fetch.
CREATE TABLE public.store_price_cache (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  oracle_id       text   NOT NULL,
  store_id        bigint NOT NULL REFERENCES public.nz_stores (id) ON DELETE CASCADE,
  printing_id     text,
  finish          text   CHECK (finish IS NULL OR finish IN ('nonfoil','foil','etched')),
  price_nzd_cents integer NOT NULL CHECK (price_nzd_cents >= 0),
  in_stock        boolean NOT NULL DEFAULT true,
  listing_url     text,
  fetched_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX store_price_cache_oracle ON public.store_price_cache (oracle_id);
ALTER TABLE public.store_price_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY store_price_cache_read ON public.store_price_cache FOR SELECT TO authenticated USING (true);
REVOKE ALL ON public.store_price_cache FROM PUBLIC, anon;
GRANT SELECT ON public.store_price_cache TO authenticated;
GRANT ALL ON public.store_price_cache TO service_role;

CREATE TABLE public.price_refresh_runs (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  started_at    timestamptz NOT NULL DEFAULT now(),
  finished_at   timestamptz,
  trigger       text NOT NULL CHECK (trigger IN ('schedule','button')),
  cards_tried   integer NOT NULL DEFAULT 0,
  cards_ok      integer NOT NULL DEFAULT 0,
  cards_failed  integer NOT NULL DEFAULT 0,
  error_summary text
);
ALTER TABLE public.price_refresh_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY price_refresh_runs_read ON public.price_refresh_runs FOR SELECT TO authenticated USING (true);
REVOKE ALL ON public.price_refresh_runs FROM PUBLIC, anon;
GRANT SELECT ON public.price_refresh_runs TO authenticated;
GRANT ALL ON public.price_refresh_runs TO service_role;

-- Claude's doors. One transaction per call; up to 100 cards per call; at most 500 active rows per user.
CREATE OR REPLACE FUNCTION public.ai_wishlist_add(p_user_id uuid, p_connection_id uuid, p_items jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE it jsonb; v_n integer := COALESCE(jsonb_array_length(p_items), 0); v_results jsonb := '[]'::jsonb; v_id bigint; v_inserted boolean;
BEGIN
  PERFORM 1 FROM connector_connections WHERE id = p_connection_id AND user_id = p_user_id AND revoked_at IS NULL FOR SHARE;
  IF NOT FOUND THEN PERFORM public._ai_fail('connection_revoked'); END IF;
  IF v_n = 0 OR v_n > 100 THEN PERFORM public._ai_fail('bad_item_count'); END IF;
  IF (SELECT count(*) FROM wishlist_items WHERE user_id = p_user_id AND removed_at IS NULL) + v_n > 500 THEN PERFORM public._ai_fail('wishlist_full'); END IF;
  IF p_items @? '$[*] ? (!exists(@.oracle_id))' THEN PERFORM public._ai_fail('missing_oracle_id'); END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_items) e WHERE NULLIF(e->>'deck_id', '') IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM decks d WHERE d.id = (e->>'deck_id')::int AND d.user_id = p_user_id)) THEN PERFORM public._ai_fail('deck_not_found'); END IF;
  FOR it IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    INSERT INTO wishlist_items (user_id, oracle_id, card_name, printing_id, finish, quantity, deck_id, note, added_by, connection_id)
    VALUES (p_user_id, it->>'oracle_id', it->>'card_name', NULLIF(it->>'printing_id', ''), NULLIF(it->>'finish', ''),
            COALESCE((it->>'quantity')::int, 1), NULLIF(it->>'deck_id', '')::int, left(it->>'note', 300), 'claude', p_connection_id)
    ON CONFLICT (user_id, oracle_id, COALESCE(deck_id, 0), COALESCE(finish, ''), COALESCE(printing_id, '')) WHERE removed_at IS NULL
    DO UPDATE SET quantity = LEAST(99, wishlist_items.quantity + EXCLUDED.quantity)
    RETURNING id, (xmax = 0) INTO v_id, v_inserted;
    v_results := v_results || jsonb_build_object('id', v_id, 'oracle_id', it->>'oracle_id', 'card_name', it->>'card_name', 'outcome', CASE WHEN v_inserted THEN 'added' ELSE 'raised' END);
  END LOOP;
  RETURN jsonb_build_object('success', true, 'outcome', 'applied', 'count', v_n, 'results', v_results);
END $$;

CREATE OR REPLACE FUNCTION public.ai_wishlist_remove(p_user_id uuid, p_connection_id uuid, p_ids bigint[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_removed bigint[];
BEGIN
  PERFORM 1 FROM connector_connections WHERE id = p_connection_id AND user_id = p_user_id AND revoked_at IS NULL FOR SHARE;
  IF NOT FOUND THEN PERFORM public._ai_fail('connection_revoked'); END IF;
  WITH u AS (
    UPDATE wishlist_items SET removed_at = now(), removed_by = 'claude', removed_reason = 'removed'
     WHERE user_id = p_user_id AND id = ANY (p_ids) AND removed_at IS NULL AND added_by = 'claude'   -- only what Claude itself added
    RETURNING id)
  SELECT COALESCE(array_agg(id), '{}') INTO v_removed FROM u;
  RETURN jsonb_build_object('success', true, 'outcome', 'applied', 'count', COALESCE(array_length(v_removed, 1), 0),
    'removed_ids', to_jsonb(v_removed),
    'not_removed_ids', to_jsonb(ARRAY(SELECT x FROM unnest(p_ids) x WHERE NOT (x = ANY (v_removed)))));
END $$;
REVOKE ALL ON FUNCTION public.ai_wishlist_add(uuid, uuid, jsonb), public.ai_wishlist_remove(uuid, uuid, bigint[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_wishlist_add(uuid, uuid, jsonb), public.ai_wishlist_remove(uuid, uuid, bigint[]) TO service_role;
COMMIT;

-- Rollback (run only if no wishlist_items row exists with added_by = 'owner'):
--   DROP TRIGGER user_copies_wishlist_arrival ON public.user_copies; DROP FUNCTION public.wishlist_on_copy_added();
--   DROP FUNCTION public.ai_wishlist_add(uuid, uuid, jsonb); DROP FUNCTION public.ai_wishlist_remove(uuid, uuid, bigint[]);
--   DROP TABLE public.wishlist_arrivals, public.store_price_cache, public.user_store_settings, public.nz_stores, public.price_refresh_runs, public.wishlist_items;
