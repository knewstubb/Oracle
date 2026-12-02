# Implementation Plan: card details modal, slice 2 (collection context)

Worktree: `/Users/bradknewstubb/Developer/Personal/oracle_app/.worktrees/card-details-slice-2` (base b69ef65). All paths below are relative to it.
Stops after slice 2. No migration. No change to stored data shape. Not restructured into FEATs: the server loader, the shell split and the collection tabs depend on each other and are built in order (one pass of the existing implement-and-review loop).

Commands (from package.json): `npx vitest run <path>`, `npm test` (= `vitest --run`), `npm run typecheck`, `npm run lint`.
Known failures on the base: ImportIntentFlow "built: checks the collection…" (1 test), 4 `AddToPicklist.test.tsx` type errors, 1 `PicklistV2.tsx` lint error. Anything else red is new.

## A. Contradictions between the spec and the codebase (slice 2)

1. **Slice 1 is deck-only.** `CardDetails.tsx` takes `deckId`/`cardId`, `useCardDetailsData` calls `/api/decks/[id]/cards/[cardId]/details`, and `loadCardDetails` starts from a deck slot. The collection has no deck slot, only an `oracle_id`. Needs a collection loader and route plus a shell split (step 2 to 4). `type Context = 'deck'` and `lastTab.deck` already anticipate this.
2. **No route writes a copy's condition.** Condition is only written by imports. [Confirmed: grep of `src/app/api`; only `import-*` libs touch `user_copies.condition`.] The spec says "Condition and storage save on change". A new small write route is unavoidable (step 3). It writes an existing column only (no stored-data change). FLAG for the owner.
3. **Stored condition words are not the spec's words.** The database holds `near_mint / lightly_played / moderately_played / heavily_played / damaged` [Confirmed: `src/lib/import-copies.ts` `IMPORT_CONDITIONS`]. The spec shows NM, LP, MP, HP, DMG. Slice 1's deck Copies tab prints the raw stored value (`c.condition ?? '–'` in `CopiesTab.tsx`), so a real deck would show "near_mint". Fix: one two-way map in `labels.ts`, used by the new Copies tab and by the deck Copies tab (display only). The deck tests use fixture values 'LP'/'NM', which the map passes through unchanged. FLAG (touches the deck window's display of one cell, no behaviour).
4. **The old panel calls two routes with the wrong field names, so those actions fail today.** [Confirmed: `InstanceDetailPanel.tsx` vs routes.]
   - Unassign sends `{ physicalCopyId }`; `/api/collection/instances/unassign` reads only `copyId` and answers 400.
   - Replace-with-original sends `proxyPhysicalCopyId` / `originalPhysicalCopyId`; `/api/allocation/replace-with-original` reads `proxyCopyId` / `originalCopyId` and answers 400 ("originalCopyId is required").
   The new window must send the names the routes read. FLAG: "Unassign" and "Replace with original" were broken in the old panel; they will work in the new window.
5. **Old "Decks waiting for it" data hides the case the spec wants.** `GET /api/collection/instances/[oracleId]` returns `shortDecks` only when `shortfall > 0` (demand minus owned originals). A deck that plans the card while an Open copy exists has shortfall 0, so the spec's "Sleeve free copy" row would never appear. The new loader reads planned-but-unsleeved slots directly (`deck_cards.copy_id is null`, matched on card name, countable slots only via `isCountableCard`), not through `shortfall`. The old route stays for callers of `/ids` and for the rollup; only its `instances` read is no longer used by the UI.
6. **"Add a copy" has no existing write path.** Collection copies are created only by the import flows (bulk) and `POST /api/collection/instances/add-proxy` (a Proxy). No route adds one original copy of one card. Per the brief: **hide "Add a copy"** (header and Printings row action), say so in the report. Nothing invented.
7. **"Add to a deck" does have one.** `GET /api/allocation/valid-decks?cardName=` (decks whose colours fit) plus `POST /api/decks/[id]/cards` with `{ cardName }` (adds a Planned slot, takes no copy; the same path `GapDetail.tsx` uses). `DeckPickerPopover` is the existing picker. Reuse all three; no new route.
8. **"Stored in" cannot be changed for a copy that is in a deck.** `PATCH /api/collection/assign-location` (RPC `move_copy_to_storage`) refuses with 409 `copy_already_assigned`. `StorageLocationSelect` already shows the deck name instead of the select for in-deck copies. The spec's screenshot shows a select on every row, including a Proxy in The Fairmaker. Plan: select for Open copies; for in-deck copies show the stored place as plain text with a hint "Release it to change where it is stored". FLAG.
9. **Condition for Proxies.** Imports store `condition = null` for proxies [Confirmed: `import-copies.ts` line ~314, `type === 'original' ? heldCondition : null`]. Matches the screenshot ("–"). Proxy rows show "–", no select.
10. **Wording.** The app today says "Unassign" (panel kebab, toast, route name), not "Release", and `docs/oracle/specs/vocabulary.md` has no "release" entry; `Release` appears in no UI. The brief says use Release only if the app uses it today. So the menu keeps **Unassign** (spec wording), held in `labels.ts` as one string. FLAG with a one-line switch. Old buttons "Claim" and "Reassign" contradict the convention ("Sleeve"/"Reassign" are both convention verbs, "Claim" is not): the new window uses "Sleeve free copy" (spec) and "Move to a deck" in the menu (spec wording; "Reassign" stays the convention name for the action).
11. **The spec's right-column data lives in two places today.** Collection value, Cheapest and "You own N": the rollup row has `ownedCount` and `proxyCount`; value is computed in `/api/collection/value` (excludes Proxies: "total owned (non-proxy) copies"). The screenshot's $7.80 sums all three copies including the Proxy (4.80 + 0.90 + 2.10). Plan follows the app's existing rule (originals only, unknown price counts as unknown, shown "—" when no original has a price) and **FLAG** the difference from the sample. "You own N" counts every copy that is not Missing, Proxies included (sample says 3 with one Proxy); Cheapest = lowest `price_usd` across the card's printings.
12. **Layout contradiction.** Today the Collection (Allocation) page keeps a permanent 560px right pane ("Select a card to view details") and a full-screen push on a phone [Confirmed: `CollectionRollupTab.tsx`]. A modal replaces both, so the list becomes full width. FLAG: layout change on that page. `RollupListPane`'s `isPanelOpen` prop is destructured but unused; pass `false` and leave it.
13. **The bulk action bar sits behind the window.** The window is a modal with a backdrop; `BulkActionBar` is fixed to the bottom of the page behind it. Ticking boxes in the Copies tab updates the selection immediately (the Copies tab footer shows "N selected"), and the bar is usable after the window closes. Same selection state, same bar, same actions; only the reachability while the window is open differs. FLAG.
14. **Spec names Tags as owner-editable.** Superseded by slice 1 decisions (Tags read-only, 40 curated). Reuse slice 1 `TagsSection` unchanged. No "+ Add tag".
15. **Entry point.** The spec lists only the deck entry points; the collection entry is the rollup row click in `CollectionRollupTab.tsx` (page `src/app/allocation/page.tsx`). `CollectionRollupTab` is also rendered in `src/components/manabox-import/ImportModalLayout.test.tsx` only as a test reference; check it still passes.
16. **No `InstanceDetailPanel` test exists.** The brief says delete the file "and test"; there is only the file. Doc comments in `DeckPickerPopover.tsx` and `api/allocation/valid-decks/route.ts` mention it (comment text only; update the wording).

## B. InstanceDetailPanel carry-over table

Every behaviour of the old panel (`src/components/collection/InstanceDetailPanel.tsx`, 1017 lines) and its new home.

| # | Old behaviour | New home |
|---|---|---|
| 1 | Header with card name and close ("Close detail panel") | Window header: name, mana cost, close ("Close card details") |
| 2 | Load `/api/collection/instances/[oracleId]` (loading skeleton, error text, "No instances found") | New `GET .../instances/[oracleId]/details`; shell loading skeleton, error + Try again; Copies empty state "You don't own a copy of this card (Unowned)." |
| 3 | Sections "In decks" / "In storage" | One table; "Assigned to" column (deck link or hollow swatch "Unassigned") |
| 4 | Per-copy checkbox via `isInstanceSelected` / `onToggleInstance`, label "Select <set>" | Copies tab checkbox column, same two props passed from `CollectionRollupTab`; plus select-all in the header (built on `onToggleInstance`) |
| 5 | Thumbnail with hover preview (`showCardPreview`) | Hover/focus on a Copies row swaps the rail image to that copy's printing (same 150 ms preview used by Printings); the old floating preview is not carried (rail replaces it) |
| 6 | Assigned deck name linking to `/decks/[id]` | Assigned to cell keeps the link |
| 7 | Storage place via `StorageLocationSelect` (only when not in a deck) | "Stored in" select (Open copies); read-only text for in-deck copies (flag 8) |
| 8 | Set name + collector number, Proxy badge, Foil badge | Printing cell "Set A · #045 · foil / · proxy" (`setLabel`, `finishSuffix`) and `CopySwatch` |
| 9 | Condition (loaded, never shown or editable) | Condition select NM/LP/MP/HP/DMG, saves on change (new route) |
| 10 | Reassign via `DeckPickerPopover` + `validDecks`, `POST /api/allocation/reassign-to-deck` | Row menu "Move to a deck" (in-deck copies). Lists decks that have a Planned slot for this card (the same list as "Decks waiting for it"), so it no longer hits the route's 404 "no open slot". Flag: list is narrower than the old colour-fit list; "Add to a deck" in the header covers decks with no slot |
| 11 | Replace with original: LocationPickerModal, picks the first free Original, `POST /api/allocation/replace-with-original` | "Replace with original" button on in-deck Proxies; same `LocationPickerModal`; fixed field names; no Open original gives an inline message |
| 12 | Kebab: Unassign (LocationPickerModal, then `POST .../unassign`, then `PATCH assign-location`, soft-fail toast) | Row menu "Unassign"; same two calls and same picker; fixed `copyId`; inline Playable warning first |
| 13 | Kebab: Delete with inline "Delete this copy permanently?" Confirm/Cancel, `POST .../instances/delete` | Row menu "Delete", same confirmation (inline in the row), same route; adds the Playable warning when the copy is in a Playable deck |
| 14 | Kebab: Add proxy (card-level, `POST .../instances/add-proxy {oracleId}`, toast "Proxy added") | Copies tab toolbar button "Add a proxy" (same route and body). Not in the spec; kept so nothing is lost, since "Add a copy" cannot be built. FLAG |
| 15 | Short rows: deck link, "No card" | "Decks waiting for it": deck name (link), "Planned, not sleeved" |
| 16 | Short row "Claim" dropdown: copies sitting in other decks, `POST /api/allocation/assign` | Not carried as a button (spec has only Sleeve free copy / Add proxy). Same result is reachable from the deck's own window ("Move here", slice 1) and from the Copies menu "Move to a deck". FLAG |
| 17 | Short row kebab "Add proxy": picker of free printed proxies (`GET .../free-proxies`), then `POST /api/allocation/assign` | "Add proxy" button when no Open copy exists: if an Open Proxy exists it is sleeved with `POST /api/allocation/assign-free-copy`; otherwise `POST /api/allocation/add-proxy {deckCardsId}` makes and sleeves one. FLAG: the picker of printed proxies is replaced by "use an Open proxy first, else make one" (an Open Proxy counts as an Open copy, as in slice 1) |
| 18 | `ConfirmationModal` "Sleeve from built deck?" (`claim-from-deck`) | Dead in the old code (`confirmReassign` is never set). Not carried; noted |
| 19 | `deckStatusColour/Label` pill on claim options | Deck state word (Playable / Assembling / Brewing) in the "Assigned to" cell via `deckStateLabel` |
| 20 | Query invalidations `['instances', oracleId]`, `['collection']`, `['storage']`, picklist and deck card-status keys | Same invalidations in one `useRefreshCollectionDetails` helper, plus the new `['collection-card-details', oracleId]` key |
| 21 | Escape closes the panel (host listener) | Dialog handles Escape; host listener removed |
| 22 | Mobile full-screen overlay with back arrow | Slice 1's full-screen sheet below `sm` |
| 23 | Toasts (unassigned, deleted, replaced, reassigned, assigned) | Kept, with the convention words |

Nothing is dropped silently. Items marked FLAG go in the report's "Flags for the owner". Items 5, 14, 16, 17 are deliberate differences.

## C. Ordered build steps

- [ ] 1. **Labels and condition map.** Add to `src/lib/card-details/labels.ts`: collection words (`youOwn`, `whereYourCopiesAre`, `decksWaiting`, `plannedNotSleeved`, `sleeveFreeCopy: 'Sleeve free copy'`, `addProxy`, `addToDeck: 'Add to a deck'`, `unassign: 'Unassign'`, `moveToDeck`, `deleteCopy`, `replaceWithOriginal`, `copiesFootnote`, empty lines) and `CONDITION_OPTIONS` with `conditionLabel(stored)` / `conditionStored(label)` (near_mint↔NM, lightly_played↔LP, moderately_played↔MP, heavily_played↔HP, damaged↔DMG; any other stored value is shown as is and kept). Use `conditionLabel` in the deck `CopiesTab.tsx` condition cell.
  Files: `src/lib/card-details/labels.ts`, `src/lib/card-details/labels.test.ts` (new), `src/components/card-details/CopiesTab.tsx`.
  Verify: `npx vitest run src/lib/card-details src/components/card-details` passes (deck tests unchanged).

- [ ] 2. **Collection loader (read only).** New `src/lib/card-details/load-collection.ts`: `loadCollectionCardDetails(supabase, userId, oracleId)` returning `CollectionCardDetails` = `{ oracleId, cardName, facts, tags, printings, copies, waitingDecks, rulings, commanderLegality, ownedCount, collectionValue, cheapest }`. Reuse (export from `load.ts`, no behaviour change): `loadFacts`, `deckInfos`, `fail`; reuse `shapePrintings` (slotScryfallId null), `getCardTags`, `ref_rulings` read, `resolveOracleId` not needed (oracle id is given). Card name from `user_cards` (`oracle_id`, `user_id`; if the user has no row, fall back to `ref_printings.name`). Copies: all `user_copies` of every `user_cards` row with that oracle_id (any printing), with `location_id` + name, deck assignment + deck name + deck state (`deckInfos`), price from the copy's printing and finish. New pure shaper `src/lib/card-details/collection-copies.ts` giving per copy `{ copyId, isProxy, finish, condition, printingId, printing, priceUsd, storage: { id, name }, assigned: { deckId, deckName, deckState } | null, missing, state: 'open'|'in_deck'|'proxy'|'missing' }`. `waitingDecks`: `deck_cards` of the user with `card_name` = card name (and the front-face match used in `load.ts`), `copy_id is null`, countable slots only, with deck name and deck state; each carries `deckCardsId`. `ownedCount` = non-Missing copies; `collectionValue` = sum of known prices of non-Proxy, non-Missing copies, null when none priced; `cheapest` = min `price_usd` over printings. Any failed lookup throws. Route `src/app/api/collection/instances/[oracleId]/details/route.ts` (auth like the deck details route; an oracle id the user has no copies of still answers 200 with empty copies so Printings and Rulings work).
  Files: `src/lib/card-details/load.ts` (export only), `load-collection.ts`, `collection-copies.ts`, route, tests below.
  Verify: `npx vitest run src/lib/card-details src/app/api/collection/instances` passes.

- [ ] 3. **Condition write route.** New `PATCH /api/collection/instances/condition` body `{ copyId, condition }`. Rejects unless `condition` is one of the five stored values (400), requires auth, updates `user_copies` where `id = copyId and user_id = auth user` (404 when no row, 409 when the copy is a Proxy or Missing), returns `{ copyId, condition }`. No RPC, no migration, existing column. Pattern: `instances/unassign/route.ts`.
  Files: `src/app/api/collection/instances/condition/route.ts`, `route.test.ts`.
  Verify: `npx vitest run src/app/api/collection/instances/condition` passes.

- [ ] 4. **Split the shell, keep the deck window identical.** Extract the context-neutral frame from `CardDetails.tsx` (dialog, grid, rail image + badge slot + key/values slot, header with name, mana cost, subline, actions slot, close, tablist with arrow keys, tabpanel, loading/error, tab memory per context) into `CardDetailsShell.tsx`. `CardDetails.tsx` becomes the deck adapter that passes its rail, actions and panels in. Add `'collection'` to `Context` and `lastTab.collection` (and reset in `resetCardDetailsTabMemory`). Also make the SaveStatus error text overridable: `SaveStatus` gets optional `errorText` (default unchanged so `StrategyWindow` is untouched), and `StorageLocationSelect` gets optional `onSaveStart`, `onSaved`, `onSaveError(retry)` callbacks (additive; existing callers and its test unchanged). Move the shared left column (oracle text, stats, `TagsSection`) out of `OverviewTab.tsx` into `OverviewFacts.tsx` and use it from both Overview tabs; the deck Overview output must not change.
  Files: `CardDetailsShell.tsx` (new), `CardDetails.tsx`, `OverviewFacts.tsx` (new), `OverviewTab.tsx`, `src/components/SaveStatus.tsx`, `src/components/collection/StorageLocationSelect.tsx`.
  Verify: `npx vitest run src/components/card-details src/components/SaveStatus.test.tsx src/components/collection/StorageLocationSelect.test.tsx src/components/deck-strategy` — all deck-context tests pass with no edits to their expectations.

- [ ] 5. **Collection window.** New `CollectionCardDetails.tsx` (provider-less; props `oracleId`, `cardName`, `isInstanceSelected`, `onToggleInstance`, `onClose`) on the shell, with `useCollectionCardDetailsData` (query key `['collection-card-details', oracleId]`) and a refresh helper that also invalidates `['collection']`, `['instances', oracleId]`, `['storage']`.
  - Rail: image (previews from Printings and Copies rows), pill "You own N" (CardSlotBadge-style outline pill; "You don't own it" when 0), key/values Collection value, Cheapest, Commander.
  - Header actions: "Add to a deck" (`DeckPickerPopover` + `valid-decks` + `POST /api/decks/[id]/cards {cardName}`, toast, invalidate deck keys with `createDeckInvalidators` and the window query), then close. "Add a copy" hidden (flag 6).
  - Tabs: Overview | Printings (count) | Copies (count) | Rulings (count). Copies shown always in the collection context (it is the home of the old panel, even at 0 owned, with the Unowned line).
  - Files: `CollectionCardDetails.tsx`, `useCollectionCardDetailsData.ts`, `CollectionOverviewTab.tsx`, `CollectionPrintingsTab.tsx`, `CollectionCopiesTab.tsx`; reuse `RulingsTab`.
  - Verify: `npm run typecheck` shows only the 4 known errors.

- [ ] 6. **Overview (collection).** `CollectionOverviewTab.tsx`: left column `OverviewFacts`; right column two panels. "Where your copies are": each copy as `CopySwatch` (solid Original, hollow Open, hatched Proxy, grey in another deck is not needed here because every deck copy belongs to the owner: use solid for an Original in a deck as in the screenshot), location (deck name or storage place), state + condition ("Sleeved" is retired: write "In Auntie Ool · Playable · NM", "Open · LP", "Proxy"). "Decks waiting for it": per waiting deck name, "Planned, not sleeved", button "Sleeve free copy" when an Open copy exists (`POST /api/allocation/assign-free-copy {copyId, targetDeckId, cardName}` with the first Open Original, else the first Open Proxy), otherwise "Add proxy" (`POST /api/allocation/add-proxy {deckCardsId}`). Row-level busy and error text ("Couldn't sleeve that copy. Nothing was changed."), refresh after success. Empty states: "None of your copies yet." and "No deck is waiting for this card."
  Verify: tests in step 9.

- [ ] 7. **Printings (collection).** `CollectionPrintingsTab.tsx` reusing `PrintingsTab`'s filter and sort logic (extract the pure filter/sort into `printings.ts` helpers if copying would duplicate more than ~15 lines): no radio column, no slot note, footnote not shown, "You own" count, row hover preview. Row action "Add a copy" hidden (flag 6); the Action column is omitted rather than empty.
  Verify: tests in step 9.

- [ ] 8. **Copies (collection), replaces InstanceDetailPanel.** `CollectionCopiesTab.tsx`, columns checkbox (header select-all) | Printing | Condition | Stored in | Assigned to | Price | menu.
  - Checkbox: `isInstanceSelected(copyId)` / `onToggleInstance(copyId)`; select-all toggles only the rows whose state differs; footer "N selected" counts the host's selection for this card.
  - Condition: native select, five options plus the stored value if it is none of them; Proxies show "–". Save on change: row status shows Saving…, Saved, or "Couldn't save. Nothing was changed." with Try again; on error the select returns to the stored value. Writes through the new condition route.
  - Stored in: `StorageLocationSelect` for Open copies using the new callbacks for the same status line; plain text for in-deck copies (flag 8).
  - Assigned to: deck link + state word, or hollow swatch "Unassigned".
  - Price: `formatPrice(priceUsd)` or "–" (Proxies "–").
  - Menu (overflow, "More actions" aria-label): Move to a deck (Open copy: `assign-free-copy`; in-deck copy: `reassign-to-deck`, both `{copyId, targetDeckId, cardName}`), Unassign (in-deck only; `LocationPickerModal` then `POST .../unassign {copyId}` then `PATCH assign-location`, soft-fail message kept), Delete (inline confirmation, `POST .../delete {copyId}`). Moving, unassigning or deleting a copy that is in a Playable deck shows the inline `playableWarning(deck)` with Confirm and Cancel first (same pattern as slice 1's Move here). The menu is a real button + list with arrow keys and Escape, 44px targets under `sm`.
  - Proxy in a deck: button "Replace with original" (`LocationPickerModal`, then `POST /api/allocation/replace-with-original {proxyCopyId, originalCopyId, proxyStorageLocationId}`); no Open Original gives the inline line "No Open original copy to replace it with."
  - Toolbar: "Add a proxy" (`POST /api/collection/instances/add-proxy {oracleId}`; carries over old kebab item, flag 14).
  - Footnote: "Condition and storage save as you change them. More actions: move to a deck, unassign, delete."
  Verify: tests in step 9.

- [ ] 9. **Wire the Collection page and retire the panel.** In `CollectionRollupTab.tsx`: render `CollectionCardDetails` when `selectedOracleId` is set (props: `isInstanceSelected`, `handleToggleInstance` unchanged; `onClose` sets `selectedOracleId` null), grid becomes one column, remove the right pane placeholder, mobile overlay and Escape listener (and unused imports `ArrowLeft`, `OVERLAY_BACKDROP`, `useIsMobile` if nothing else uses them). Leave `BulkActionBar`, `useSelectionModel`, `handleCheckboxToggle`, `getTriState` as they are. Then, once `grep -rn InstanceDetailPanel src` shows only comments, delete `src/components/collection/InstanceDetailPanel.tsx` (no test exists) and reword the two comments in `DeckPickerPopover.tsx` and `api/allocation/valid-decks/route.ts`. Do not touch `docs/oracle/decisions.md` or `status.md`.
  Verify: `npx vitest run src/components/collection src/components/manabox-import` passes.

- [ ] 10. **Full check and report.** `npm test`, `npm run typecheck`, `npm run lint`: only the known failures. Browser check (Playwright, as slice 1's `docs/oracle/reports/evidence/card-details-modal/capture.mjs` with fixture data in a temporary page, removed afterwards): window 1080x600 on every tab, Copies and Overview scroll inside, 390 wide full screen, no console errors. No hosted write. Write `docs/oracle/reports/<date>-developer-card-details-modal-slice-2.md` in the AGENTS.md format with the contradictions above, the carry-over table, flags and "Removed vs kept". Final message starts with `Status: DONE|PARTIAL|BLOCKED`.

## D. Tests needed

- `labels.test.ts`: condition map both ways, unknown value passes through.
- `collection-copies.test.ts` (pure): state per copy (Open, in deck, Proxy, Missing), price by printing+finish, collection value excludes Proxies and Missing, null when nothing priced; every printing of the oracle id included.
- `load-collection` test with `fake-client.ts`: waiting decks listed even when shortfall is 0, non-countable slots skipped, failed lookup throws, user with no copies still returns printings and rulings.
- Route tests: details route (auth 401, empty 200, failure 500); condition route (401, bad value 400, other user's copy 404, Proxy 409, success writes only `condition`).
- `CollectionCardDetails.test.tsx` (pattern of `CardDetails.test.tsx`: mock `fetch`, QueryClientProvider):
  - rail pill "You own 3", value, cheapest, legality; "You don't own it" at 0.
  - Overview: copies list wording (no "Sleeved", no "Free"), waiting deck shows "Sleeve free copy" with an Open copy and "Add proxy" without, each calls its route with the right body; failure keeps the row and shows the message.
  - Printings: no radio, no "Add a copy" button anywhere, filters and sort.
  - Copies: condition change sends the condition route and shows Saved; failed save shows error + Try again and the select returns to the old value; storage change sends `PATCH assign-location` and shows the status; in-deck copy shows no storage select; Proxy shows "–" and "Replace with original"; no Open original shows the inline line; replace, unassign, delete, move send routes with `copyId` (regression for the two broken field names); Playable source shows the inline warning first and nothing is sent until Confirm; Cancel sends nothing; delete asks first.
  - Bulk selection: ticking a row calls `onToggleInstance(copyId)`, checked state from `isInstanceSelected`, select-all toggles only differing rows.
  - Header: "Add to a deck" lists `valid-decks` and posts `{cardName}` to `/api/decks/[id]/cards`; "Add a copy" is absent.
  - Keyboard: tabs by arrow keys, Escape closes, last tab remembered per context (collection separate from deck).
- `CollectionRollupTab.test.tsx` (extend, existing tests unchanged): clicking a row opens the window (`Close card details` present), ticking a copy in the Copies tab shows the `BulkActionBar` with the right ids, the bar's existing actions still call `bulk-assign` / delete with those ids, closing keeps the selection.
- Deck regression: all of `CardDetails.test.tsx`, `StorageLocationSelect.test.tsx`, `SaveStatus.test.tsx` and the strategy window tests pass unedited (condition map is pass-through for 'LP'/'NM').

## E. Flags for the owner (go in the report)

Condition needs one new small write route (flag 2); "Add a copy" hidden, nothing exists to reuse (6); "Unassign" kept, the app has no "Release" (10); Unassign and Replace with original were broken in the old panel and now work (4); Collection value rule follows the app (originals only) and differs from the sample (11); Stored in is read-only for copies in a deck (8); "Move to a deck" lists only decks with a Planned slot (table 10); "Claim from another deck" button and the printed-proxies picker are replaced (16, 17); "Add a proxy" kept in the Copies toolbar (14); page loses its permanent right pane (12); bulk bar sits behind the window (13); deck Copies tab now shows NM/LP… instead of raw stored words (3).

## Digest

Verified today (base b69ef65): read-only exploration; no build or tests run in this step. Known baseline: `npm test` has 1 failing test (ImportIntentFlow), `npm run typecheck` 4 errors (`AddToPicklist.test.tsx`), `npm run lint` 1 error (`PicklistV2.tsx`), per the slice 1 report.

| File | Block | Covered by | Notes |
|---|---|---|---|
| `src/components/collection/InstanceDetailPanel.tsx` | whole file, 1017 lines; props `oracleId, cardName, onClose, isInstanceSelected, onToggleInstance`; mutations unassign/delete/replace/reassign; `ShortDeckRow`, `InstanceRowItem`, `KebabMenu` | none | Only importer: `CollectionRollupTab.tsx` lines 10, 234, 279. Delete at step 9 |
| `src/components/collection/CollectionRollupTab.tsx` | lines 10, 41, 100-107 (Escape), 147-158 (`isInstanceSelected`, `handleToggleInstance`), 210-290 (grid, pane, mobile overlay, `BulkActionBar`) | `CollectionRollupTab.test.tsx` | Selection handlers and `BulkActionBar` stay as is |
| `src/components/card-details/CardDetails.tsx` | `type Context = 'deck'`, `lastTab`, `CardDetails(...)` lines 1-228 | `CardDetails.test.tsx` | Split in step 4 |
| `src/components/card-details/CopiesTab.tsx` | condition cell `{c.condition ?? '–'}` | `CardDetails.test.tsx` "Copies" | step 1 only |
| `src/components/card-details/OverviewTab.tsx` | left column + `TagsSection` (lines ~40-100) | `CardDetails.test.tsx` | extract to `OverviewFacts.tsx` |
| `src/components/card-details/PrintingsTab.tsx` | filter/sort `useMemo` | `CardDetails.test.tsx` "Printings" | reuse in step 7 |
| `src/lib/card-details/load.ts` | `loadFacts`, `deckInfos`, `fail` (module-private) | `route.test.ts` for details | export only |
| `src/lib/card-details/labels.ts` | `CARD_DETAILS_LABELS`, `deckStateLabel`, `inDeckLabel` | none today | add condition map |
| `src/lib/card-details/copies.ts` | `shapeCopies` (deck oriented) | `copies.test.ts` | untouched; new shaper beside it |
| `src/components/SaveStatus.tsx` | error text constant "Couldn't save. Your text is still here." | `SaveStatus.test.tsx` | add optional `errorText` |
| `src/components/collection/StorageLocationSelect.tsx` | `assignMutation` (PATCH assign-location, body `physicalCopyId`, `storageLocationId`) | `StorageLocationSelect.test.tsx` | add optional callbacks |
| `src/app/api/collection/instances/unassign/route.ts` | reads `{ copyId }` only | none | old panel sent `physicalCopyId` (400) |
| `src/app/api/allocation/replace-with-original/route.ts` | reads `deckCardsId?`, `proxyCopyId?`, `originalCopyId` (number), `proxyStorageLocationId` (null allowed) | none | old panel sent other names (400) |
| `src/app/api/allocation/assign-free-copy/route.ts`, `reassign-to-deck/route.ts` | body `{ copyId, targetDeckId, cardName }`; 404 when no open slot, 409 wrong state | none | used by steps 6, 8 |
| `src/app/api/allocation/add-proxy/route.ts` | body `{ deckCardsId }`, creates and sleeves a Proxy | `route.test.ts` | used by step 6 |
| `src/app/api/collection/instances/{delete,add-proxy}/route.ts` | delete `{ copyId }`; add-proxy `{ oracleId, printingId?, finish? }` | `add-proxy/route.test.ts` | unchanged |
| `src/app/api/decks/[id]/cards/route.ts` | `POST { cardName }` adds a Planned slot | none | used by "Add to a deck" |
| `src/app/api/allocation/valid-decks/route.ts` | `GET ?cardName=` returns `[{deckId, deckName, deckStatus?}]` | none | comment mentions the panel |
| `src/hooks/useSelectionModel.ts` | `toggleInstance` uses a functional `setSelected` | `useSelectionModel.test.ts` | select-all by repeated toggles is safe |
