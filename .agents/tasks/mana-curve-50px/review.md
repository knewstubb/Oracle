# Review: mana-curve-50px

Verdict: APPROVED. No blockers.

Evidence
- Scaling: `curveBarHeight` in RailCurve.tsx returns 0 for zero, otherwise max(2, count/tallest*50). `max` is the tallest bucket (floored at 1), so the tallest bar is exactly 50px. Count and mana value labels render regardless of count.
- Spacing: the fixed `h-28` on the chart row and `h-full` on each bar button are gone. The chart is now content-sized: 50 + count label + mana value label + two `gap-1` (4px) gaps. The gap under the header is the RailSection `space-y-3` (12px, matching the spec). The breakdown panel stays a sibling inside the same `space-y-3` section, so its spacing is unchanged.
- Unchanged: bar width `w-6`, colour tokens, selected state, aria-pressed/aria-label, click and Escape handlers. Only RailCurve.tsx, its test and the report changed in the diff.
- Tests: new test covers 8/8 and 31/31 = 50, 4/8 = 25, zero = 0, 1/31 = 2 (min), and the rendered fills (50px, 0px). Recorded results in the commit message: npm test 4612 passed (one earlier unrelated flaky failure, passed on rerun), tsc only 4 baseline errors, eslint 0 errors.
- Report: docs/oracle/reports/2026-11-22-developer-mana-curve-50px.md is in AGENTS.md format, has the before/after table, and says plainly that no real browser was used.

Notes (not blockers)
- rail-figma-spec.md still says "about 1.65 px per card"; the spec is now out of date. Not a requirement of this task.
- Layout numbers were not measured in a browser; this is disclosed in the report and the code derives the 12px and 4px gaps directly.
