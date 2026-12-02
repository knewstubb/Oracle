# Report: picklist-simplification-investigation
Role: Investigator (read-only; no code changed)
Status: DONE
Task as received: Read-only investigation of how cards reach the per-deck Picklist and the all-decks Picklist, what depends on saved steps (`move_items`), and the simplest design for "every planned card in every deck, grouped by source, with Picked and Placed ticks, saved". Four questions plus two open points that are not decided here.

## Summary for the owner
Yes, the all-decks Picklist was built more narrowly than you asked. A deck's own Picklist lists every planned card automatically. The all-decks page lists only cards someone has explicitly added or ticked, so TEST A and TEST B show "0 of 0". The original plan did say "all decks that have planned slots". A later decision then made unowned cards a footnote only, and the page was built as opt-in (nothing appears until added). The fix is to make the all-decks page show every planned card the way a deck's Picklist does, grouped by where the card is now. For example: Sol Ring planned in TEST A, free in the Unsorted box, shows under "Unsorted" with Picked and Placed ticks, and ticking Picked is remembered. No database change is needed for the recommended option.

---

# Technical section

## 1. How a card gets into each Picklist

**Per-deck Picklist (automatic).**
- The tab renders `PicklistV2` [Confirmed: src/app/decks/[id]/page.tsx:404, src/components/CardsTab.tsx:826].
- It fetches `GET /api/decks/[id]/picklist` [Confirmed: src/components/PicklistV2.tsx:58].
- That route reads every `deck_cards` row of the deck, computes status, and fetches ranked candidates for each unresolved card name with `getBatchRankedCandidates` [Confirmed: src/app/api/decks/[id]/picklist/route.ts].
- It keeps rows with `lifecycle === 'planned' && !isResolved`, minus slots that already have a saved step (`excludeSlotsWithOpenItems`), and runs `categorizeCards(…, deckId)` [Confirmed: same route; src/lib/picklist-groups.ts].
- `categorizeCards` puts each card in one of three groups:
  - a free copy exists in storage: **Available**, grouped by box name;
  - otherwise a copy sits in another deck: **Needs moving**, grouped by source deck;
  - otherwise (or tier 5): **Unowned** [Confirmed: src/lib/picklist-groups.ts].
- Generic basic lands are excluded [Confirmed: route, `isGenericLand`].
- Nothing is saved to appear there. It is derived on every load from `deck_cards` plus owned copies. This is the behaviour the owner describes.
- Saved steps (`move_items` in state `found` or `missing`) for this deck are added as "In your hand" and "Missing" rows via `loadDeckMoveItems` [Confirmed: src/lib/picklist-move-items.ts].

**Ticks on the per-deck Picklist.** The Available and Needs moving rows have three buttons: Found it, Placed it and Can't find it [Confirmed: PicklistV2.tsx:341-360, 412-424].
- *Found it* and *Can't find it* call `POST /api/picklist/found` and `/cant-find` [Confirmed: PicklistV2.tsx:122].
- *Placed it* on an Available row does not use the tick routine. It calls `POST /api/allocation/assign` and sleeves the free copy directly, with no saved step [Confirmed: PicklistV2.tsx:98, 178-186].
- *Placed it* on an In your hand row uses the tick path [Confirmed: PicklistV2.tsx:638].

**All-decks Picklist (opt-in).**
- The page is `/picklist` [Confirmed: src/app/picklist/page.tsx] and renders `AllDecksPicklist`.
- That component calls `GET /api/picklist` [Confirmed: AllDecksPicklist.tsx:21].
- The route selects only from `move_items` where state is `to_find`, `found`, `placed` or `missing` [Confirmed: src/app/api/picklist/route.ts:31-36]. It never reads `deck_cards` for rows. `deck_cards` is read only to count unowned cards for the footnote (`countUnownedByDeck`).
- `buildAllDecksPicklist` lays the steps out in three sections: take from boxes, take from decks, place in decks and boxes [Confirmed: src/lib/all-decks-picklist.ts].
- The header "N of M placed" is `counts.placed` of `counts.total`, counted over steps only [Confirmed: AllDecksPicklist.tsx:94-100]. With no steps it reads "0 of 0 placed". The empty-state text confirms the opt-in rule: "Add cards to the Picklist from a deck's Picklist" [Confirmed: AllDecksPicklist.tsx:107].
- A step row appears in only three ways:
  1. A tick (Found it / Can't find it) on the per-deck or all-decks screen creates the step through `picklist_tick`, which inserts a `move_items` row if none exists [Confirmed: supabase/migrations/20261116032532_picklist_ticks.sql].
  2. **Add to Picklist** / **Add all n to the Picklist** calls `POST /api/moves/lists` → `create_move_list` [Confirmed: src/components/AddToPicklist.tsx:36].
     - It is mounted only on the Unsorted page and on the ManaBox import result "where they went" screen (`ImportWhereTheyWent`) [Confirmed: grep of `AddToPicklistProvider`; ImportWhereTheyWent.tsx:6,78].
     - It adds copies (a box or deck is the destination). It is not offered from a deck.
  3. The Missing-page "Found it, put it somewhere" flow (`/api/moves/missing/[copyId]/turned-up`).
- The deck Picklist has no "Add to Picklist" control. A search of `src` shows `AddAllBar` and `AddOneButton` are not used in any deck screen. The all-decks empty-state tells the owner to "add cards from a deck's Picklist", and that control does not exist there.

**Why it was built that way.**
- The contract line says all-decks is "omitted = all decks that have planned slots: the same rows merged" [Confirmed: docs/oracle/contracts/know-where-cards-are.md:101]. That is the owner's expectation.
- The spec section 20.5 says all-decks holds cards "on the walk", added by Add all, Add to Picklist or by ticking [Confirmed: docs/oracle/specs/know-where-cards-are.md:390].
- Spec Q15 asked "opt-in by add or tick (recommended) or everything for every deck" [Confirmed: specs …:436]. I found no recorded owner answer choosing opt-in. The build took the recommended default.
- A 2026-11-16 contract change made unowned cards a per-deck count only, never listed. It is marked "NEW DECISION for owner confirmation" and is not in `decisions.md` [Confirmed: contracts …:101; no entry in decisions.md]. This conflicts with the current ask ("grouped by source: storage, another deck, unowned").

## 2. What `move_items` does and everything that touches it

**What it is.** One row per card move: copy, from deck or box, to deck slot or box, state (`to_find` / `found` / `placed` / `missing` / `cancelled`), `looked_in`, and timestamps [Confirmed: supabase/migrations/20261113100100_move_items.sql]. A unique index allows only one open step (`to_find` or `found`) per copy.

**What a tick does physically** (all-or-nothing, in `picklist_tick`) [Confirmed: 20261116032532_picklist_ticks.sql]:
- *Found (Picked)*: empties the source deck slot (`deck_cards.copy_id = NULL`, so the source deck reads one short), sets `user_copies.in_hand = true` and `location_id = NULL`, and sets the step to `found`.
  - This is the "Found takes the card out of its deck at once" line on the page.
  - A card picked from storage just becomes "in hand".
- *Placed*: requires `in_hand`. Sleeves the copy into an empty slot of the target deck (same card name), or sets the box location for a box target. It sets `in_hand = false` and the step to `placed`.
- *Can't find it*: unsleeves the copy everywhere, sets `missing = true` and the step to `missing`.
- Picked and Placed are therefore real inventory changes, not checkboxes. `in_hand` copies are removed from supply everywhere (spare lists, candidates, card status, Deck health, Reconcile, import ownership) [Confirmed: grep `in_hand` false filters in src/lib/allocation-candidates.ts:150, card-status.ts:164, supply-pool.ts:309, reconcile-overuse.ts:155, spare-copy-browse.ts:151, owned-copy-lookup.ts:212, import-ownership.ts:194, storage/copies.ts:60; copy-availability.ts:18 `SUPPLY_ELIGIBLE_FILTER`].

**Dependents** (what reads or writes `move_items`):

| Dependent | Reads/writes | Depends on explicit adds? |
|---|---|---|
| `picklist_tick`, `create_move_list`, `undo_move_tick`, `cancel_move_item`, `record_move_looked_in`, `resolve_missing_copy` (database routines, migrations 20261116*) | write | No. They create or change steps themselves. |
| `/api/picklist/[action]`, `/api/moves/lists`, `/api/moves/items/[id]/{undo,cancel,looked-here}`, `/api/moves/missing/[copyId]/turned-up` | write | No |
| `GET /api/picklist` (all-decks) | reads steps only | **Yes. This is the one that changes.** |
| `GET /api/decks/[id]/picklist` via `loadDeckMoveItems` | reads `found`/`missing` steps for this deck | No. Steps overlay the derived rows. |
| `loadSystemLocations` (`/api/locations/system`; the In your hand and Missing pages and Binder tiles) | reads steps for in-hand/missing copies, for "going to X" and "I checked here" | No [Confirmed: src/lib/system-locations.ts:63-80] |
| Unsorted page and ManaBox import "where they went" screen (`AddToPicklist.tsx`) | writes steps via Add all | They exist to feed the all-decks page. They would become unnecessary but harmless. |
| Deck delete / AI-undo guard in the deck-create migration | refuses delete if any step refers to the deck [Confirmed: 20261117200100_cc15b_deck_create_setup.sql:183,244] | No. Derived rows create no steps, so this is unaffected. |
| Card moves between decks ("Move here"), status chips, reconciliation, storage pages, collection instance panel | use the `in_hand` / `missing` flags on `user_copies`, not `move_items`. I found no `move_items` reference in these files. | No |
| Connector / Claude tools | Read-only: the collection view exposes `in_hand` [Confirmed: src/lib/connector/tools/collection-view.ts:44]. No connector tool reads or writes `move_items` or ticks yet (CC-16 "Claude runs the Picklist" is approved but not built) [Confirmed: grep of src/lib/connector; docs/oracle/status.md CC-16]. | No, but CC-16 plans to write steps |

**If the all-decks page stopped depending on explicit adds:** nothing else breaks. The change is confined to `GET /api/picklist`, its builder, the page's empty-state wording, and two test files (`all-decks-picklist.test.ts`, `AllDecksPicklist.test.tsx`). Steps stay as the record of ticks. "Add to Picklist" and "Add all" would no longer be needed to make cards appear, and their copy ("so the all-decks Picklist fills") would be wrong. Their removal is optional (open point).

## 3. Simplest design

**Option A (recommended): derive the rows, keep the ticks as they are. No database change.**
- `GET /api/picklist` builds every deck's planned rows with the same logic the deck route uses, for all decks (or `deckIds` if given). Planned = `deck_cards` with `copy_id IS NULL`, not generic.
  - It then groups them by source:
    - **Storage**: the box name.
    - **Another deck**: the source deck name.
    - **Unowned**: a plain list, not a footnote, with no ticks because there is no copy to pick.
  - `buildAllDecksPicklist` already has the take-from-box / take-from-deck / place-in structure. Derived rows are added as `to_find` rows (they need a `copyId` from the top candidate and `toDeckCardId`). Existing steps are merged in and take precedence for their slot, which is what `excludeSlotsWithOpenItems` does in the deck route. An Unowned section is added.
- Ticks keep using `POST /api/picklist/found` and `/placed` with `{copyId, to:{deckId, deckCardId}}`. `picklist_tick` already creates the step on first tick. Picked and Placed therefore persist through `move_items` exactly as today.
- Per-deck header "N of M ready" and the all-decks header can both be counted from the derived rows.
  - Spec 20.3 defines the per-deck number, and that spec has an open question on whether it matches the deck header count (Q16) [Confirmed: specs …:376, 437].
  - On all-decks, "ready" per deck is not defined anywhere. Do not invent it; ask the owner.
- Reused: `categorizeCards`, `getBatchRankedCandidates`, `countUnownedByDeck` logic (it already does this for the footnote), `buildAllDecksPicklist`, `picklist_tick`, `move_items`, the existing tick buttons.
- Retired or left alone: no tables or routines change. `AddToPicklist` and `create_move_list` can stay unused until the owner decides. The unowned footnote becomes a section.
- Risks:
  1. **Same free copy offered to two slots.** Two decks (or two slots) wanting the same name may both show the same free copy. The unique open-step index will refuse the second Picked tick (`copy_already_in_open_item`), so the user sees an error on a row that looked valid. The builder should hand each free copy to only one row, or label it as contested.
  2. **Picked really moves inventory.** Picking a card that sits in another deck empties that deck's slot at once, and picked copies disappear from supply. That is existing, tested behaviour, but the owner may expect "Picked" to be only a checkmark. This is a behaviour question for the owner (see Open questions).
  3. **Load cost.** The route does the deck-route work for every deck in one request. It already batches candidates, but large lists may need paging (Supabase returns at most 1000 rows per query; the repo uses paged helpers elsewhere, e.g. `pagedParallel` in spare-copy-browse.ts).
  4. **Inconsistent Placed paths.** The per-deck Available row's Placed it bypasses steps (direct assign), while the all-decks tick path needs the card to be in hand first. Both screens should show the same card state, or the all-decks "Placed" tick on a derived row needs an agreed behaviour (Picked first, or Placed directly, which spec Q13 says should record both steps). `picklist_tick` currently refuses `placed` on a copy that is not in hand (`not_in_hand`), so allowing Placed straight from storage needs a database routine change. That would need its own owner approval, so this plan avoids it: the all-decks Placed button stays disabled until Picked, as it is today.
  5. **Error display (D-030).** A failed derive must show an error, not "Nothing to move".

**Option B: a pure checklist stored on the deck slot.** Add two timestamps (`picked_at`, `placed_at`) to `deck_cards`; both Picklists read and write them; ticking changes nothing physical. It is the literal reading of "just two ticks", and it never moves a card out of another deck.
- It needs a database change (owner approval per AGENTS rule 5).
- It adds a second truth that can disagree with the real placement (a card "placed" but not sleeved), and it makes the `in_hand` supply rule and the steps unused or duplicated.
- Not recommended unless the owner decides Picked and Placed must never change inventory.

## 4. Locked decisions touched (decisions.md)
- **D-033** (pick list is a primary assembly screen; shows where eligible copies are; a transfer is an explicit physical move, not a reservation): Option A fits. It shows source locations for every outstanding card, as D-033 asks.
- **D-020** (unassigned slots stay planned until the user explicitly assigns): derived rows are read-only. Only a tick assigns. Fits.
- **D-025 / D-043** (labels Available / Unavailable / Unowned; vocabulary): group labels and status words must follow the shared vocabulary and the allocation terminology rule (Original, Open, Claimed, Proxy, Unowned; verbs Sleeve, Assign, Release). The current screens say "Found it / Placed it / Needs moving"; the owner's "Picked / Placed" wording is not yet in the vocabulary file.
- **D-030** (failed loads are not shown as empty or Unowned): the derived load needs an explicit error state.
- **D-032** (generic basics count as sleeved and are not pulled): derived rows exclude generic slots, as the deck route does.
- **D-009** (every placement carries a source): ticks use `manual`, unchanged.
- **D-028** (retire the owner-facing Missing concept for now): the existing Can't find it / Missing rows already sit in tension with this. This proposal does not add to it, but the owner may want Can't find it left off the simplified screen. Cited as a challenge below.
- **D-034/D-034a**: only relevant if CC-16 later lets Claude tick; no impact now.
- No locked decision mentions the all-decks Picklist being opt-in. The "unowned never listed" rule is an unconfirmed contract note, not a locked decision.

## Changed files
- .agents/tasks/picklist-simplification-investigation.md — this report (the only file written)

## New decisions made (need owner confirmation)
- None made. Proposed for owner: show every planned card on the all-decks page by default (reverses the unconfirmed 2026-11-16 "unowned cards are never listed" note and the opt-in reading of spec Q15).

## Assumptions
- "Picked" = existing "Found it" / In your hand, and "Placed" = existing "Placed it". The owner's wording was inferred from messages 2-4.
- Option A keeps the physical effect of ticks as built.

## Challenges to locked decisions
- D-028 (Missing retired owner-facing) — the Missing page, Can't find it and the Missing rows are built and live [Confirmed: SystemPlacePages.tsx, PicklistV2.tsx] — suggested: the owner confirms whether Can't find it stays; this report does not reopen D-028.

## Open questions
1. Should ticking **Picked** take the card out of its other deck straight away (today's behaviour), or be only a checkmark until Placed? (Decides Option A vs B.)
2. On the all-decks page, what does "N of M ready" count for each deck: cards owned and sleeved, or cards already Placed?
3. Should unowned cards be listed as rows (as asked) or kept as the current one-line footnote?
4. Open points left undecided: retire `move_items` and the Add to Picklist buttons, or keep them (CC-16 plans to use steps); merge `PicklistV2` and `AllDecksPicklist` into one component.

## Verification
- Read-only. Files read: the routes, libs, components and migrations cited above; docs/oracle/decisions.md, contracts and specs for know-where-cards-are, status.md. `git status` showed no changes made by this investigation. No tests were run.
