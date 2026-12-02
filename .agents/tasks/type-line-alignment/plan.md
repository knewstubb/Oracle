# Implementation Plan: type-line alignment (deliverables 2 to 6)

Worktree (absolute): `/Users/bradknewstubb/Developer/Personal/oracle_app/.worktrees/type-line-alignment`
Machine-readable copy: `task.json`, `context.json`, `features/FEAT-001..004.json` in this folder (steps and acceptance criteria there are the working detail).

Approach chosen: NO database change by default. The connector keeps the existing view as a coarse prefilter and decides exactly in the app with the shared parser (adds `type_line` to the rows it already reads, 4,550 copies, audit baseline 29 to 94 ms per query). A draft migration is written only if the after-measurement shows a query near 2 seconds (FEAT-004). Reason: the view can then stay as applied, app code works before and after, and nothing needs owner approval to ship.

- [ ] 1. FEAT-001 Parser and constants (deliverable 2). Foundation; everything else depends on it.
      Create `src/lib/type-line-constants.ts` (closed supertype and card-type lists, Tribal->Kindred alias, `Time Lord` multiword list, `PRIMARY_TYPE_ORDER` with plain-words bucket rule flagged "owner decision pending", source note: Comprehensive Rules 205, not verifiable offline) and `src/lib/type-line.ts` (`parseTypeLine` per face by position, reads the library comma format and the Scryfall space format, never throws, unknown words kept in `unknown[]`; helpers `frontFace`, `allCardTypes`, `hasSupertype/CardType/Subtype(scope)`, `primaryType`, `isBasicLandFace`). Tests in `src/lib/type-line.test.ts` with 40+ fixtures (owner examples and every audit section 4 oddity).
      Files: `src/lib/type-line-constants.ts`, `src/lib/type-line.ts`, `src/lib/type-line.test.ts`
      Verify: `npx vitest run src/lib/type-line.test.ts` all pass; `npm run typecheck`; `npm run lint`.

- [ ] 2. FEAT-002 Replace substring reads in app code (deliverable 3, non-connector).
      Switch `card-roles.ts`, `basic-lands.ts` (new `isBasicLandCard`), `card-window-roles.ts`, `deck-health.ts`, `deck-health-server.ts`, the four "one bucket" sites (`card-definition-resolver.ts`, `deck-normalizer.ts` x2, `deck-import.ts`, `DeckEditor.tsx`), `PrintingListView.tsx` (shows all card types), `CardsTab.tsx` "Group: Type" (reads the type line, Kindred and rare buckets), `useCurveBuckets.ts`, commander files, `scryfall-client.ts`, `tool-registry.ts`, `spare-copy-browse.ts`, `card-repository.ts`, `scripts/sync-commanders-daily.ts` to the parser. Category defaults on add/import never create new category names (Kindred Sorcery stays "Sorcery"). Do not touch Picklist components or the Decks list page.
      Files: as listed in `features/FEAT-002.json` plus their tests.
      Verify: `npx vitest run src/lib src/components`; `npm run typecheck`; `npm run lint`. Ordinary-card answers unchanged; each changed test expectation recorded in the FEAT findings.

- [ ] 3. FEAT-003 Connector, Collection filters, card window (deliverables 3 and 4). Independent of item 2.
      Connector: 15 card types, new `basic` and `snow` inputs, exact app-side decision with the parser over view prefilters, summary "by type" computed app-side (Kindred own bucket). Collection: rollup read also fetches `type_line` from `ref_cards` (one batched read), Hide Basics works for `Basic, Snow Land`, "Basic" filter in list and grid, spinner and filter behaviour kept. Card window: separate read-only groups for supertypes, card types, subtypes. Rollup price routes keep their current data source (column is empty; flagged, not changed).
      Files: `src/lib/connector/tools/{collection-filters,collection-query,collection-view,get-collection-summary}.ts`, connector tests, `src/lib/allocation-rollup.ts`, `src/components/collection/*`, `src/app/api/decks/[id]/cards/[cardId]/roles/route.ts`, `src/lib/card-window-roles.ts`, `src/components/CardWindow.tsx`, tests.
      Verify: `npx vitest run src/lib/connector src/components/collection src/components/CardWindow.test.tsx src/lib/card-window-roles.test.ts`; `npm run typecheck`; `npm run lint`.

- [ ] 4. FEAT-004 Measure, database decision, docs, report (deliverables 5 and 6). Depends on 1 to 3.
      Re-run the five audit queries plus the new type-line variants read-only, save `docs/oracle/reports/evidence/2026-11-18-type-line-after.json`. Default outcome: no database change. If a query is not well under 2 s: draft view + rollback in `supabase/drafts/` (header "DRAFT. NOT APPLIED. Needs owner approval") with a throwaway-Postgres test under `docs/oracle/reports/evidence/type-line-db/` modelled on `evidence/roles-db/`. Add "Type line" section to `docs/oracle/specs/vocabulary.md`; amend the connector contract and `.types.ts`; write `docs/oracle/reports/2026-11-18-developer-type-line-alignment.md` with the open points and suggested decision text for Gene (decisions.md and status.md untouched).
      Verify: `npm test`; `npm run typecheck && npm run lint`; `git diff --stat` shows no change to decisions.md, status.md, Picklist, Decks list page or applied migrations.

## Open points to carry into the report (plain words, not decided silently)
- Single-bucket rule: plan uses Land, Creature, Planeswalker, Battle, Kindred, Instant, Sorcery, Artifact, Enchantment, rare types, Other. The audit lists Kindred after Enchantment yet says the 4 Kindred cards get their own bucket; both cannot hold, so Kindred goes before Instant.
- All card types shown on the card window and the Collection list label; deck tiles unchanged (owner to choose).
- Deck "Group: Type" now reads the type line, not the category name (visible change, needs owner yes). A front-face Land Creature would default to Land instead of Creature (none owned).
- Tokens and art cards ignored (owner decision). Subtype search stays whole word across both faces.
- Legendary Vehicle: commander code accepts it, `scryfall-client.ts`/`tool-registry.ts` do not (left as is). `user_cards.type_line` is empty everywhere (not changed).
- Assumption: the closed lists and "Time Lord is one subtype, Aura Curse is two" cannot be checked offline.

## Digest
Verified by reading (not run): build/test commands from `package.json`: `npm run typecheck` (`tsc --noEmit`), `npm run lint` (`eslint`), `npm test` (`vitest --run`); worktree clean at `fe82383`. No tests were run in planning; baseline pass state unverified.

| File | Block to change | Covering test |
|---|---|---|
| `src/lib/card-roles.ts` | `frontFaceTypeLine`, `isLandTypeLine` (`/\bland\b/i`), `isRamp` (~110) | `src/lib/card-roles.test.ts` |
| `src/lib/card-window-roles.ts` | `cardWindowRoles(card)` (land check line 1 of body) | `src/lib/card-window-roles.test.ts` |
| `src/lib/basic-lands.ts` | `isBasicLand(name)` (name list); add `isBasicLandCard` | `src/lib/basic-lands-import.test.ts` |
| `src/lib/deck-health.ts` | line ~149 land check, ~193 `countDeckTypes` | `src/lib/deck-health*.test.ts` |
| `src/components/CardsTab.tsx` | `getCardTypeGroup` (93), `groupByType` (207, `typeOrder` 214), sort 'type' | no dedicated test found; add one |
| `src/components/DeckEditor.tsx` | `getPrimaryType` | `src/components/DeckEditor.test.tsx` |
| `src/components/collection/PrintingListView.tsx` | `shortType(typeLine)` (134) | add test |
| `src/components/collection/CollectionRollupTab.tsx` | `rows` memo, basic filter at 106 (`!r.typeLine.includes('Basic Land')`) | `CollectionRollupTab.test.tsx` |
| `src/lib/allocation-rollup.ts` | `fetchUserCards` (79, selects `user_cards.type_line`) | add test |
| `src/lib/connector/tools/collection-filters.ts` | `CARD_TYPES`, `types` (18), `legendary` (35), `factFilterNames`, `applyPushdown` legendary (113) | `__tests__/collection-search-filters.test.ts` |
| `src/lib/connector/tools/collection-query.ts` | `TYPE_COL`, `columnsFor`, `appFilter` | same plus `collection-search-cc14.test.ts` |
| `src/lib/connector/tools/get-collection-summary.ts` | `group_by` type uses `primary_type` (49, 95) | `__tests__/collection-summary-groups.test.ts` |
| `src/lib/connector/tools/collection-view.ts` | `NarrowRow` (flags 25-32, `type_line`, `primary_type`) | via the connector tests |
| `src/lib/connector/__tests__/view-db.ts` | stand-in of the view (unchanged unless a draft is written) | n/a |
| `src/components/CardWindow.tsx` | add three type groups beside roles section (~269-300) | `src/components/CardWindow.test.tsx` |
| `docs/oracle/specs/vocabulary.md` | new "Type line" section | none |
| `docs/oracle/contracts/connector-collection-search.md` (+ `.types.ts`) | sections 5, 6, 12, new amendment | none |
