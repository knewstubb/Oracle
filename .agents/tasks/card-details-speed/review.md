# Review: card-details-speed (9bb83f5...0c0a8e3)
Verdict: APPROVED. No blockers.

Evidence checked (recorded results only, suites not re-run):
- Before/after measurements: baseline.md and the report table use the same method. Window visible 3-10 ms; Overview about 1.0 s, not the 0.5 s target. The report says so, gives the cause (4 sequential round trips) and the live-site distance (iad1 vs Singapore). Live "after" is labelled an estimate.
- Parts: deck overview/collection/rulings and collection main/rulings. Rulings and printings tab data load in the background after Overview. Tab counts appear only when the section arrives. Placeholders are fixed-height inside the fixed window (CardDetailsShell).
- Security: the deck route dropped its separate ownership query, but loadDeckOverview/CollectionPart/Rulings each read the deck with user_id and return no-deck (404) before returning data. The slot read runs in parallel but its result is discarded when ownership fails. Server caches hold only reference data (facts, printings, rulings). Owned counts, copies and the Why line are read fresh, so edits show after invalidation.
- No duplicate requests: one query key per part; hover and click share it (prefetchQuery); rulings are not refetched after edits.
- No migration, no hosted writes, no changes to decisions.md/status.md or Picklist files in the diff. Wording and layout unchanged apart from loading states.
- Tests added for immediate open with list data, per-tab placeholders, one request per part, hover-then-click once, collection window, route parts and caching. Commit messages and report record vitest (only the known ImportIntentFlow failure; one run had two timing flakes that pass alone), tsc (4 known errors) and eslint (1 known error).
- Report is in AGENTS.md format with an owner summary, before/after seconds in both contexts, dev and production, and a 2-minute test.
