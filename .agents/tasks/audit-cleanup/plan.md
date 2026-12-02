# Implementation Plan: audit clean-up

Worktree: `/Users/bradknewstubb/Developer/Personal/oracle_app-audit-cleanup` (branch `audit-cleanup`, base e198a27). All paths below are relative to it. Never use paths in the main checkout. Do not push, merge, migrate or write to the database. Do not edit `docs/oracle/decisions.md`.

Commands (from `package.json`; baselines in `.agents/tasks/audit-cleanup/baseline.md`):
- Tests: `NEXT_PUBLIC_IMPORT_INTENT_SAVE= npx vitest --run` (baseline 4683 pass, 46 skipped, 386 files)
- Types: `npx tsc --noEmit` (baseline 0 errors)
- Lint: `npx eslint` (baseline 1 error in PicklistV2, 280 warnings)
- Build: `npm run build` (no `.env` in the worktree; if the build needs env values, copy nothing from the owner's `.env.local`, set dummy values on the command line, and say so)
- Connector tests: `NEXT_PUBLIC_IMPORT_INTENT_SAVE= npx vitest --run src/lib/connector src/app/mcp src/app/oauth`

Rules for every slice:
1. Before deleting a file, run a caller check over `src scripts tests vercel.json next.config.ts src/middleware.ts` for its import path, its route string, and string-built forms (`api/${...}`, dynamic `import()`). Record the result in the commit message.
2. After each slice: tests, tsc, lint. The commit message gives before/after counts and names every removed test file with the reason. A surviving test is never edited to pass, except to delete a line that names removed code (for example one entry in a list).
3. One commit per slice, in the order below. Never leave a half-removed pair (old and replacement in different slices).
4. Keep a running table in `.agents/tasks/audit-cleanup/lines-removed.md` (slice, `git diff --shortstat`, audit estimate) for the final report.

## Group A: invisible removals (gate: `gate-a.json`)

- [ ] A1. Slice 1 Workbench (owner answer 1, wider than the audit's slice 1).
  Remove the Workbench tab and the layout modes. In `src/app/decks/[id]/page.tsx` drop the `WorkbenchTab` import, the `workbench` `TabsTrigger` (line 326) and its `TabsContent` (lines 351-358). Delete `src/components/WorkbenchTab.tsx`. Delete `brew-v2/CurveView.tsx`, `CurveColumn.tsx`, `CurveCardRow.tsx`, `useCurveBuckets.ts`, `PiledColumn.tsx`, and the layout buttons in `brew-v2/CanvasToolbar.tsx`; remove the `curve`/`piled` branches in `brew-v2/DeckCanvas.tsx` and the `layoutMode` values in `src/lib/brew-v2-types.ts`. Edit `src/app/decks/[id]/page.test.tsx` only to drop Workbench expectations.
  Keep for now: `DeckCanvas` free-form body, `BrewCanvas` and the drag/zoom hooks. The AI brew screen (`src/app/new-deck`) still mounts them, and group B deletes them together with that screen. Flag: the owner said Free-form goes too. It goes in B1 because it has no other home, so the grep check at the end covers it. Also delete notes describing only the Workbench (list candidates in the archive step D2; do not move them yet).
  Verify: tests, tsc, lint; `grep -rn "WorkbenchTab\|CurveView\|PiledColumn" src` returns nothing.

- [ ] A2. Slice 2 pages and parts nothing shows (audit RC-03, 04, 05, 06, 09, 31, 39 and the Cmd-K hint).
  Delete: `HealthStrip`, `DeckHealthButton`, `HealthPill`, `deck-health-chat-question.ts` and their tests; `PersistentHeader`, `DeckEditor`, `KeyCardsSection`, `PrimerSection`, `WeaknessSection`, `RatingsSection`, `StrategyRow` and tests; `StatusControl`, deck `StatusFilter`, `StatusBadge`, `StatusSectionDivider`, `DeckStatusCard`, `src/lib/deck-status.ts`, route `api/decks/[id]/status`, tests; `Sidebar.tsx`, `MobileHeader.tsx`, `Sidebar.test.tsx`; `DraftSessionTile`, `DraftDeckTile`, `RecommendationCard`, `InlineDeleteConfirmation`, `CardArtPreview`, `format-relative-time`, route `api/brew-sessions/[id]`; `CollectionValueBanner` + test; `ui/command`, `ui/input-group`, `ui/radio-group`. Drop the Command-K hint from the search box (find it with `grep -rn "⌘K\|Cmd" src/components`).
  Keep (shared): `BuildSelector.tsx` (the deck page imports it and `PersistentHeader` is not its only user), `DeckHealthPanel`, `GapDetail`, the Collection page's own `StatusFilter` type in `src/lib/collection-filters.ts`, `api/collection/value`, `deck-health-chat.ts` (still imported by `tool-registry.ts`; B removes it). The `breakdown` route loses its former caller; leave it (audit RC-20, not covered by owner answers).
  Drop only after the delete: the `cmdk` package goes in A5 with the other packages.
  Verify: tests, tsc, lint, `npm run build`.

- [ ] A3. Slice 3 dead routes (RC-10, 15, 16, 18, 19; RC-21 stays with C).
  Delete routes with no caller: `api/brew/commit`, `api/brew/positions`; `PushToArchidekt` and routes `decks/[id]/push`, `archidekt/create-deck`, `archidekt/write-tags`; `allocation/resolve`, `decks/[id]/allocate` and `autoAssignAllBrewDecks`; `collection` (GET root, `src/app/api/collection/route.ts`), `collection/instances/[oracleId]` root GET only (keep its `/ids` and `/details` sub-routes), `collection/allocation`, `collection/stats`, `collection/instances/free-proxies`, `cards/builder-status`, `cards/autocomplete` (and its entry in `src/middleware.ts` public paths); `decks/[id]/strategy` route, `health/overrides` + `lib/health-store.ts`, `health/recheck`, `mana`, `overview`, `dead-weight` GET (keep `dead-weight/dismiss`). Edit the one `collection/allocation` line in `copy-availability.test`.
  Keep: `lib/auto-assign.ts` (`autoAssignDeck` is used by `api/ai/brew/save`; B re-checks it), `api/decks/[id]/strategy-window`, `health-settings`, `card-status.ts` (its importers listed in digest; `builder-status` was one of them, re-check that the others remain).
  Flag: `/api/cards/autocomplete` removal narrows what is open without sign-in. Expected and wanted, tell the owner in the report only.
  Verify: tests, tsc, lint, build. Run the connector tests.

- [ ] A4. Slice 4 import leftovers (RC-27, RC-29, RC-47).
  Remove the unreachable three-choice screen: `previewData` and its branch in `DeckImportButton.tsx`, server modes `new_cards`, `built`, `importDeckNewCards`, `importDeckBuilt`, `INTENT_URL_MODE` (keep `importDeckTheorycrafted` until C/B2 deletes the old importer). Delete `csv-deck-parser`, `scryfall-bulk-cache`, `CommanderSearch` + test, the unused part of `card-identity-store` (keep `ensureCardDefinition`; edit the type import in `identity-resolver.test.ts`), obsolete skipped tests `test/migration-020.test.ts`, `card-identity-v2-checkpoint.test.ts` and other files whose every test is `describe.skip` (list them). Do not touch `import-deck-placement`, `ref-card-backfill*` (RC-30, keep), `import-engine-v2`, `csv-normalizer`, the old collection modes (RC-28: needs owner confirmation, outside the answers).
  Verify: tests (`DeckImportButton.test.tsx`, `DeckImportButton.precon.test.tsx` must still pass unweakened), tsc, lint, build.

- [ ] A5. Slice 5 add-ons, old scripts, settings (RC-38, 41, 46; RC-40 excluded).
  Remove packages `@phosphor-icons/react`, `@tanstack/react-query-persist-client`, `next-themes` (edit the two test files that mock `next-themes`), `cmdk` (via `npm uninstall`, lockfile changes). Delete old one-time scripts that target dropped tables or the old local database (audit RC-41 group A and B list: `export-sqlite`, `transform-data`, `load-postgres`, `generate-mana-data`, `compute-deck-ratings`, seed and keyword scripts, duplicate `generate-coverage-report.ts`). HOLD `generate-upgrade-data.ts` and `detect-dead-weight.ts` until C1 (they use upgrade code). Do not delete script groups C and D (RC-42): default is keep and list as templates. Remove dead settings: `SUPABASE_DEFAULT_USER_ID`, `YOUTUBE_API_KEY` and `SUPABASE_EDGE_FUNCTION_URL` example entries, the stale `CRON_SECRET` comment, `DECK_DESTINATION_ENABLED`. Keep `NEXT_PUBLIC_IMPORT_INTENT_SAVE` (hosted value unknown; the tests rely on it being empty).
  Flag, outside the owner's answers and so left: YouTube packages (RC-40), Vercel cron (RC-36), commander-context snapshot (RC-43), workflows and e2e tests (RC-50).
  Verify: `npm ci`-clean lockfile (`npm ls` shows no missing), tests, tsc, lint, build.

- [ ] A6. Reviewer gate A. Write `.agents/tasks/audit-cleanup/gate-a.json` (existing loop shape). Reviewer checks build passes, no dangling imports, connector tests pass, `git diff --stat` matches the slices.

## Group B: chat and old importer (gate: `gate-b.json`)

- [ ] B1. Slice 6 chat removal (answer 2).
  Remove: `OracleChat`, `OraclePromptCard`, `OracleSidebar`, `DeckChatTab`, `ChatProposalCards`, `SessionHistoryPanel`, `useDeckChat`, `useSSEChat`, `useBrewAutosave`; `src/contexts/OracleContext.tsx` and its provider in `src/app/layout.tsx`; the whole `src/components/brew-v2/` folder, `src/app/new-deck/`, `src/app/explore/` (check what it is first; it reads the chat switch); routes `api/oracle/*` (chat, history, sessions), `api/brew/*` (chat, session, save, skeleton, assess, extract), `api/ai/*` (brew/*, recommend, build-deck, mana-analysis, search), `api/decks/[id]/chat`, `api/decks/[id]/chat-proposals/{confirm,undo,dismiss}`; libs `ai-chat-switch`, `ai-models`, `brew-*` (`brew-prompts`, `brew-tool-prompt`, `brew-v2-*`, `brew-autosave-serializers`), `deck-chat-facts`, `deck-chat-prompt`, `deck-health-chat`, `oracle-prompt`, `provider-adapter`, `provider-factory`, `adapters/anthropic-adapter`, `tool-registry`, `tool-types`, `tool-executor`, `mcp-client`, `chat-card-proposals`, `chat-proposal-confirm`, `chat-proposal-route`, `chat-proposal-types`, `debrief-types` (only if its sole importers are removed), their tests (including `ai-chat-pause.test.tsx`, `OracleContext.paused.test.tsx`, `ai-chat-switch.test.ts`, `oracle-deck-chat.test.ts`, `deck-chat-tools.test.ts`, `deck-health-chat.test.ts`, `chat-add-slice4.test.ts`); nav and layout switch lines in `TopNav.tsx`, `NewDeckModal.tsx`, `src/app/layout.tsx`; `NEXT_PUBLIC_AI_CHAT_ENABLED` in `src/test/setup.ts` and env examples; the Anthropic/AI SDK packages only after a grep shows no remaining import (`@anthropic-ai/sdk`, `@google/generative-ai`; keep `@modelcontextprotocol/sdk`, the connector uses it); `scripts/distill-single-commander.ts` if it only feeds chat (check, else keep and list). Remove `autoAssignDeck` and `lib/auto-assign.ts` if `api/ai/brew/save` was the last caller.
  KEEP (shared, say so in the report): `src/lib/chat-proposal-check.ts` (imported by `api/decks/[id]/cards/route.ts` and `lib/manabox-collection-import.ts`; consider only a rename in a later task), `render-card-links` only if the left rail, Deck health or suggestions still import it (grep decides), everything under `src/lib/connector/`, `src/app/mcp`, `src/app/oauth`, the Recent changes screen and approvals, deck-slot Why and Keep ideas, card Tags, `deck-strategy-window-server.ts`, `strategy-window` route. Do not touch `src/types/supabase.ts`.
  Also remove `HealthStrip`-style leftovers whose only caller was chat (the audit says they went in A2).
  Verify: tests, tsc, lint, build; the connector tests; `grep -rniE "OracleChat|DeckChatTab|AI_CHAT_ENABLED|api/brew|api/ai/|api/oracle" src scripts` returns nothing outside comments cleaned up.

- [ ] B2. Slice 7 old importer removal and empty-account home (answer 3, audit RC-26, 52).
  Home check (read: `src/app/page.tsx` lines 174-215): the empty account (`hasNothingAtAll`, no collection) shows "Bring your collection over" (a link to `/onboarding`) plus `DeckImportButton` (label "Import deck") and `NewDeckModal`. There is no "Import collection" button on the home page today; `CollectionImportButton` (`src/components/collection/CollectionImportButton.tsx`) exists and is used on the Collection page. Change the new-user branch to show `<DeckImportButton />` and `<CollectionImportButton />` as the two primary ways in, keep `NewDeckModal`, and update the copy ("Import your collection or a deck to start"). Check the Collection import button's visible label and rename only if it is not "Import collection" (vocabulary.md decides). Update `src/app/page.test.tsx` test at line 173 to expect the two import buttons instead of the link (replace, not weaken).
  Then delete: `src/app/onboarding/`, the 12 routes under `src/app/api/onboarding/` (reconciliation, moxfield, collection-stream, decks, prefetch-decks, resolve-one, finalize and the instance/wishlist routes) and their tests, `components/reconciliation/*`, `warm-start-*`, `import-sleeve-claims`, `import-allocation-state`, `WishlistCheckbox`, `src/types/import-reconciliation.ts`, `importDeckTheorycrafted` if no one else calls it. Edit Settings text that mentions onboarding (`src/app/settings/page.tsx` lines 83, 109). Before deleting each lib, confirm no caller (`manabox-import`, `moxfield-client` and `ManaBoxDeckImportFlow` must stay).
  Flag: this loses "import my whole Archidekt account in one go". Owner already accepted it. Moxfield collection import was via the old importer; confirm it was not the only path (report).
  Verify: tests, tsc, lint, build; run the app (dev server) later in C5 for the empty-account screenshot.

- [ ] B3. Reviewer gate B: write `gate-b.json`. Reviewer re-runs build, connector tests, and checks the nav has no chat entry and the empty home has both import buttons.

## Group C: visible tab changes and Collection filter (gate: `gate-c.json`)

- [ ] C1. Slice 8a Upgrade tab removal (answer 4).
  Remove from `page.tsx` the `UpgradeTab` import, trigger and content. Delete `UpgradeTab.tsx`, routes `api/decks/[id]/upgrade` (+ `apply`, `skip`, `refresh`), `lib/upgrade-candidates`, `upgrade-changelog`, `upgrade-pairing`, `dead-weight-classifier` (+ test) and the held scripts `generate-upgrade-data.ts`, `detect-dead-weight.ts`; keep `dead-weight/dismiss` if still called. Upgrade "Refresh" goes with it (slice-6 button, resolves E-09). Check `deck-bracket.ts` and connector `bracket.ts`/`get-buying-list.ts` mentions of "upgrade" are text, not imports. Not touched: table `deck_upgrades` (follow-up).

- [ ] C2. Slice 8b Strategy tab removal and the build picker.
  Finding (read-only): `BuildSelector` is mounted in the deck page header, outside any tab (`src/app/decks/[id]/page.tsx` line 333, for Commander or unset format), and fetches `/api/decks/[id]/build`. So the picker is still reachable after the Strategy tab goes. Remove the `strategy` trigger and content, delete `StrategyTab.tsx` + `StrategyTab.test.tsx`, `StrategyGuide.tsx`, `CommanderOverview.tsx` (only the Strategy tab imports them), and "Sync to Archidekt" and "Add category" with them. Keep: `BuildSelector`, route `decks/[id]/build`, and their tests. Check the `deck.build_id` field stays used. Check which routes only the Strategy tab called (`/api/commanders/[id]/builds`, `insights`, `/api/decks/[id]/notes`, `/api/commander-summaries`): leave them and list as follow-ups (not in the owner's answers). Report: the owner still has the picker in the header; the OPEN point is that the owner wanted a new home later. Do not decide one. If the header picker is on the same page as the Strategy deck settings window (`DeckSettingsHost`), leave that untouched.
  Caution: remove "strategy" from `tabParam` handling if present.

- [ ] C3. Slice 8c Analysis trim.
  Read `src/components/AnalysisTab.tsx` (902 lines). Sections: attribute ratings, mana curve, mana base, category distribution, colour coverage gaps. The rail already shows Mana curve (`RailCurve`), Mana production incl. pips and sources (`RailProduction`), Mana by turn, Deck health, Cards. Remove the mana curve section and the mana base section if `RailProduction` covers the same numbers (check by reading both), keep ratings, category distribution and colour coverage gaps (the rail does not show them). If after checking nothing remains worth a tab, do not decide: keep the trimmed tab and add an owner question recommending removal. State in the report exactly what is kept and what was removed. Keep `lib/mana-analysis.ts` (rail uses it).
  Flag: the ratings section falls back to a heuristic guess when `deck_ratings` is empty; keep as is, list under open questions.

- [ ] C4. Slice 8d Combos "old data" label.
  In `src/components/CombosPanel.tsx` (80 lines) add one small line near the top: "Old data. Last updated July 2026." Do not guess the wording as final: the owner's vocabulary has no term, so write it as proposed and list as an owner question (open point). Do not change fetches.

- [ ] C5. Slice 9 Collection status filter (answer 6).
  What is recorded: O-007 (`docs/oracle/backlog-details.md` line 228) and the audit (feature-inventory row 4, area-collection F-05) say only "not connected"; neither lists the intended statuses. The intended four categories are recorded in code and the vocabulary: `computeStatus` in `src/lib/collection-filters.ts` (lines 98-105: in-deck count above owned = over, equal = fully placed, zero = unplaced, else partly) and `docs/oracle/specs/vocabulary.md` V8, which renames "Fully Placed / Partially Available / Unplaced / Over-Allocated" to "All in deck / Some in deck / None in deck / Short". That is a recorded behaviour, so build it. These words are not the brief's status words (Original, Open, Claimed, ...), which describe single slots, not a card's owned total. Per the brief, if the owner's vocabulary wording differs, follow vocabulary V8 and state the choice in the report.
  Steps: (1) Rename `STATUS_OPTIONS` labels in `src/components/collection/CollectionToolbar.tsx` (lines 61-66) to the V8 words, and update `CollectionToolbar.test.tsx` lines 281-299 to match (a rename, not a weaker assertion). (2) Pass `activeStatuses` through `useCollectionRollup` (and `useCollectionPrintings` if the list view shows the filter) from `src/app/collection/page.tsx` as a `status` param; add it to the query-key and URL building in the hooks. (3) Apply it in `src/app/api/collection/rollup/route.ts` (and `printings/route.ts` for the list view) server-side: compute status from owned and in-use counts exactly as `computeStatus`, multi-select = any of. Reset page to 1 when the selection changes. (4) Add route tests in `rollup/route.test.ts` for each status and for no filter, and a page-level test that choosing a status changes the request. (5) Remove the now-unused old client functions in `collection-filters.ts` (`filterBySearch`, `filterByColorIdentity`, `filterPrinting*`, `sortPrintingRows`, plus the unused helpers in `collection-printing-utils.ts`) only if still unused; keep `computeStatus` and types. Keep explicit loading and error states.
  If the owner's words turn out to conflict, stop this slice and write the owner question (behaviour with an example: "you own 2 Sol Rings and both are in decks: is that All in deck?", recommendation first, three options max) instead of guessing.
  Verify: tests, tsc, lint, build.

- [ ] C6. Slice 6 buttons (rest).
  "Sync to Archidekt" and Upgrade "Refresh" go in C1/C2. Remove the empty "Add category" control with the Strategy tab (confirm no other use). Hide "Clear All Data" in `src/app/settings/page.tsx` unless the app runs locally. Local mode detection today: only the route (`src/app/api/dev/reset/route.ts`) checks `process.env.NODE_ENV === 'production'`; the page has no check. Use the same condition in the page (`process.env.NODE_ENV !== 'production'`, which Next inlines on the client). Add a page test for both cases. Keep the route.

- [ ] C7. Browser check (method e).
  Start `npm run dev` in the worktree with the owner's `.env.local` values read-only (do not copy the file into git; use read-only credentials or the test account; if no safe account exists, flag untested instead of guessing, and do not write data). Take screenshots into `.agents/tasks/audit-cleanup/screenshots/`: deck page tabs (Cards, Picklist, Analysis, Combos present; Workbench, Upgrade, Strategy gone; build picker in header), Collection with a status filter chosen, empty-account home, Settings (Clear All Data visible locally; hidden in a production-mode run via `npm run build && npm start`), library, Recent changes screen for the connector. Mark anything not testable as untested. No save paths.

- [ ] C8. Reviewer gate C: write `gate-c.json`.

## Group D: notes, inventory, backlog, report (gate: `gate-d.json`)

- [ ] D1. Backlog and inventory. Edit `docs/oracle/backlog.md` and `backlog-details.md` to match the audit's table "Backlog versus code" (RQ-12, HC-01/02, UX-04/11/14, UX-02/12, T-06/07, T-51, T-52, T-58, T-59 to T-63, CC-13, CC-14, CC-25, CC-26, O-001, items 14-22) and mark removed items (Workbench, chat, old importer, Upgrade, Strategy, Archidekt push). Update `docs/oracle/feature-inventory.md` states for removed rows and add a "status after clean-up" note. Add `O-007` as done.
- [ ] D2. Archive: `git mv` notes that describe only removed features into `docs/oracle/archive/` (candidates: brew canvas/Workbench specs and mockups, chat briefs and contracts such as `ai-recommendations-assessment-2026-09.md`, import-redesign and onboarding specs, `whats-missing.md`, `deck-strategy.md` where it describes the removed routes). For each, grep that no other doc or code cites it (note `lib/copy-availability.ts` imports a types file from `docs/oracle/contracts/`; do not move that file). Leave `decisions.md` untouched.
- [ ] D3. Final report `docs/oracle/reports/2026-11-22-developer-audit-cleanup.md` in the AGENTS.md format: owner summary in plain words, click-through list (deck page tabs now present, Workbench gone, chat gone from nav and deck, empty account home, Collection filter, Settings Clear All Data hidden on live site, Claude connector working), the lines-removed table versus the audit's estimate, removed tests and why, before/after counts, kept shared code, follow-ups (tables and functions only removed code used, for a read-only database check), and Challenges with proposed amendment text for D-063, D-008 to D-011, DV-03, D-036(a), D-030, D-059 and E-08/E-09/E-11/E-15 (not edited). Final grep: no references to removed features outside `docs/oracle/reports/` and `docs/oracle/archive/`.
- [ ] D4. Reviewer gate D: write `gate-d.json`. Then the existing merge step runs last, after owner approval. It stays unchanged (rebase on main, fast-forward only).

## Owner questions to record (not decided)

1. Where the build picker lives: today it is still in the deck page header; the owner wanted a new home later.
2. What Analysis keeps (C3 proposal) and whether to remove it if little remains.
3. Wording of the "old data" label on Combos.
4. Collection filter words: V8 "All in deck / Some in deck / None in deck / Short" vs the status words.
5. Keep or remove old one-time scripts (default keep).
6. Free-form canvas goes with the AI brew screen (B1), not with the Workbench slice.

## Outside the owner's answers (left in place and listed)

RC-17 allocation candidates routes, RC-20 folders/import-alerts/breakdown routes, RC-28 old collection import modes, RC-30 import-deck-placement and backfill, RC-33 to RC-36 (generic-count-queue, vocabulary parts, CardDataStaleNotice, price cron), RC-40, RC-42 to RC-45, RC-48 to RC-51, routes only the Strategy tab called, and all database items (RC-44, slice 11).

## Digest

Verified (read in the worktree): baselines in `baseline.md`; scripts in `package.json`; no hosted-DB access.

| File | Block to change | Covering test |
|---|---|---|
| `src/app/decks/[id]/page.tsx` | imports lines 13-22; triggers 323-330; `BuildSelector` at 333; contents 351-389 | `src/app/decks/[id]/page.test.tsx` |
| `src/app/page.tsx` | new-user branch lines ~196-215 (`Bring your collection over` link, `DeckImportButton`, `NewDeckModal`) | `src/app/page.test.tsx` line 173 |
| `src/components/collection/CollectionToolbar.tsx` | `STATUS_OPTIONS` 61-66; `StatusFilterControl` 512+ | `CollectionToolbar.test.tsx` 281-299 |
| `src/app/collection/page.tsx` | `activeStatuses` 49, 144, 338; hooks at 157-192 | add page and route tests |
| `src/lib/collection-filters.ts` | `StatusFilter` type line 13, `computeStatus` 98-105 | `collection-filters` tests |
| `src/app/api/collection/rollup/route.ts`, `printings/route.ts` | add `status` param | `rollup/route.test.ts` |
| `src/app/settings/page.tsx` | Clear All Data button (fetch at line 25, text 83, 109) | add test |
| `src/app/api/dev/reset/route.ts` | keep; `NODE_ENV==='production'` check is the local test | none |
| `src/components/AnalysisTab.tsx` | sections at lines 345, 365, 392, 492, 794 | none today; add one |
| `src/components/CombosPanel.tsx` | add label | none today; add one |
| `src/components/BuildSelector.tsx` | keep unchanged | existing |
| `src/lib/chat-proposal-check.ts` | keep (used by `api/decks/[id]/cards/route.ts`, `manabox-collection-import.ts`) | existing |
| `src/lib/connector/**` | untouched; run `src/lib/connector` tests each slice | 29 files in `__tests__` |

Restructure decision: no FEAT decomposition. The workflow already has four group loops with gate files and a final merge step; the slices are strictly ordered and each shares one worktree, so `update_workflow` was not called.
