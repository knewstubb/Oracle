# Review: purple-primary

Verdict: APPROVED. No blockers.

Evidence checked:
- src/app/globals.css (light and dark): --primary, --ring, --sidebar-primary, --chart-1..5 route through --brand-* / --accent-primary tokens. Dark --primary-foreground is #FFFFFF (6.7:1 on #7138CC, per report). Light --primary-foreground is white. Focus outline uses the lighter --accent-primary-text, which suits the dark canvas.
- src/styles/tokens.css: brand-50..950 scale (600 = #7138CC); accent-primary, hover, text, bg and border variants moved to purple. Mana pip tokens are unchanged in the diff. The chart tokens use purple shades only, no pip colours.
- ImportModalLayout.test.tsx updated for the white primary-foreground.
- docs/oracle/decisions.md: no diff in the range.
- Leftover scan: no remaining #4DCB9F, #0F6E56 or rgba(29,158,117) brand uses. The remaining #1D9E75, teal-400, emerald and green-400 uses are owned/original, success, health, price-gain and salt-score semantics, which the report lists as deliberately left. The Importing spinner (#14b8a6) and the pill-toggle teal tone are minor non-brand in-progress/status colours, documented as left. This is not a blocker.
- Report docs/oracle/reports/2026-11-21-developer-purple-primary.md follows the AGENTS.md format and lists changed and left usages. Screenshots cover deck, collection, import modal (cards and deck) and home (nav/logo) in dark, and collection, deck, import-cards and home in light.
- Recorded verification (not rerun): tsc 4 baseline errors, lint 12 baseline, vitest 4570 pass + 1 known flaky.
