# Review: card details modal slice 2

Verdict: APPROVED. No blockers.

Evidence checked:
- Commit 9bb83f5 records: npm test 1 known failure (ImportIntentFlow), typecheck 4 known AddToPicklist errors, lint no new errors, capture run passed. The report repeats these. Nothing new against main.
- Request field names in CollectionCopiesTab and CollectionOverviewTab match what the routes read (unassign copyId, replace-with-original proxyCopyId/originalCopyId/proxyStorageLocationId, assign-free-copy and reassign-to-deck copyId/targetDeckId, add-proxy deckCardsId). This fixes the old panel's wrong names.
- New condition route requires auth, scopes by user_id, validates the stored words, and refuses Proxy and Missing copies. It writes the existing column only, so no migration.
- Bulk selection: CollectionRollupTab passes isInstanceSelected and onToggleInstance through. Tests cover ticking and select-all.
- Required tests exist: condition and storage save plus failure, bulk selection, Decks waiting for it (Sleeve free copy, Add proxy, failure), oracle_id match (collection-copies.test), Playable warnings, delete confirm.
- InstanceDetailPanel deleted. Its only importer was the rollup tab, and it had no test file.
- Report has contradictions, carry-over table, flags, real-data note (nothing changed), 1280 and 390 screenshots, and the 5-minute test.

Non-blocking notes (already flagged by the coder for owner decision): the bulk action bar sits behind the open window (flag 11); "Add a copy" is hidden for lack of a route to reuse; the menu says "Unassign", not "Release"; the Claim-from-another-deck button is replaced by "Move to a deck".
