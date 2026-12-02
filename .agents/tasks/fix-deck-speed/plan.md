# Implementation Plan: fix-deck-speed

Worktree (all edits go here, absolute paths only): `/Users/bradknewstubb/Developer/Personal/oracle_app-worktrees/fix-deck-speed` (branch `fix-deck-speed`, at `d14e9b0`, same as main).
Do not touch `src/lib/connector` (CC-15 owns it). No migration is planned. See "BLOCKED conditions" at the end.

## Baseline (measured 2026-11-17, read-only)

Method: the owner's already-running dev server on :3000 (main code, hosted database, local auto-login). I timed `fetch('/api/decks')` and read-only REST selects from the signed-in browser page (same signed-in path as the CC-18 live check; anon key plus the owner's own session, so row-level security applied). Nothing was written. The one DELETE call used a deck id that does not exist (`99999999`), so it returned 404 without changing anything. There is no local database in this repo (no Docker, no local Supabase), so "local" means local Next dev server talking to the hosted database. Absolute numbers are inflated by dev mode and the owner's network. Compare before and after on the same setup.

| Measurement | Result |
|---|---|
| `GET /api/decks` (20 decks, 8.7 KB response), 6 runs | 18.8 s (first, cold), then 10.7, 11.4, 10.9, 10.8, 11.4 s. Steady about 11 s, very consistent |
| `DELETE /api/decks/<missing id>` (auth + one select, 404) | 0.99 s |
| `GET /api/decks/<missing id>` | 0.75 s |
| Individual REST selects the list endpoint makes, from the browser | decks 0.2 to 0.7 s; all deck_cards 0.47 s (100 KB); count of deck_cards 0.33 s; user_copies count 0.25 s; brew_sessions 0.28 s; ref_cards by 676 names 0.83 s; unresolved-name lookups 0.3 s each |
| Data size | 1,783 `deck_cards` rows; 676 distinct card names; 3 unresolved slots; `import_sleeve_claims` has 0 rows (0 unsettled) |
| Delete to disappear | Cannot be measured against real data without deleting a real deck. Derived from the code path: DELETE call (at least about 1 s overhead plus the database function) followed by a full refetch of the list (about 11 s). The tile only leaves after that refetch returns. Step 7 measures it in a browser with the network mocked to these numbers |

## Causes

1. **Slow list.** `src/app/api/decks/route.ts` `GET` does one parallel batch of 6 queries, then a second batch (unresolved statuses + mana costs). Every query measured from the browser is under 1 s, so the sum of the visible work is about 2 to 3 s, yet the endpoint takes about 11 s. The roughly 8 s that is unexplained matches the one query I could not time with the signed-in path: the `get_deck_conflict_counts` database function (source `supabase/migrations/20260927120000_import_reconciliation_slot_states.sql`; it is callable by the server key only, so the signed-in path gets 403). It only feeds the small amber "unresolved import conflicts" badge on a tile, and the owner has no unsettled import claims, so it currently returns nothing useful. It has a documented history of timeouts (the 2026-09-28 note in that migration). Step 1 confirms this with server-side timing before any fix is written. Secondary finding (not fixed here, see Open questions): the endpoint reads `deck_cards` without paging, and the database returns at most 1,000 of the 1,783 rows, so counts and completeness for some decks are computed from partial data.
2. **Delete lingers.** `src/components/DeckTile.tsx` `deleteMutation.onSuccess` only calls `invalidateQueries(['decks'])`, then toasts. The tile is removed from the screen only when that invalidation's refetch (the same ~11 s endpoint) finishes. The toast appears as soon as the DELETE call returns, so the deck sits in the list for the length of the refetch. Same pattern in `src/components/DeleteDeckButton.tsx` (deck page, then `router.push('/')` onto a stale list) and `src/components/DraftDeckTile.tsx` (not rendered anywhere in the app today).

## Chosen approach for the open point (delete without changing what it does to cards)

Optimistic removal in the browser only. The server call, the `delete_deck_with_release` database function, and the "cards return to storage" behaviour are untouched.

- On confirm: cancel any in-flight list fetch, remember the current list, remove that deck from the cached list at once, close the dialog.
- On success: show the "Deleted" toast, then refresh the list in the background (the deck is already gone, so nothing flickers).
- On failure: put the remembered list back (the deck reappears in its old position), show an error toast that names the deck and says it is back (for example: `Couldn't delete "TEST A". It's back in your list. <server reason>`), then refresh the list in the background.
- Why not wait for the server before removing: that is the current behaviour the owner dislikes. Why not drop the refetch entirely: the background refresh keeps the list honest if another tab or Claude changed decks, and costs the user nothing once the list endpoint is fast.

## Steps

- [ ] 1. **Set up the worktree and confirm cause #1 with server timing (no app code edited, temp files outside the repo).**
      In the worktree run `npm ci`. Copy `/Users/bradknewstubb/Developer/Personal/oracle_app/.env.local` to the worktree as `.env.local` (git-ignored by `.env*.local`; delete at the end, confirm `git status` shows no env file). Create a temporary preload file OUTSIDE the repo (for example `/tmp/fetch-timing.cjs`) that wraps `globalThis.fetch` and prints `METHOD host/path (first 80 chars) ms` per call. Start `NODE_OPTIONS="--require /tmp/fetch-timing.cjs" npx next dev -p 3100` from the worktree (port 3000 is the owner's running server; never restart it). Open `http://localhost:3100/` with Playwright (auto-login is configured), then time `fetch('/api/decks')` 5 times from the page. Record per-call database timings, especially the `rpc/get_deck_conflict_counts` call, and the total.
      Decision rule: if the RPC accounts for most of the time, go to step 2 as written. If some other single call dominates, do not guess: write the numbers into the report, set Status PARTIAL for the list problem, and still do steps 3 to 8 (delete fix). Delete the temp files afterwards.
      Files: none in repo. Verify: the recorded per-call table exists in the report draft and the server and browser totals agree to within about 1 s.

- [ ] 2. **Stop running the slow conflict-count function when it cannot return anything (no migration).**
      In `src/app/api/decks/route.ts` `GET`, replace the unconditional `supabase.rpc('get_deck_conflict_counts', ...)` entry (item 6 of the first `Promise.all`) with a cheap check: select a head-only exact count from `import_sleeve_claims` where `user_id = userId` and `settled_at is null` (same condition the function uses). Only when the count is above 0 call the RPC. When the count is 0 or the check errors, use the same empty result the code already falls back to (`conflictCountsMap` empty, every `conflictCount` 0). Behaviour for any user who does have unsettled claims is unchanged. The check runs first, then the RPC conditionally, but both stay inside the existing parallel batch by chaining the RPC off the count inside one async function so the other 5 queries are not delayed.
      Files: `src/app/api/decks/route.ts`, `src/app/api/decks/route.test.ts` (the mock needs an `import_sleeve_claims` table branch returning a count, and tests: 0 unsettled claims means `rpc` is never called and every deck has `conflictCount` 0; 2 unsettled claims means `rpc` is called and its counts appear on decks; count error means no RPC call and a 200 response).
      Verify: `npx vitest run src/app/api/decks/route.test.ts` passes. Then re-run the step 1 timing on :3100: `GET /api/decks` should drop from about 11 s to about 2 to 3 s. If it does not, stop and report the numbers (see BLOCKED conditions).

- [ ] 3. **Create the shared delete hook `useDeleteDeck`.**
      New file `src/hooks/useDeleteDeck.ts` (hooks live in `src/hooks/`, query keys from `deckKeys.all` in `src/hooks/useDeckQueryKeys.ts`). It wraps `useMutation` with `mutationFn` = the existing `fetch(/api/decks/${id}, { method: 'DELETE' })` plus error parsing (use the safer `res.json().catch(() => ({}))` form from `DraftDeckTile`), and these options (hook-level, so they still run if the tile unmounts, which it will):
      `onMutate`: `await queryClient.cancelQueries({ queryKey: deckKeys.all, exact: true })`; read the previous list with `getQueryData`; `setQueryData` to the same shape with that deck filtered out (shape `{ decks, folders, hasCollection }`; do nothing if there is no cached list); return `{ previous }`.
      `onError`: `setQueryData(deckKeys.all, context.previous)` when present; `toast.error` with the message described above (deck name, "It's back in your list", server reason).
      `onSuccess`: `toast.success('Deleted "<name>"')`. Callers can pass extra callbacks to `mutate` (for example navigation) but must not rely on them for the toast.
      `onSettled`: `queryClient.invalidateQueries({ queryKey: deckKeys.all })`.
      Signature: `useDeleteDeck({ id, name })` returning the mutation object.
      Files: `src/hooks/useDeleteDeck.ts`. Verify: `npx tsc --noEmit` has no new errors (TIDY-02 errors in the picklist test file remain).

- [ ] 4. **Use the hook in the deck tile.**
      In `src/components/DeckTile.tsx` replace the local `deleteMutation` (lines about 159 to 174) with `useDeleteDeck({ id, name })`, and in the dialog's Delete button handler call `mutate()` then `setDeleteDialogOpen(false)` immediately (do not wait for completion). Keep the dialog text, the "Deleting..." label is no longer needed because the dialog closes at once; remove the `isPending` disabling that is now dead, keeping the Cancel button. Do not touch the folder-move mutation. Leave `DraftDeckTile.tsx` as is (not rendered anywhere in the app; out of scope), and mention it in the report.
      Files: `src/components/DeckTile.tsx`. Verify: `npx vitest run src/components/DeckTile.test.tsx` still passes.

- [ ] 5. **Use the hook in the deck page delete button.**
      In `src/components/DeleteDeckButton.tsx` replace its `deleteMutation` with `useDeleteDeck`, keeping its existing flow: the dialog stays open showing "Deleting..." until the server answers, then `setOpen(false)` and `router.push('/')` through `mutate(undefined, { onSuccess })`. Effect: the list the user lands on no longer contains the deleted deck and is not stale. No change to what the user sees on this page while deleting.
      Files: `src/components/DeleteDeckButton.tsx`. Verify: `npx tsc --noEmit` shows no new errors.

- [ ] 6. **Tests for removal and restore.**
      Add to `src/app/page.test.tsx` a `describe('deleting a deck')` using the file's existing `createWrapper`, `mockDecks`, `makeDecks` helpers, `vi.mock('sonner')` for `toast`, and a mocked `fetch` whose DELETE returns a promise the test resolves or rejects by hand. Cases: (a) after clicking Delete deck in the context menu and confirming, the deck's tile disappears before the DELETE promise resolves and without waiting for any second `/api/decks` GET; the toast shows after it resolves; (b) DELETE returns `{ ok: false, json: { error: 'boom' } }`: the tile is back in its original position and `toast.error` was called with a message that contains the deck name and "boom"; (c) a list fetch that was in flight when delete was clicked does not bring the deck back after a successful delete. Open the context menu with `fireEvent.contextMenu` on the tile (see `DeckTile.tsx` `handleContextMenu`).
      Files: `src/app/page.test.tsx`. Verify: `npx vitest run src/app/page.test.tsx` passes, and temporarily reverting step 4 makes case (a) fail (confirms the test is real).

- [ ] 7. **After measurements.**
      Re-run on :3100 (worktree code): `GET /api/decks` 5 times (target well under the baseline; report the numbers). For delete-to-disappear, in Playwright against :3100 intercept with `page.route` (do not call the real DELETE): make `DELETE /api/decks/<id>` answer after 1,000 ms with success and `GET /api/decks` answer after the measured post-fix list time, then measure the time from clicking Delete to the tile being gone. Do the same on the main code on :3000 only if it can be done with the same interception (it can: interception is client-side) to get the before number using the baseline 11 s list delay. Report before and after as a small table. Also run the failure case once with the DELETE intercepted to return 500 and confirm the tile returns with an error toast. Never click a real delete on real decks.
      Files: none in repo (temporary scripts outside the repo or deleted afterwards). Verify: numbers recorded in the report; the temp files are deleted; `git status` clean except intended files.

- [ ] 8. **Full check and report.**
      Run `npm run check` in the worktree. Expected: the only failures are the known TIDY-01 (one connector test about the get_deck "estimate" wording) and TIDY-02 (four type errors in the Add to Picklist test file). Anything else is a new failure and must be fixed. Remove `.env.local` from the worktree and stop the :3100 dev server. Write the report `docs/oracle/reports/<YYYY-MM-DD>-developer-fix-deck-speed.md` in the AGENTS.md report format (summary for the owner in plain language, before and after timings, changed files, assumptions, open questions below, verification commands). Commit locally on branch `fix-deck-speed`; do not push.
      Files: `docs/oracle/reports/<date>-developer-fix-deck-speed.md`. Verify: `npm run check` output shows no failures beyond TIDY-01 and TIDY-02.

## BLOCKED conditions (stop and report BLOCKED, never apply anything to the live database)

- If step 1 or step 2 shows the conflict-count function is slow even for a user who has unsettled claims, or that a database index or a rewritten function is the only way to get the list under a few seconds, that needs a migration. Stop, write the numbers and a draft proposal in the report, and wait for owner approval. For the owner's current data (0 unsettled claims) the plan needs no migration.
- No migration is needed for the delete fix.

## Open questions for the owner (put in the report, do not act on them)

- The deck list reads only the first 1,000 of 1,783 card rows because of the database's row cap, so card counts and "cards you still need" figures on some tiles may be too low. Fixing it means reading in pages (a few more requests) or a database function. Want it handled as its own task?
- `DraftDeckTile` has the same slow-delete pattern but is not shown anywhere today; left alone.

## Digest

Verified in the worktree (read-only) and in main:

| File | Block to change | Covering test |
|---|---|---|
| `src/app/api/decks/route.ts` | `export async function GET()`, first `Promise.all` item 6 (`supabase.rpc('get_deck_conflict_counts', { p_user_id: userId })`), and the `conflictCountsMap` fill near "BUILD RESPONSE" | `src/app/api/decks/route.test.ts` (mocks `@/lib/supabase` `createAdminClient` with per-table chains; has an `rpc` mock returning `h.conflictCounts`; needs a new `import_sleeve_claims` branch) |
| `src/hooks/useDeckQueryKeys.ts` | read only: `deckKeys.all = ['decks']` | n/a |
| `src/hooks/useDeckQueryKeys.ts` neighbours | new file `src/hooks/useDeleteDeck.ts` | `src/app/page.test.tsx` new describe |
| `src/components/DeckTile.tsx` | `const deleteMutation = useMutation({...})` (about lines 159 to 174) and the dialog Delete button `onClick={() => deleteMutation.mutate()}` (about line 448), `deleteDialogOpen` state | `src/components/DeckTile.test.tsx`, `src/app/page.test.tsx` |
| `src/components/DeleteDeckButton.tsx` | `deleteMutation` (lines 28 to 48) | tsc plus manual step 7 |
| `src/app/page.tsx` | read only: `useQuery` key `['decks']`, `staleTime` 5 min, `/api/decks` fetch | `src/app/page.test.tsx` |
| `src/components/DraftDeckTile.tsx` | not changed (only used in its own test) | `src/components/DraftDeckTile.test.tsx` |

Build and test commands (from `package.json`): `npm run check` = `npm test && npm run typecheck && npm run lint`; single files: `npx vitest run <file>`; types: `npx tsc --noEmit`. The worktree has no `node_modules` yet (step 1 runs `npm ci`). In the main folder, `npx vitest run` also picks up `.worktrees/` copies and fails them; from the fix-deck-speed worktree this does not occur. In the main checkout with `--exclude '.worktrees/**'`, `src/components/DeckTile.test.tsx`, `src/app/page.test.tsx` and `src/components/DraftDeckTile.test.tsx` pass today (39 tests). `npm run check` was not run for baseline because the worktree has no dependencies installed; known failures are TIDY-01 and TIDY-02 per `docs/oracle/status.md`.

Delete behaviour reference: `src/app/api/decks/[id]/route.ts` `DELETE` does a `decks` select then `rpc('delete_deck_with_release')` (releases copies to the default storage location, deletes `deck_cards`, then the deck). This is unchanged.
