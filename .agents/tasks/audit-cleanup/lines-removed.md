# Group A progress (worktree branch audit-cleanup, base e198a27)

Baseline: tests 4683 pass / 46 skipped; tsc 0; lint 1 error (PicklistV2) + 280 warnings. Test runs use NEXT_PUBLIC_IMPORT_INTENT_SAVE empty.

| Slice | Commit | Lines (add/del) | Audit estimate | Tests pass/skipped after | tsc / lint errors | Tests removed |
|---|---|---|---|---|---|---|
| 1 Workbench | ac99358 | +14 / -740 (13 files) | ~200 curve + ~200 piled | 4683 / 46 | 0 / 1 | none (nothing tested the removed parts) |
| 2 pages and parts nothing shows | b925c69 | +2 / -4,959 (53 files) | ~6,000, 45 files | 4569 / 46 | 0 / 1 | 14 test files of removed parts; 6 edited to drop removed-code cases |
| 3 routes nothing calls | 9f4214b | +2 / -3,579 (35 files) | ~3,800, 35 files | 4504 / 46 | 0 / 1 | 8 route/lib test files; upgrade-engine property tests 2 and 3 (they exercised the removed strategy route) |
| 4 import leftovers | 4009dae | +270 / -3,238 (17 files) | ~2,500 | 4477 / 36 | 0 / 1 | deck-import-built, CommanderSearch, two obsolete skipped files; cases in 6 files (see commit) |
| 5 add-ons, scripts, settings | 5c91130 | +29 / -2,884 (15 files) | ~7,400, 3 add-ons | 4477 / 36 | 0 / 1 | none |

Total: about 15,400 lines removed against the audit's ~20,000 for these slices (slice 5 audit figure includes the held and kept scripts and the packages left for the owner).
End-of-group checks on the last commit: npm run build passes; connector tests 490 passed, 4 skipped, 0 failed. Tests dropped from 4683 to 4477 (206), all tests of removed code. Known flaky tests (CardDetails arrow-key timing, upgrade-engine property run) failed once each under load and passed on rerun.

## Kept shared code (and why)
- InlineDeleteConfirmation: imported by brew-v2/ConceptTile until B1.
- DeckCanvas free-form body, BrewCanvas, drag/zoom hooks, 'workbench' chat context: AI brew screen (B1).
- auto-assign.ts autoAssignDeck: used by api/ai/brew/save (B1 re-checks).
- BuildSelector, DeckHealthPanel, GapDetail, deck-status-label, Collection StatusFilter type, deck-health-chat.ts (tool-registry until B1), card-status.ts, commander-targets-server, strategy-window, dead-weight/dismiss, instances/[oracleId]/{ids,details}.
- importDeckTheorycrafted: old importer's warm-start code (B2).
- Orphans now unreferenced but chat-only, so left for B1: OraclePromptCard, brew-v2/InlineAssessment, brew-v2/SuggestionsTab.

## Left and listed (outside the owner's answers or default keep)
- Scripts kept: generate-upgrade-data, detect-dead-weight (C1); seed-scryfall-bulk, seed-oracle-to-printings (import-engine-v2 reads their table); sync-card-keywords (cited as a template); groups C and D (one-off fixes, audits, insight generators).
- Packages: YouTube (RC-40); better-sqlite3 and commander-context snapshot (RC-43); cron (RC-36); workflows and e2e (RC-50).
- Routes: breakdown, folders, import-alerts (RC-20); allocation candidates (RC-17); old collection import modes (RC-28).
- .env.local.example is git-ignored, so its dead entries (SUPABASE_DEFAULT_USER_ID, YOUTUBE_API_KEY, SUPABASE_EDGE_FUNCTION_URL, stale CRON_SECRET comment) were not changed. Owner's copy only.
- Notes mentioning the Workbench only in passing were not archived (D2).
- Database items for the read-only check: functions reconcile_built_deck and replace_deck_with_new_cards, table deck_overview_content (overview route gone), health overrides storage.
- Owner-visible: /api/cards/autocomplete no longer open without sign-in (wanted).
