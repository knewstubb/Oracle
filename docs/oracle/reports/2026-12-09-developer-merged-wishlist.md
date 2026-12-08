# Report: merged-wishlist
Role: Developer
Status: DONE
Task as received: Build the merged Wishlist (Reconcile folded into Wishlist) per docs/oracle/proposals/reconcile-into-wishlist.md and docs/oracle/mockups/wishlist-merged-reconcile.html (aa9324d), plus a nullable decks.short_name (migration approved for project udocxsyzzvrceiuupprj). Work on main, commit by path, no push, no PR.

## Summary for the owner
Wishlist now has two views, Wanted and Short in decks, switched in the side rail (chips on phone). Rows expand, show count, price, deck short name and a heart to add/remove from Wanted. Reconcile is gone (its old link now opens Short in decks). Decks have an editable short name in deck settings (Strategy tab).

## Changed files
- supabase/migrations/20261209100000_deck_short_name.sql — nullable short_name on decks (applied to Supabase)
- src/lib/deck-short-name.ts(+test) — display fallback: short name, commander first name, full name
- src/lib/reconcile-overuse.ts(+test) — shortage rule incl. proxies, status per slot
- src/app/api/wishlist/short/route.ts, src/app/api/decks/[id]/short-name/route.ts — new data
- src/app/api/wishlist/route.ts, src/app/api/decks/[id]/route.ts — short names
- src/app/wishlist/page.tsx, src/components/wishlist/WishlistRows.tsx — new UI
- src/components/deck-strategy/ShortNameField.tsx, DeckSettingsHost.tsx — editor
- src/hooks/useWishlist.ts — quantity on add
- src/components/AppNav.tsx(+test), next.config.ts — Reconcile removed; /reconcile redirects to /wishlist?mode=short
- src/types/supabase.ts — short_name
- Deleted: src/app/reconcile, src/app/api/reconcile, OverusedCardRow, ReconciliationNav

## New decisions made (need owner confirmation)
- Heart adds the number of copies short; ties to a deck only if short in exactly one deck, else "No deck". Un-hearting removes all Wanted entries for that card.
- Spare owned copies cover empty slots first, then proxy slots.

## Assumptions
- Phone Wanted/Short rows show the deck on a second line.

## Challenges to locked decisions
- D-037 wording should now say Wishlist → Short in decks (Gene to update).

## Open questions
- Claude's buying-list connector tool (get-buying-list) not aligned to the new short rule; follow-up.

## Verification
- npx tsc --noEmit — clean
- vitest src/lib + AppNav — 343 files passed
- Playwright on live dev server at 1280 and 390 wide: both modes, redirect, expand, no horizontal overflow, screenshots checked. Heart write not exercised against real data.
