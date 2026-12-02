# Review: live refresh (Option 1)
Verdict: APPROVED. No blockers.

Evidence checked (diff main...HEAD, commit messages, report):
- Marker route: cookie guard, session client (no service key), deck id validated, owner-scoped reads on ai_change_log (columns and owner-select policy exist in the 20261116150000 migration). No migration, decisions.md, status.md or Picklist files in the diff.
- Polling in useRefreshOnTabReturn.ts: 8 s interval, pauses when hidden or offline, checks at once on visible/online, doubling back-off to 2 min, stops after 5 errors or on 401/403, no banners. The first answer only sets the baseline.
- Refetch only when the marker changes (useLiveRefresh.ts), through existing invalidation. It defers while typing, while a non-History dialog is open or a mutation runs. The Strategy window is held: its query is skipped and it shows "Claude changed this deck. Refresh" without overwriting the draft.
- The note is shown only when actor is claude; owner approvals and undos refresh quietly.
- Deck list and Recent changes use the account marker (page.tsx, RecentChangesTab.tsx). The deck list call was added in the fix commit, with a test.
- Tests cover marker request, interval/visibility, back-off, change-only refetch, Strategy hold and no note for owner changes. Recorded results: vitest 4147 passed/0 failed, tsc only the 4 known errors, eslint only the known PicklistV2 error. Browser check and report with rate (450/h), size (39-90 bytes), open points and 3-minute test are present.

Non-blocking notes: "add to collection" does not move the deck marker (disclosed in the report). The deck list and Recent changes were not browser-checked (disclosed).
