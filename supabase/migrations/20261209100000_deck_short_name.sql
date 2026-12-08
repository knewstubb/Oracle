-- APPLIED to the hosted database on 2026-12-09 with the owner's explicit approval (migration name "deck_short_name").
-- Feature: merged Wishlist (Reconcile folded into Wishlist). Proposal: docs/oracle/proposals/reconcile-into-wishlist.md (decision 9).
-- What this does (and only this): adds decks.short_name, an optional nickname the owner can set in deck settings.
-- Empty (NULL) means "use the commander's first name, else the full deck name"; that fallback is worked out by the app, not stored.
-- Nothing is deleted or rewritten. Reversible: ALTER TABLE public.decks DROP COLUMN short_name;
ALTER TABLE public.decks
  ADD COLUMN IF NOT EXISTS short_name text
  CHECK (short_name IS NULL OR (length(btrim(short_name)) BETWEEN 1 AND 40));
