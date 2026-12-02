# Review: rail-figma-pass (380ab04...HEAD)
Verdict: CHANGES_REQUESTED

Evidence: coder's commit messages record test 4569 pass + 1 known-flaky property test, typecheck 4 baseline errors, lint 1 baseline error. No new failures. Report exists with change table. Owner decisions (teal bars, neutral chips with green tick, 288/320, sleeved cap, no Salt chip) are untouched. Open points are listed as owner questions 1, 2, 6.

## Blocker: radius changes are wrong or missing, and the report says otherwise
Radius scale in `src/app/globals.css` lines 49-50: `rounded-lg` = `--radius` = 0.75rem = 12px; `rounded-xl` = 1.4 x 12 = 16.8px. The old app measurement confirms it (tiles with `rounded-lg` measured r12px).

1. Rail card, `src/components/deck-rail/DeckRail.tsx` line 72: `rounded-xl` renders 16.8px. Figma says 12. Before the change it was `rounded-lg` (12px, correct), so this is a regression. The report table says "12".
2. Health tiles, `RailHealth.tsx` line 101: `rounded-lg` renders 12px. Figma says 8. Report table claims "radius 8".
3. Curve breakdown panel, `RailCurve.tsx` (panel div, `rounded-lg`): 12px. Figma says 8. Report claims "radius 8".
4. Opening-hand figure boxes, `RailProduction.tsx` (`rounded-lg`): 12px. Figma says 8. Report claims "radius 8".

Consequence: the rail card corners look rounder than the Figma, and the tiles, breakdown panel and hand boxes keep the old 12px corners. This is a listed difference between the two measurement files that is neither fixed nor raised as a question, and the report states it was fixed.

Correction: use `rounded-xl` -> `rounded-[12px]` on the rail card; `rounded-[8px]` on the tile, the curve panel and the hand boxes. Fix the report if any value stays different. The tests that assert class names may need the same update.

## Checked, no blocker
- Tile order, tile size, no info lines, label no truncation, colours via signal tokens (exist in `src/styles/tokens.css`), chips via Badge, problem box, strategy box, label sizes, curve bar width/height, pips rows, land-drop lines match the spec.
- Black colour reverted to the app-wide value and raised as owner question 5. Narrow width is owner question 6.
