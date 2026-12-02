# Review: rail-width-fix
Verdict: APPROVED

Evidence checked: diff main...HEAD, report, commit-message verification, screenshots at 1024 and 768.
- Switch point is 800px container width, applied consistently in page, DeckRail and skeleton. DeckRail is sticky, 304px, own scroll from 800 up; compact 64px button with aria-expanded below.
- 1024 screenshot: full rail with card list to its right. 768 screenshot: compact bar, cards full width.
- Root cause (stale server on port 3000 lacking rail CSS) is evidenced in the report by comparing to a fresh build. Code change is the 720 to 800 move, flagged as an owner decision.
- Extra edits (tab row scrolls, search min-width 160px) are rail-caused layout fixes, small and reported.
- No changes to decisions.md, status.md, supabase or Picklist internals.
- Verification recorded: vitest 4103 passed, tsc 4 pre-existing errors, eslint 1 pre-existing error. New test file added (source-pinning, acceptable since jsdom cannot evaluate container queries).
- Non-blocking: "Strategy" tab clipped at 1024, flagged by the developer as a design choice.
