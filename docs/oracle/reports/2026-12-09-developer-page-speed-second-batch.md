# Report: page-speed-second-batch
Role: developer
Status: DONE
Task as received: "Lets do the second batch of changes too" (page speed). Implement items 5, 6, 7 of docs/oracle/proposals/page-speed.md.

## Summary for the owner
On the phone, the deck list and collection value now appear instantly from the last visit, then update quietly; decks can't be renamed, moved or reordered until fresh data has arrived. Decks start loading when you hover or press their tile. The mana and set icons are now our own pinned copy, and the desktop deck no longer downloads all hover pictures on open.

## Changed files
- src/lib/persisted-cache.ts (+test) — saved copy per user, 14-day limit, awaiting-fresh marks
- src/components/PersistedCacheBridge.tsx, providers.tsx — phone-only restore (after the page hydrates), saves on fetch success, wipes on sign-out
- src/components/AppNav.tsx — clears saved copy on sign-out
- src/components/DeckTile.tsx, InlineNameField.tsx — hover/press/focus prefetch; edits locked while showing saved copy
- src/lib/deck-detail-query.ts, src/app/decks/[id]/page.tsx — shared deck query options
- src/app/layout.tsx, package.json, package-lock.json — icon fonts bundled from npm, pinned exactly (mana-font 1.18.0, keyrune 3.19.0)
- src/hooks/useDeckHoverPreload.ts, src/lib/deck-hover-preload.* — removed (bulk preload); hover loads its picture on demand as before
- src/components/CardImage.tsx, collection/CollectionGridView.tsx — grid asks for small/normal Scryfall picture by drawn width

## New decisions made (need owner confirmation)
- Saved copy covers deck list, deck details and collection value only (not the card rows of the collection list or individual decks).
- Card images: Scryfall only has 146px and 488px sizes, so the browser picks small only where it is enough (low-density, narrow). Larger savings would need Vercel image resizing (quota/cost) — not done.

## Assumptions
- "Phone" = viewport under 768px. Local storage per user id; sign-out button clears it.

## Challenges to locked decisions
- none

## Open questions
- Want the collection rows cached too, or Vercel image resizing for the grid?

## Verification
- tsc --noEmit — clean
- vitest (main checkout) — all pass except 9 pre-existing failures in src/lib/connector/__tests__/middleware.test.ts (fail without my changes too)
- Playwright 1280px and 390px — no jsdelivr requests, deck prefetch on hover, 0 large preview images on deck open, no hydration errors, saved tiles show while fetch pending with context menu locked, unlocked after fresh data
