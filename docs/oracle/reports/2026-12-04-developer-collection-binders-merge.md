# Report: collection-binders-merge
Role: Developer
Status: DONE
Task as received: "Starrt with collection+binders using the option b plus compact rows" — merge Collection and Binders into one page (mockup Option B plus Option C's Compact rows switch), side rail with Full collection, system binders and custom binders, reuse the Collection list for binders, keep binder actions (Move, Assign, Pull, Lost, Found it, bulk bar), remove the Binders nav item, no migrations, commit on current branch.

## Summary for the owner
Collection and Binders are now one page. The left side lists "Full collection", then Unsorted, No location, In your hand, Missing, then your own binders; clicking one shows the same Collection list filtered to that binder. Filters sit behind a Filters button, a bulk action bar only appears when you tick rows, and a Compact rows switch (remembered between visits) fits about 20 rows on screen. Nothing has been checked in a browser yet.

## Changed files
- src/app/collection/page.tsx — rewritten as the merged page (rail, Option B bar, selection, bulk bar, binder tile grid)
- src/app/api/collection/printings/route.ts — new `location` filter (location id, unsorted, in-hand, missing, no-location) using existing user_copies columns
- src/lib/storage/location-filter.ts (+ test) — parse and resolve the location filter
- src/hooks/useCollectionPrintings.ts — passes `location`
- src/lib/collection-printing-utils.ts (+ test) — rows carry their copy ids
- src/components/collection/CollectionToolbar.tsx (+ test) — single bar, Filters popover, Compact rows switch, context slot, Include proxies switch
- src/components/collection/PrintingListView.tsx — compact density, checkboxes, row actions slot
- src/components/collection/CopyRowActions.tsx — new per-row menu: Move/Put in, Assign, Pull, Lost, Found it
- src/components/collection/PrintingTileGrid.tsx — new image-tile grid for binders
- src/components/storage/BindersRail.tsx, binder-rail-items.ts (+ test) — Full collection link, hrefs now /collection?binder=…, header and phone action slots
- src/components/storage/BinderBulkBar.tsx — exported types, positioned by the page
- src/app/storage/* — old Binders URLs now redirect into /collection (binder deep links kept); layout removed
- src/components/AppNav.tsx (+ test) — Binders item removed
- src/components/PicklistV2.tsx — Missing link points to /collection?binder=missing
- src/components/storage/BinderDetail*, BinderCardTable* — deleted (no longer used)
- src/app/collection/page.test.tsx, src/components/collection/CollectionTagFilter.test.tsx — updated plus 5 new merged-page tests

## New decisions made (need owner confirmation)
- Row "⋯" menu acts on one copy (labelled "Acts on one copy" when a row has several); bulk bar actions act on every copy of the ticked rows.
- Proxies always show inside a binder (a proxy in a binder is physically there); the Include proxies switch only appears in Full collection list view.
- Grid inside a binder shows card-image tiles of that binder's rows; Full collection keeps its existing grid. Roll up stays available in both.
- Import/Export are two buttons in the rail header rather than the mockup's ⋯ menu.
- /storage now opens Full collection rather than the default binder.
- The "N owned · $value" total is the whole collection and no longer changes with filters; the per-view count moved into the bar as "Showing X of Y cards" (footer removed).
- "Add all to picklist" in No location covers the cards loaded so far (the list loads 100 at a time).

## Assumptions
- Unknown `?binder=` values fall back to Full collection.

## Challenges to locked decisions
- none

## Open questions
- none

## Verification
- npx vitest --run --dir src (collection, api/collection, storage, AppNav, AddToPicklist, PicklistV2, lib/storage, collection-printing-utils, hooks) — 35 files, 389 tests pass
- npm run typecheck — clean (after clearing stale generated .next/types)
- npx eslint on changed paths — 0 errors, 9 warnings (pre-existing style)
- Not browser-verified: rail on desktop and phone dropdown, Filters popover, compact rows density, bulk bar position, binder tile grid, Import/Export placement, redirects.
