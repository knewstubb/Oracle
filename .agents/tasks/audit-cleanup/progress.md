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

# Group B progress (chat removal and old importer)
Base for B: 5c91130. Tests run with NEXT_PUBLIC_IMPORT_INTENT_SAVE empty.
| Slice | Commit | Lines (add/del) | Audit estimate | Tests pass/skipped before -> after | tsc / lint errors | Tests removed |
|---|---|---|---|---|---|---|
| 6 chat removal | 1e2dbf4 | +24 / -35,672 (178 files) | up to ~15,000 (audit undercounted: api routes 7.8k, brew-v2 6.6k, tool registry 2k, tests ~4k) | 4477/36 -> 3972/10 | 0 -> 0 / 1 -> 1 | 41 test files of removed code (listed in the commit); 8 existing test files edited only to drop chat-named lines |
| 7 old importer | 9c1c41f | +31 / -6,880 (40 files) | ~6,800 | 3972/10 -> 3898/10 | 0 -> 0 / 1 -> 1 | 9 test files (finalize and reconciliation routes, 3 reconciliation components, import-reconciliation x2, import-sleeve-claims, import-allocation-state) |
Lint warnings 280 -> 186. Last commit checks: npm run build passes (dummy Supabase values on the command line); connector tests 490 passed, 4 skipped, 0 failed. No remaining test weakened; the one replaced test (page.test new-user state) now expects Import collection and Import deck buttons.

## Shared code kept in group B (and why)
- api/ai/search: despite its name it is a plain Scryfall search. SmartSearch, CommanderPicker (ManaBox import) and CommandZoneSlots call it.
- chat-proposal-check and chat-proposal-types: api/decks/[id]/cards and manabox-collection-import import them (rename is a later task).
- mcp-client: held scripts generate-upgrade-data and detect-dead-weight still import it; remove it in C1 with them. Tests that vi.mock it still work.
- @anthropic-ai/sdk: scripts/distill-single-commander.ts (commander insight generator, not chat) uses it. Listed, kept. Packages @google/generative-ai and openai were removed (no importer left).
- spare-copy-browse, owned-copy-lookup, deck-health-gap, deck-health-buy: Deck health, Picklist and connector tools use them (their chat-wiring test cases were removed, the rest stay).
- Connector (lib/connector, app/mcp, app/oauth, Recent changes, approvals), deck-slot Why and Keep ideas, card Tags, strategy-window: untouched.
- render-card-links: no left rail, Deck health or suggestion code imports it (grep), so it went with its two tests.
- importDeckTheorycrafted: api/decks/import (the new Import deck) calls it. ReconciliationNav stays for /reconcile. manabox-import, moxfield-client, ManaBoxDeckImportFlow stay.
- brew_sessions reads in api/decks and api/decks/[id] (hasBrew, brewSessionId) and the DeckTile hasBrew prop: no UI uses them, but removing them touches route tests that count parallel reads. Left; follow-up. The dev reset route still deletes brew_sessions.
- deck-list-generator and format-strategy-prompt were already unreferenced before this run and not chat; left.
- NewDeckModal "Help me find one" option and the brewEnabled format flag went (the option led to the chat-driven commander page). /decks/new (the commander picker page, nav "New Deck") stays but no longer opens a chat panel.

## Empty-account home page finding
Before: a brand-new account (no decks, no collection) saw "Welcome to The Oracle", a blue "Bring your collection over" link to the old importer, then Import deck and New deck. There was no Import collection button on the home page (it existed only on the Collection page, labelled "Import cards"). After: same heading, the text now says to import a collection or a deck, a primary "Import collection" button and an "Import deck" button side by side, a line "Import from Archidekt, Moxfield or ManaBox", and New deck below. The "Import collection" button opens the same dialog as the Collection page; the dialog sits in the page header so its result screen stays after the empty state goes away. The Collection page button keeps its "Import cards" label (vocabulary has no rename). Browser check of this screen is still to do in C7.
Lost with the old importer (owner accepted): importing a whole Archidekt or Moxfield account by username in one go, and fetching a Moxfield collection by URL. Collection CSV import and single-deck import remain.

## Challenges (locked decisions, not edited; proposed text for the owner)
- D-063 ("in-app AI chat is paused behind one switch"): now no chat code or switch exists. Proposed: "The in-app AI chat was removed on 2026-11 (CC-clean-up). Claude outside the app, through the connector, is the advisor. The Strategy window, left rail, reason on every Claude change and live refresh are the deck page direction. ..." (keep the rest of D-063 as is).
- DV-03 (chat paused, keep list): proposed to mark as "Done: chat removed; the keep list items now live only in the connector path".
- D-008 to D-011 (Brew Canvas: drag with snap, drag-to-assign with `source` parameter, secondary badge, no phase gates): the Brew canvas and AI placement no longer exist. Proposed: "Superseded 2026-11: the Brew canvas was removed with the Workbench and the AI brew screen. The `source` parameter idea (D-009) survives only in the connector's change log." Needs owner wording.
- D-020, D-022, D-024 (import allocation, new_cards mode, printing_mismatch conflict reason): slice 4 removed the new_cards mode and slice 7 the old reconciliation importer. Proposed: "Superseded by the ManaBox-based Import deck and Import collection (D-044 to D-049); the old reconcile-on-import flow no longer exists."
- D-030 (explicit loading and error states): no conflict; the new empty-account buttons reuse existing dialogs that keep loading and error states.
- D-044 (ManaBox CSV is the import route for the initial collection): consistent with the new empty home page; no amendment needed.

## Follow-ups for the read-only database check (group B)
Tables and functions only the removed code used: oracle_sessions/oracle_messages (chat history), brew_sessions and brew conversation tables, chat_card_proposals and functions confirm_chat_card_proposals, undo_chat_card_proposals, apply_ai_deck_delta, import-reconciliation RPCs (the get_import_reconciliation family), warm-start staging tables if any. Confirm names against supabase/migrations before any decision. No migrations were written.

# Group C progress (worktree branch audit-cleanup)
Test runs use NEXT_PUBLIC_IMPORT_INTENT_SAVE empty. Start of group (after slice 7): tests 3898 pass / 10 skipped; tsc 0; lint 1 error (PicklistV2) + 181 warnings.
| Slice | Commit | Lines (add/del) | Tests pass/skipped after | tsc / lint errors | Tests removed |
|---|---|---|---|---|---|
| 8a Upgrade tab | e6d09e5 | +2 / -6,411 (18 files) | 3778 / 10 | 0 / 1 | upgrade route, upgrade-candidates, upgrade-changelog, dead-weight-classifier, upgrade-engine property tests (all tested removed code) |
| 8b Strategy tab | cee534b | +2 / -1,531 (6 files) | 3777 / 10 | 0 / 1 | StrategyTab.test (1 test, removed tab) |
| 8c Analysis trim | a925e95 | +3 / -148 (2 files) | 3777 / 10 | 0 / 1 | none |
| 8d Combos label | f38e47b | +6 / -0 (1 file) | 3777 / 10 | 0 / 1 | none |
| 9 Collection status filter | cef607b | +359 / -365 (13 files) | 3791 / 10 | 0 / 1 | none (14 added; toolbar test renames 4 labels) |
| 6 buttons: Clear All Data | cf5f189 | +48 / -4 (2 files) | 3793 / 10 | 0 / 1 | none (2 added) |
Last commit checks: npm run build passes; connector tests 490 passed, 4 skipped, 0 failed. Known flaky CardDetails timing tests ("saved Why", "arrow keys") failed once each under full-run load and passed alone. No remaining test weakened.

## What is reachable after group C
- Deck page tabs: Cards, Picklist, Analysis, Combos. Workbench, Upgrade and Strategy are gone.
- Build picker: it was never only in the Strategy tab. It sits in the deck page header next to the tabs (Commander decks), and it stays there, so a deck's build can still be changed. OPEN (owner said it will move later): where the picker should finally live. Not decided here.
- Strategy tab extras that went with it: "Sync to Archidekt" (only showed a success message, sent nothing), the empty "Add category" button (did nothing). The working "Add category" in the Deck health settings window stays.
- Routes now without an app caller, kept as follow-ups: commanders/[id]/builds, commanders/[id]/insights, decks/[id]/notes, commander-summaries.

## Analysis: what was kept and removed
Removed (the left rail already shows it): Total cards, Avg. CMC and Bracket stats; the Mana curve chart with its land / non-land line.
Kept (the rail does not show it): Proxies stat; Attribute ratings; Mana base analysis (current vs recommended sources per colour, with "low" warnings); Category distribution (every category with its count); Colour coverage gaps.
Something is left, so no removal recommendation. Noted in the browser check: on the fixture deck, Analysis "Mana base analysis" says 0/0 sources per colour while the rail's Mana production shows 4 lands with sources. That mismatch existed before (different counting code); not changed.

## Owner questions (behaviour, recommendation first)
1. Combos "old data" label wording. Shown now: a small "Out of date" line with the history icon under "Combo Lines", the vocabulary's word for "showing the last result we had". Recommend keeping it. Alternatives: "Old data" (plainer, not a vocabulary word); "Out of date · saved July 2026" (needs a saved date the app does not store today). Note: the 2026-11-11 audit found no saved combo lists, so today the tab mostly shows "No combos documented yet" and the label is rarely seen.
2. Collection status filter, cards you only have as proxies. Example: you own no original Sol Ring, only a proxy. The status rule alone would call 0 of 0 "All in deck". Built now: such a card matches no status (it still shows with no filter). Recommend keeping this. Alternatives: count it as "None in deck"; or count proxies as owned for the filter.
3. Collection status word "Short" (vocabulary question 6, still open there): "Short" replaced "Over-Allocated", meaning more deck slots than originals. Recommend yes, to match Reconcile.

## Locked-decision conflicts (decisions.md not edited)
- D-036(a) "if an Upgrade refresh fails, keep the previous suggestions and say the refresh was unavailable": the Upgrade tab and its refresh are gone. Proposed text: "(a) Superseded 2026-11 (audit clean-up): the Upgrade tab and its refresh were removed; upgrade advice comes from Claude through the connector." Rest of D-036 unchanged.
- D-030 (explicit loading and error states): kept. Gap noted, not changed: the Combos tab shows "No combos documented yet" when its load fails, instead of an error.

## Browser check (group C)
Run: dev server from the worktree on port 3100 with the hosted database settings read from the owner's local settings file (not copied into the worktree), signed in as the dedicated test identity (playwright@test.oracle.local), not the owner. The Playwright browser started with the owner's localhost session; its cookie was cleared in that browser only (no sign-out call, so the owner's other sessions were not touched), and the owner will need to sign in again in that Playwright browser. No save actions were clicked; reads only. Production mode: next build + next start on port 3101, same identity.
Screenshots (folder screenshots/):
- c-01-deck-page-tabs: tabs Cards, Picklist, Analysis, Combos; no Workbench, Upgrade, Strategy or chat; build picker in the header ("Kindred:vampires"). PASS.
- c-02-deck-analysis-tab: trimmed Analysis (Proxies, Attribute ratings, Mana base analysis, Category distribution, Colour coverage gaps). PASS.
- c-03-deck-combos-out-of-date-simulated: "Out of date" label. SIMULATED: the fixture deck has no combos, so the combos answer was replaced in the browser with one sample line (nothing saved).
- c-04/05/06 collection: status chips read All in deck / Some in deck / None in deck / Short; choosing one sends status=unplaced / status=fullyPlaced to the server at page 1 and the screen shows "No cards match your filters". PARTLY TESTED: the test identity has no collection, so filtering real cards was not seen in the browser (covered by route tests). The owner's collection was not used.
- c-07-settings-local-dev: Clear All Data visible when running locally. PASS.
- c-11-settings-production-mode: Clear All Data and its warning line hidden; Component Library link stays. PASS.
- c-08-component-library: Component Library page opens. "The library" was read as this page; if the owner meant something else, it is UNTESTED.
- c-09-empty-account-home-simulated: "Welcome to The Oracle" with Import collection and Import deck buttons. SIMULATED: deck lists were answered empty in the browser (the test identity has a deck).
- c-10-nav-tools-menu: nav has Decks, Collection, Tools (Card Management, Reconcile, Picklist, Binders, New Deck); no chat entry. PASS.
Seen, not caused by this run: the fixture deck has a negative id, and the strategy-window, health, health-settings, moved-slots and change-marker routes answer 400 for it, so the rail shows "Couldn't load your strategy" and "Couldn't check" for that deck. Not tested: the Claude connector Recent changes screen in the browser (connector unit tests pass); save paths.
