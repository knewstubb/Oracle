# Report: bracket-update
Role: Developer
Status: DONE (the "now" scope; "later" items left undone on purpose)
Task as received: Brad approved docs/oracle/proposals/bracket-system-update.md and said "I agree with all these proposals." Build the "now" scope: new names (1 Exhibition, 2 Battlecruiser, 3 Clash, 4 High-Power, 5 Unlimited) everywhere, existing decks flagged for re-confirmation (never auto-changed), bracket 5 saves (one minimal migration), keep Oracle's own Game Changers list; leave "later" items undone.

## Summary for the owner
Every screen and Claude's instructions now use the new bracket names, and each bracket shows a one-line rules summary in the deck's strategy window. Decks whose bracket was saved before 14 Dec now show "Set under the old rules, please confirm" in the deck rail and an explanation in the strategy window; nothing was changed for you, and picking any bracket (even the same one) clears the flag. Bracket 5 already saved in the live database, so creating a deck as Bracket 5 works.

## Changed files
- src/lib/deck-bracket.ts — new names, one-line rules per bracket, old-rules cutoff (14 Dec 2026), review helper and plain-words note
- src/lib/deck-strategy-window.ts, src/lib/deck-strategy-window-server.ts — "needs review" flag; saving other fields no longer quietly clears it
- src/components/deck-strategy/StrategyBlock.tsx — rail flag
- src/components/deck-strategy/StrategyWindow.tsx — rules line under the buttons, review note
- src/lib/connector/tools/bracket.ts, edit-tools.ts, index.ts — Claude's help text uses the new names/rules
- supabase/migrations/20261215100000_bracket_5_allowed.sql — idempotent bracket 1 to 5 check
- src/lib/deck-bracket.test.ts (new) and updated bracket tests
- docs/oracle/specs/vocabulary.md, deck-rail-strategy-tags.md, proposals/bracket-system-update.md — names/status

## New decisions made (need owner confirmation)
- The "old rules" cutoff is any bracket last saved before 14 Dec 2026 (UTC). No new column was added; the existing "last saved" date is used. For decks flagged this way, editing other strategy fields keeps the old date so the flag stays until a bracket is picked.
- Suggest Gene record in decisions.md: bracket names per the 14 Dec 2026 update; saved brackets are never auto-converted.

## Assumptions
- Rules one-liners use only the confirmed table in the proposal (no per-category card data invented).
- Live DB finding: the S3 change (bracket 1 to 5, summary, Claude's setup function accepting 5) was already applied on project udocxsyzzvrceiuupprj, though not in the migration ledger. So the migration I added is a guarded no-op there (applied as bracket_5_allowed; it only adds the check if none exists). Nothing else touched. A rolled-back test write confirmed bracket 5 is accepted.

## Challenges to locked decisions
- none

## Open questions
- Claude's own setup changes (via set_deck_setup) still refresh the saved date in the database, so a Claude edit to a flagged deck's other fields would clear the flag. Fixing needs a database change; not done.
- The "Bracket 5 can't be saved yet" fallback messages remain in code (harmless now); can be removed later.

## Left undone (later scope)
- Rules-based checks (Game Changers count, fast mana, two-card combos, extra turns, "cards imply at least Bracket N" stays empty).
- Game Changers list refresh/own-list table and per-category data (unconfirmed, not invented).
- Banned-list refresh for Griselbrand/Sylvan Primordial (Step E).

## Verification
- npx tsc --noEmit — clean
- vitest on deck-strategy, connector, api/decks, NewDeckModal, new bracket test — all bracket-related pass; 9 failures in connector middleware.test.ts also fail without my changes (pre-existing)
- Playwright (desktop 1280 and 390px, live dev server, mocked deck creation so no real deck was written): New Deck dropdown lists new names; choosing 5 Unlimited sent bracket 5 with no error; deck "A rot to process" (saved 3) showed the rail flag and strategy-window note, no horizontal overflow on mobile
- Supabase: rolled-back write of bracket 5 on deck_strategy succeeded
