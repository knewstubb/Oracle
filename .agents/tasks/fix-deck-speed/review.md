# Faster deck list and instant deck delete

The deck list was slow because the mana-cost lookup sent about 670 card names in one request, which stalled about 10 s and then failed. It now sends batches of 150 in parallel. Deleting a deck uses a new shared hook, `useDeleteDeck`. The hook removes the deck from the cached list before the server answers and restores it with an error toast on failure. It refetches in the background afterwards. The server delete is untouched, so cards still return to storage. Watch for: the 1,000-row read cap that the report raises (confirmed, out of scope), and the mana-cost lookup still discards errors (likely). **Verdict**: APPROVED

## High-level view

The list fix is a one-constant change (page size 1000 to 150). The batches already ran in parallel through `Promise.all`. The report's timings are 10.5 s to 1.2 s per request, measured against the hosted DB from local dev.

Delete is optimistic. The hook cancels in-flight list fetches so a stale response cannot bring the deck back, removes the deck from the cache, and restores a snapshot on error. `DeckTile` and `DeleteDeckButton` both use the hook. The deck page keeps its "Deleting..." state and navigates home only after the server confirms.

The scope held: no migrations, nothing under `src/lib/connector`, and no other behaviour changes. The tile's success toast text now has quotes, which the report flags as a decision.

<details>
<summary>Issues (3)</summary>

1. **Mana-cost errors still swallowed** (likely) — `fetchManaCosts` uses `data ?? []` and ignores batch errors, so a failed batch silently drops colour pips. The report notes only 12 of 20 decks returned pip data after the fix. Not new in this diff, but worth a follow-up task to log or surface failures.
2. **1,000-row read cap** (confirmed, out of scope) — card counts and pips on some tiles may be too low. Needs paged reads. The owner should decide whether this becomes its own task.
3. **Stale-closure rollback on overlapping deletes** (possible) — rollback restores the whole list snapshot taken at that delete's start. Two quick deletes where the first fails could briefly restore the second deck until the background refetch corrects it. A refetch always runs afterwards, so the impact is small.

</details>

<details>
<summary>Details</summary>

## Evidence against the task

Timings are recorded before and after for list load and for click-to-gone, with a simulated 1 s server delete. A simulated failure shows the tile returning with the toast. `page.test.tsx` has three new tests: removed before the server answers, restored in original position with an error naming the deck and the reason, and an in-flight list fetch not resurrecting the deck. The report says the first two fail with the `DeckTile` change reverted. The route test checks that batches are at most 150 and sum to the input. The check result is 1 failure (TIDY-01), typecheck shows only the 4 TIDY-02 errors, and the 4 lint errors are in untouched files and identical on main. I did not re-run the suites, as instructed. The report follows the AGENTS.md format.

## Optimistic delete lifecycle

`onMutate` awaits `cancelQueries` before reading and writing the cache, which closes the race with a refetch already in flight. The third test covers this. The failure toast text explains that the deck is back in the list. `onSettled` invalidates the list, so the cache converges with the server. The "Delete" button no longer shows "Deleting..." on the tile, which is fine because the tile disappears at once.

## Unused delete paths

The Draft deck tile has the same slow pattern but is unreachable in the app, so leaving it alone fits the scope.

</details>

<details>
<summary>File map</summary>

- `src/app/api/decks/route.ts` — page size 150
- `src/app/api/decks/route.test.ts` — batch size test
- `src/hooks/useDeleteDeck.ts` — new optimistic delete hook
- `src/components/DeckTile.tsx` — uses the hook and closes the dialog at once
- `src/components/DeleteDeckButton.tsx` — uses the hook and navigates on success
- `src/app/page.test.tsx` — three delete tests
- `docs/oracle/reports/2026-11-17-developer-deck-list-and-delete-speed.md` — report

Full diff: `git diff d14e9b0...HEAD` in the fix-deck-speed worktree.

</details>
