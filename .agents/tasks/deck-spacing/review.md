# Review: deck-spacing
Verdict: APPROVED. No blockers.

Evidence checked (diff main...HEAD, commit messages, report):
- Padding: page wrapper is pl-6, pt-6, pr-3, gap-3. Content scroll areas add pr-1 plus an 8px reserved track, so visible right space is 12+8+4=24. [page.tsx]
- Rail: aside w/min-w 292. Scroll body has pr-1 and an 8px track, so the card is 280, with the track 4px outside it. The card is min-h-full, so it runs to the bottom. The old in-card scrollbar is removed. [DeckRail.tsx]
- Rail to content: 4+8+12 = 24 visible. Columns are capped at 2 and 592 wide, with 16 gap and 16 stacked. [CardsTab.tsx]
- Band: tab/toolbar header is fixed at 71px from 800px up, and tab content pt-0, so the first card sits 71px below the rail top.
- Hover only: the thumb is transparent unless :hover, via ::-webkit-scrollbar (scrollbar-width/color auto so Chrome honours the pseudo rules). Firefox gets scrollbar-color on hover. The class beats the global * rule. Scrolling is unaffected (native overflow).
- Scope: only the deck page, plus the shared CSS class that only it uses. No mana or purple token changes in the diff.
- Tests and checks recorded in the commits: npm test 4571 pass (earlier run: 1 known flaky), tsc 4 baseline errors, lint 1 baseline error.
- Report exists in docs/oracle/reports with the before/after table, widths 1024/1280/1440/1920 (a Chromium stand-in plus computed numbers on the live page), and the open questions (under 900px, other pages, exact 280, and the 2-column cap).

Non-blocking notes: the report's "Task as received" is a paraphrase, not verbatim. The live page was not measured in a browser, and the report says so.
