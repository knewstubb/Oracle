# Report: bracket-system-update
Role: Gene
Status: DONE
Task as received: Brad (non-developer, sole owner) said: "There have been changes made to the bracket system overnight. Can you research and propose a solution to implement this into the system". Task: research (web) what changed in the Magic: The Gathering Commander Brackets system (Commander Rules Committee / Wizards of the Coast announcements, official Commander format site, Game Changers list updates, bracket definitions, banlist changes, around the last few days up to 2026-12-15). Cite sources with dates and be explicit about what is confirmed vs unclear. Then audit how the app (Oracle) currently models brackets: bracket field on decks (note a known open issue: bracket 5 may not save in the New Deck modal), any Game Changers list/detection, bracket estimator/health checks, UI labels, docs/oracle decisions and briefs. Propose, in plain English for a non-developer, how to implement the change: what data/list updates, what UI/logic changes, how existing decks are handled, whether DB changes would be needed (propose only; don't apply), risks, and a recommended order. Write the proposal to docs/oracle/proposals/bracket-system-update.md and a report in docs/oracle/reports/. Rules: do NOT change app code; work in main checkout on branch main; commit only your docs by explicit path; do NOT push; no PR; no DB writes or migrations; don't touch .agents/tasks or .worktrees. End with a short handoff summary stating the key changes found and the decisions Brad must make.

## Summary for the owner
On 14 December 2026 the brackets were renamed and reshuffled: old 4 and 5 merged into a new 5 "Unlimited", and a new 4 "High-Power" now sits above 3. Ten cards joined the Game Changers list, four left, and Griselbrand and Sylvan Primordial were unbanned. Oracle still shows the old names and cannot save Bracket 5; the proposal recommends fixing those first, then asking you to re-confirm each deck's bracket.

## Changed files
- docs/oracle/proposals/bracket-system-update.md — research, app audit, proposed steps, decisions
- docs/oracle/reports/2026-12-15-gene-bracket-system-update.md — this report

## New decisions made (need owner confirmation)
- None made. Five owner decisions listed in the proposal, section 4.

## Assumptions
- The drafted S3 stored-data change (allow bracket 5) is not applied live, based on the app's own "Bracket 5 can't be saved yet" handling and the backlog note; not verified against the hosted database (no database access used).
- Scryfall exposes a Game Changer marker per card but no category [Approximate].

## Challenges to locked decisions
- none. D-063 (nothing blocks suggestions because of bracket) is kept.
- Note: the bracket names chosen by the owner on 2026-11-19 (recorded in src/lib/deck-bracket.ts, not in decisions.md) are now outdated; renaming needs owner approval.

## Open questions
- Official per-category Game Changers list (the Wizards page uses a widget that could not be read; ScryCheck's counts are secondary).
- Whether Commander Spellbook's combo bracket tags change after this update.

## Verification
- web_fetch of both official Wizards articles (2026-12-14) — full text read
- web_fetch of ScryCheck article (2026-12-14) — used only for counts, marked secondary
- Code read: src/lib/deck-bracket.ts, src/lib/connector/tools/bracket.ts, src/lib/deck-strategy-window(-server).ts, src/components/NewDeckModal.tsx, StrategyWindow.tsx, StrategyBlock.tsx, supabase migrations and drafts — as cited in the proposal
- No app code, database or migrations changed.
