# Review of group B (slices 6 and 7, commits 1e2dbf4 and 9c1c41f)
Verdict: APPROVED, no blockers.

## Evidence
- Connector untouched: `git diff 5c91130..HEAD` over src/lib/connector, src/app/mcp, src/app/oauth, Recent changes shows no changes. The connector test result (490 passed, 4 skipped, 0 failed) and a passing `npm run build` are recorded in commit 9c1c41f and progress.md.
- No dangling references: I ran `tsc --noEmit` on HEAD (0 errors). A grep of src, scripts, tests, next.config and vercel.json for onboarding, /new-deck, /explore, api/oracle, api/brew, OracleProvider and useOracle finds only two test files that still `vi.mock('@/contexts/OracleContext')` (collection/page.test.tsx, decks/[id]/page.test.tsx). The module is gone, but nothing imports it, so the mock is inert and cosmetic.
- Kept as required: left rail, Deck health, suggestions, spare-copy-browse, owned-copy-lookup, deck-health-gap/buy, chat-proposal-check/types, api/ai/search, and the Why, Keep ideas and Tags code were not among the deleted files. The deleted deck-health-chat files were chat-only wiring (DeckHealthButton went in slice 2, in group A).
- Empty-account home (src/app/page.tsx): a new account with no collection now sees "Import collection" (primary) and "Import deck", plus New deck. The /onboarding link is gone and nothing links to it. The collection dialog is hosted in the page header through a shared store, so it survives the empty state disappearing. The Collection page button keeps its default "Import cards" label. The page test was replaced with the new expectation, not weakened.
- Tests: counts 4477 -> 3972 -> 3898. Removed test files only covered removed code, and the edited ones dropped only chat-named cases (per the commit messages).

## Not verified
No browser check of the empty home. progress.md schedules it for C7.
