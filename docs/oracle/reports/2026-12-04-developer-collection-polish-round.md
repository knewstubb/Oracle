# Report: collection-polish-round
Role: Developer
Status: DONE
Task as received: Brad's nine tidy-ups on the merged Collection + Binders page (title spacing, matching controls, sort every column, contextual export, one Binders header, Add to collection, table footer, header-only sorting, column manager).

## Summary for the owner
The Collection page now has room above its title, matching bar controls, sorting on every column header only, a Columns picker, an Add button (one card, pasted list, CSV), Export tied to the open binder, a single Binders group in the rail, and a footer with count and value.

## Changed files
- src/app/collection/page.tsx — column state, footer, Add, contextual export, title padding
- src/lib/collection-columns.ts — column registry (25 Archidekt columns + Allocation), defaults, cell text
- src/components/collection/PrintingListView.tsx — column-driven list, header sorting, phone column chooser
- src/components/collection/CollectionToolbar.tsx, CollectionTagFilter.tsx — sort menu removed; shared control style
- src/components/collection/CollectionColumnsButton.tsx, CollectionAddButton.tsx — new controls
- src/components/collection/CollectionExportButton.tsx, src/app/api/collection/export/route.ts — export of the open binder
- src/components/storage/BindersRail.tsx — one Binders group with separator
- src/components/collection/CollectionImportButton.tsx, src/components/manabox-import/ManaBoxCollectionImportDialog.tsx — hand a pasted list/one card to the existing review screen
- src/app/api/cards/printings/route.ts — printing lookup for the one-card flow (no migration)
- src/app/api/collection/printings/route.ts, src/hooks/useCollectionPrintings.ts, src/lib/collection-filters.ts, src/lib/collection-printing-utils.ts — new sort keys, extra row data, summary totals
- tests: page, toolbar, tag filter, rail, collection-columns

## New decisions made (need owner confirmation)
- Full-collection Grid keeps A–Z order (sorting is in List view only).
- Price 2 shows EUR price. Export covers the open binder only (not filters/visible columns).
- Footer shows "Showing X of Y cards" (list rows) plus total copies and value for the filtered set.

## Assumptions
- Collection labels, Artist, Loyalty, Date updated: "no data yet" (no DB fields; no migrations allowed).

## Challenges to locked decisions
- none

## Open questions
- none

## Verification
- npx tsc --noEmit -p . — clean
- npx eslint on changed areas — no errors
- npx vitest --run --dir src (lib, components, app/collection, api/collection) — all pass
- Not checked in a browser.
