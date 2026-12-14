-- Commander Brackets update (14 Dec 2026), owner approved 2026-12-15 (docs/oracle/proposals/bracket-system-update.md).
-- Bracket 5 must be saveable on deck_strategy. The hosted project already had the S3 change (1 to 5) applied from the
-- SQL editor, so this is idempotent: it adds the check only when no bracket check exists. Nothing else changes.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.deck_strategy'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) ILIKE '%bracket%'
  ) THEN
    ALTER TABLE public.deck_strategy ADD CONSTRAINT deck_strategy_bracket_1_to_5 CHECK (bracket IS NULL OR bracket BETWEEN 1 AND 5);
  END IF;
END $$;
