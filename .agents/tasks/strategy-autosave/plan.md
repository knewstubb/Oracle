# Implementation Plan: Strategy autosave and Claude rewrite

STATUS: UNBLOCKED by Gene: S3 and S4 are live; one new draft S5 (never applied by us) is allowed. Decomposed into FEAT-001..004 (see features/).

## BLOCKED question for the owner

Letting Claude replace the Strategy text seems to need a small stored-data change. The database function that Claude's write goes through is drafted in `supabase/drafts/20261119100000_s3_strategy_window_fields.draft.sql` (S3). That draft refuses any Strategy text that does not start with the current text (`notes_replace_refused`, lines ~99-103). Once S3 is applied, no app-side change can get a rewrite through. Writing around the function would lose History and the 7-day Undo.

Question: has S3 been applied to your live database?
- Not applied: OK to edit the S3 draft so the "only add" check is removed (the "you changed it meanwhile" check stays)? You apply the edited file as planned.
- Applied: OK to write one small new update that removes the "only add" check, for you to apply?

Either way the Strategy text, bracket, summary and playgroup keep working as today. Nothing is applied by us.

## What was found (for whoever builds it)

- [Confirmed: src/lib/connector/tools/edit-tools.ts `setDeckSetup`] The tool sends `strategy_add`, builds the text with `addDatedParagraph` (src/lib/deck-strategy-window.ts) and sends `strategy_notes` plus `strategy_notes_base` (the text it read). The old live function ignores `strategy_notes_base`. The S3 draft checks it (`notes_changed`).
- [Confirmed: cc15b migration lines ~198-252] Undo already restores `strategy_notes` from the change-log `before` value and blocks if the text changed since. So rewrite Undo works with no new code. Add a test that proves it at the tool level.
- [Confirmed] There is no separate Notes box in `set_deck_setup`; the "Strategy" and the old "Notes box" are the same column `deck_strategy.strategy_notes`. "Keep Notes protected" therefore has nothing separate to protect. Flag this in the report.
- [Confirmed] Other writers of `strategy_notes`: the old Deck Intent route `src/app/api/decks/[id]/strategy/route.ts` (line 155, writes `body.strategy_notes ?? null`, whole row, no compare, no change log) and the window's own `saveStrategyWindow` (owner save, no compare). Both bypass the rewrite compare. They are owner writes, so they are expected to win. Note in the report; `src/lib/health-store.ts` only reads.
- [Confirmed] The window's `dirty` and the live-refresh hold: `StrategyWindow.tsx` (`dirty`, `confirmDiscard`, `claudeChanged` banner), `StrategyBlock.tsx` (`useLiveRefreshHold(STRATEGY_HOLD)`, `refreshFromClaude`), `src/hooks/useLiveRefresh.ts` (`skipStrategy` branch), `src/lib/live-refresh-holds.ts`.
- Commands: `npm test` (vitest), `npm run typecheck`, `npm run lint`, `npm run check` for all three, `npm run test:e2e` (Playwright, chromium).

## Ordered plan

- [ ] 1. FEAT-001: S5 draft + rollback + rehearsal test_s5 (supabase/drafts, docs/oracle/reports/evidence/roles-db). Do not edit S3/S4 files. Verify: `./run.sh test_s5`, then test_s3, test_s4, test_chain still pass.
- [ ] 2. FEAT-002: connector rewrite (edit-tools.ts, get-deck.ts, deck-strategy-read.ts, change-sentences.ts, tests). Before S5 is applied the database refuses with notes_replace_refused, shown as "update not applied yet". Verify: `npx vitest run src/lib/connector`.
- [ ] 3. FEAT-003: useAutosave + SaveStatus + Strategy window rebuild + live-refresh rework + e2e spec. Independent of 1 and 2. Verify: `npx vitest run src/hooks src/components`, typecheck, lint.
- [ ] 4. FEAT-004: reports (owner approval note for S5, deliberate deferral of owner Undo/History, flagged open points). Verify: `npm run check`.

Open points flagged: Undo already restores Strategy text (S3 `_ai_undo_deck_setup`); other writers that bypass the compare are the old Deck Intent route and the window's own owner save (expected); there is no separate Notes box on Claude's write path.

## Digest

Files read: `deck-strategy-window.ts`, `deck-strategy-window-server.ts`, `strategy-window/route.ts`, `StrategyWindow.tsx`, `StrategyBlock.tsx`, `useLiveRefresh.ts`, `live-refresh-holds.ts`, `edit-tools.ts` (setDeckSetup, setDeckSetupInput), `get-deck.ts`, `deck-strategy-read.ts`, the S3 draft and cc15b migration. Not run: any test (nothing built yet). Base d3de4e9.
