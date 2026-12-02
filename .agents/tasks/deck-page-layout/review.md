# Review: deck-page-layout

Verdict: APPROVED. No blockers.

## Evidence by request
1. Info lines: `HealthNotes` deleted from deck-health-parts.tsx and its use removed from DeckHealthPanel.tsx. No remaining references except a test asserting absence (DeckRail.test.tsx:216).
2. 1px gap: `gap-px` on the curve breakdown bar (RailCurve.tsx:65) and the Pips/Sources bars (RailProduction.tsx:19). Segments are flex children, so the gap is real. The track uses `var(--bg-tertiary)`, which is not defined anywhere in src, so the gap shows the card surface. It is still visible. The report admits this was not measured on screen (non-blocking).
3. Radii: rail card `rounded-[12px]`; tiles, curve panel and hand boxes `rounded-[8px]`. Tests updated (DeckRail.test.tsx, railBreakpoint.test.ts). The report table lists each element with before and after.
4. Margins: page container has `gap-8 pl-8 pr-8 pt-8` from 800px up, and the tab panels drop their own side padding. Card gap is unchanged. The report has measured values at 1024, 1280, 1440 and 1920 (32/32/32/32, 20 between cards). These come from a copy of the layout in a browser, not the live page, and the report says so.
5. Scrollbar: the rail card scrolls inside itself, with thin scrollbar colour transparent and revealed on hover. Native scrolling is untouched, so keyboard and touch work. The report notes the Safari limitation.
6. Width: `w-72 min-w-[280px]` (288). The rail stays visible from 800px up. Below 800 it is the collapsed bar, which is described and not hidden.

## Other checks
- Nothing ran against the live database (browser test used a copy with placeholder content).
- Report exists at docs/oracle/reports/2026-11-22-developer-deck-page-layout.md with a before/after table. Owner questions for rail under about 900px and for other pages' margins are present and undecided.
- Verification from the commit messages: 4570 tests pass plus the known flaky one, tsc 4 baseline errors, lint 1 baseline error. The second commit re-ran only the contrast and deck-rail tests (59 pass). Its net change reverts files to main, and none of those files appear in the final diff, so the earlier full-suite result still applies.

## Non-blocking notes
- The report's "Task as received" is a paraphrase, not verbatim, which departs from the AGENTS.md format.
- The report's open questions 3 and 4 (Black, mana colours) re-ask points the task marks as decided. Treat them as informational.
