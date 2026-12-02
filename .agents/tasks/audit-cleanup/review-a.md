# Review: group A (slices 1-5), commits ac99358..5c91130

Verdict: APPROVED. No blockers.

## Evidence
- tsc --noEmit on HEAD 5c91130 in the worktree: 0 errors, so no missing imports. Worktree is clean.
- Recorded in the 5c91130 commit message: npm run build passes; connector tests (src/lib/connector, src/app/mcp, src/app/oauth) 490 passed, 4 skipped, 0 failed. I did not re-run them.
- Diff touches no connector, mcp or oauth files.
- Route references: a grep over src, scripts, tests, next.config.ts and vercel.json for each removed route path (health/overrides, health/recheck, collection/stats and allocation, cards/autocomplete and builder-status, strategy, overview, allocate, push, mana, brew-sessions, free-proxies) finds no remaining callers. Hits are comments or the unrelated /api/storage/overview.
- middleware.ts: only /api/cards/autocomplete leaves PUBLIC_ROUTES. Nothing calls it, and the coder lists this in progress.md as an owner-visible change.
- Deck health kept: DeckHealthPanel, GapDetail, deck-health-server, deck-health-gap, commander-targets-server, health GET and gap routes. The test edit to deck-health-chat.test.ts removes only the case for the deleted healthChatQuestion helper.
- Left rail: Sidebar and MobileHeader removed as unused. TopNav change is only the Cmd-K hint removal.
- Suggestions code kept: brew-v2/SuggestionsTab and OraclePromptCard are deliberately left for the chat-removal group.
- Test counts are consistent across commits (4683 to 4477). Removed tests cover only removed code, as itemised in the commit messages. The edited tests drop only cases for removed code. The upgrade-engine property tests 2 and 3 exercised the deleted strategy route.

## Notes, not blockers
- Group B must still remove the AI brew leftovers (DeckCanvas free-form body, BrewCanvas, the workbench chat context) and the old importer's importDeckTheorycrafted use.
- .env.local.example is git-ignored, so its dead entries are listed for the owner.
