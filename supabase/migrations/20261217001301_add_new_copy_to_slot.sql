-- APPLIED 2026-12-17 to project udocxsyzzvrceiuupprj as version 20261217001301 (owner approved 2026-12-17).
-- Smoke-tested inside a rolled-back transaction: wrong card / bad finish / wrong user / filled slot create nothing; success adds exactly one original copy and sleeves it.
-- Rollback: DROP FUNCTION public.add_new_copy_to_slot(uuid, integer, text, text, text);
-- Additive only: creates one function. No table, column, trigger or policy changes.
--
-- "Add new copy & sleeve": in ONE transaction, add exactly one new original (non-proxy) copy of the chosen
-- printing + finish to the caller's collection and sleeve it into the chosen empty deck slot. If any step fails,
-- nothing is created. Other owned copies of the card are never read, moved or changed.
--
-- Rules:
--   * the slot must belong to the caller, be empty, and not be a generic (untracked) basic slot
--   * the printing must exist in ref_printings and be the same card as the slot (oracle id of the slot's own
--     printing, else the slot's card name, front face included)
--   * finish is one of nonfoil | foil | etched
--   * the slot then records the chosen printing and finish, so it matches the copy sleeved into it
--   * the new copy leaves storage (location_id NULL), as every other sleeved copy does
-- Locking: slot row first, then the per-card advisory lock used by add_proxies_to_slots, then insert_user_copies.
-- Raises (P0001): invalid_finish, invalid_printing, target_not_found, target_filled, generic_slot,
--                 card_printing_not_found, card_mismatch, copy_count_mismatch.
-- Returns: { success, copy_id, deck_card_id, user_card_id }

CREATE OR REPLACE FUNCTION public.add_new_copy_to_slot(
  p_user_id uuid,
  p_target_deck_card_id integer,
  p_printing_id text,
  p_finish text,
  p_source text DEFAULT 'manual'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_printing_id text := NULLIF(btrim(COALESCE(p_printing_id, '')), '');
  v_printing_uuid uuid;
  v_slot_card_name text;
  v_slot_scryfall_id text;
  v_slot_copy_id integer;
  v_slot_is_generic boolean;
  v_slot_oracle text;
  v_oracle_id text;
  v_card_name text;
  v_set_code text;
  v_card_id integer;
  v_inserted jsonb;
  v_new_copy_id integer;
BEGIN
  IF p_finish IS NULL OR p_finish NOT IN ('nonfoil', 'foil', 'etched') THEN
    RAISE EXCEPTION 'invalid_finish' USING ERRCODE = 'P0001';
  END IF;

  IF v_printing_id IS NULL THEN
    RAISE EXCEPTION 'invalid_printing' USING ERRCODE = 'P0001';
  END IF;
  BEGIN
    v_printing_uuid := v_printing_id::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RAISE EXCEPTION 'invalid_printing' USING ERRCODE = 'P0001';
  END;

  SELECT dc.card_name, dc.scryfall_id, dc.copy_id, dc.is_generic
  INTO v_slot_card_name, v_slot_scryfall_id, v_slot_copy_id, v_slot_is_generic
  FROM deck_cards dc
  JOIN decks d ON d.id = dc.deck_id
  WHERE dc.id = p_target_deck_card_id
    AND dc.user_id = p_user_id
    AND d.user_id = p_user_id
  FOR UPDATE OF dc;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'target_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF v_slot_copy_id IS NOT NULL THEN
    RAISE EXCEPTION 'target_filled' USING ERRCODE = 'P0001';
  END IF;
  IF v_slot_is_generic THEN
    RAISE EXCEPTION 'generic_slot' USING ERRCODE = 'P0001';
  END IF;

  SELECT rp.oracle_id::text, rp.name, rp.set_code
  INTO v_oracle_id, v_card_name, v_set_code
  FROM ref_printings rp
  WHERE rp.scryfall_id = v_printing_uuid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'card_printing_not_found' USING ERRCODE = 'P0001';
  END IF;

  -- The printing must be the same card as the slot.
  IF NULLIF(btrim(COALESCE(v_slot_scryfall_id, '')), '') IS NOT NULL THEN
    BEGIN
      SELECT rp.oracle_id::text INTO v_slot_oracle
      FROM ref_printings rp
      WHERE rp.scryfall_id = btrim(v_slot_scryfall_id)::uuid;
    EXCEPTION WHEN invalid_text_representation THEN
      v_slot_oracle := NULL;
    END;
  END IF;

  IF v_slot_oracle IS NOT NULL THEN
    IF v_slot_oracle <> v_oracle_id THEN
      RAISE EXCEPTION 'card_mismatch' USING ERRCODE = 'P0001';
    END IF;
  ELSIF lower(btrim(v_slot_card_name)) NOT IN (
    lower(btrim(v_card_name)),
    lower(btrim(split_part(v_card_name, ' // ', 1)))
  ) THEN
    RAISE EXCEPTION 'card_mismatch' USING ERRCODE = 'P0001';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended('collection-card:' || p_user_id::text || ':' || v_oracle_id, 0)
  );

  SELECT uc.id INTO v_card_id
  FROM user_cards uc
  WHERE uc.user_id = p_user_id AND uc.oracle_id = v_oracle_id
  ORDER BY uc.id
  LIMIT 1
  FOR UPDATE;

  IF v_card_id IS NULL THEN
    INSERT INTO user_cards (oracle_id, card_name, user_id)
    VALUES (v_oracle_id, v_card_name, p_user_id)
    RETURNING id INTO v_card_id;
  END IF;

  v_inserted := (public.insert_user_copies(p_user_id, jsonb_build_array(jsonb_build_object(
    'card_id', v_card_id,
    'printing_id', v_printing_id,
    'finish', p_finish,
    'is_proxy', false,
    'source_tag', 'manual'
  ))))->'inserted_ids';

  IF v_inserted IS NULL OR jsonb_array_length(v_inserted) <> 1 THEN
    RAISE EXCEPTION 'copy_count_mismatch' USING ERRCODE = 'P0001';
  END IF;
  v_new_copy_id := (v_inserted->>0)::integer;

  UPDATE deck_cards
  SET copy_id = v_new_copy_id,
      scryfall_id = v_printing_id,
      set_code = v_set_code,
      requested_finish = p_finish,
      ownership_status = 'original',
      placement_source = p_source
  WHERE id = p_target_deck_card_id
    AND user_id = p_user_id;

  UPDATE user_copies
  SET location_id = NULL
  WHERE id = v_new_copy_id AND user_id = p_user_id;

  RETURN jsonb_build_object(
    'success', true,
    'copy_id', v_new_copy_id,
    'deck_card_id', p_target_deck_card_id,
    'user_card_id', v_card_id
  );
END;
$function$;

-- service_role only. anon must be revoked explicitly: Supabase grants new functions to anon by default.
REVOKE ALL ON FUNCTION public.add_new_copy_to_slot(uuid, integer, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_new_copy_to_slot(uuid, integer, text, text, text) TO service_role;
