# Plan: automatic deck status (Draft / Assembling / Playable), replacing "active"

Worktree: `/Users/bradknewstubb/Developer/Personal/oracle_app-worktrees/deck-status` (branch `deck-status`, base `c3889e7`). All paths below are relative to it unless stated. The worktree has no `node_modules`: run `npm ci` there first (or the build and tests will not run).

Commands (from package.json): `npm test` (vitest --run), `npm run typecheck`, `npm run lint`, `npm run check` (all three). Accepted failures: TIDY-01/TIDY-02, the env-flag ImportIntentFlow test, the connector tool-description test.

## Approach in one paragraph

Status is **computed on read**, never stored. One pure function applies the owner's rule to a deck's list rows. The Decks-page list route already reads every deck's card rows for the first response, so the tile status costs no extra query and arrives with the tiles (not with `/api/decks/details`). The connector reads the same function. No database change is needed: `decks.is_active` and `decks.status` stay in place, unused by the app. The app deploys safely before or after anything else, because nothing new is required of the database.

## Part 1. Audit (every place that depends on "active")

Tags: [Confirmed: path] = read in this worktree.

### 1a. The control for marking active (remove)
| Place | What it does now | New |
|---|---|---|
| `src/components/ActiveToggle.tsx`, used at `src/app/decks/[id]/page.tsx:293` [Confirmed] | Toggle in the deck page header | Delete component and its use |
| `src/app/api/decks/[id]/active/route.ts` [Confirmed] | PATCH sets `is_active` | Delete route |
| `src/app/api/brew/save/route.ts:126-146` (`mode: 'active'` writes `is_active: true`, also marks the brew session `complete`) [Confirmed] | Brew "save as active" | Keep both modes and the session behaviour; stop writing `is_active` |
| `src/app/onboarding/page.tsx` (Brew / Active picker per deck, "All Brew / All Active", lines 25, 378, 493-511) [Confirmed] | Per-deck choice. "Active" makes the import create sleeve claims for every non-basic card (`warm-start-resolve*.ts`, `import-sleeve-claims.ts`); "Brew" leaves cards Planned | **Behaviour depends on it. See Question 4.** |
| `src/components/StatusControl.tsx`, `StatusBadge.tsx`, `/api/decks/[id]/status` (legacy brewing/in_rotation) [Confirmed: defined, no screen uses StatusControl] | Dead legacy | Leave (out of scope); mention in report |

### 1b. Display of active/inactive
| Place | Now | New |
|---|---|---|
| `src/components/DeckTile.tsx` badge (lines 231-250), opacity (`!isActive && 'opacity-80'`), border and glow (active only) [Confirmed] | Tick = active, purple flask = not active | Three badges, see Part 3 |
| `src/app/page.tsx:124,298-299,326,401` (`activeCount`, active-first split) [Confirmed] | Active decks first | One list, order per Question 1 |
| `src/components/CardLocator.tsx:286` "Inactive" tag; `src/app/api/cards/locate/route.ts:143,182` sorts active first [Confirmed] | Every deck shows "Inactive" today | Remove tag; sort by name |
| `src/app/reconcile/page.tsx:98`, `ReconciliationNav.tsx:129`, `reconcile/OverusedCardRow.tsx:89`, `ReconciliationSummary.tsx:330`, `types/import-reconciliation.ts:118` ("Active" / "Brew" subtitle from `decks.is_active` via the SQL function) [Confirmed] | Subtitle under each deck | See Question 5 |
| `src/components/PicklistV2.tsx:726` `formatDeckStatus` ("Brewing"/"Active"), `DeckPickerPopover.tsx:122-130`, `InstanceDetailPanel.tsx:602-606` (shows the word "brewing"), `src/lib/picklist-groups.ts`, fed by `supply-pool.ts:331` (`is_active ? 'in_rotation' : 'brewing'`) and `allocation-candidates.ts` [Confirmed] | Labels "Brewing"/"Active" | Replace with the three status words. Needs deck rows, see 1d |
| `docs/oracle/specs/vocabulary.md` lines 99, 115, 173, 237-238, 258, 266, 272, 295, 306-307, 334 | Already describe the replacement in outline | Update, Part 5 |

### 1c. Behaviour that depends on the flag (needs an owner answer if it would change)
| Place | Today (owner's data: all 19 decks not active) | Default in this plan | Question |
|---|---|---|---|
| Decks page order: `api/decks/route.ts:52` `order('is_active')` and `page.tsx` split [Confirmed] | Effectively A to Z | A to Z | Q1 |
| Collection "Allocation" rollup demand: `src/lib/allocation-rollup.ts:112-148` counts only `is_active = true` decks, feeding `/api/collection/rollup-v2` [Confirmed] | **Zero demand and zero shortfall for every card**, because no deck is active | See Q2 | Q2 |
| Taking a card out of another deck: `InstanceDetailPanel.tsx:461` (`assignedDeckStatus === 'brewing'` moves at once, otherwise a confirm dialog) and `StatusChipPopover.tsx:153,447` ("Sleeve from Active deck?") [Confirmed] | Always moves at once (every deck reads "brewing") | Always moves at once; the dialog code is left but nothing triggers it | Q3 |
| In-app AI chat `list_decks` in `src/lib/tool-registry.ts:1219-1275`: filters `is_active = true` unless `include_inactive` [Confirmed] | **Tells the owner "You don't have any active decks"** | List all decks with the computed status; drop the filter | Q6 |
| Import creating claims for "Active" decks (see 1a) | Owner picks per deck | Unchanged | Q4 |
| Deck health, move-here, Import picker, connector `list_decks` readiness: these use `computeDeckReadiness` (`src/lib/deck-readiness.ts`), the old D-002 rule | Draft means "fewer than 100"; 100 unsleeved = Assembling | Switch to the new rule (see 1e). A visible wording change in the Import picker hint and the move-here toast | Q7 |
| Folders (e.g. "Best decks"): `deck_folders` and `decks.folder_id` [Confirmed: `api/decks/route.ts`] | Independent of the flag | No change | none |
| Allocation resolver, claiming of copies, Picklist ticks, `reconcile-overuse.ts` counts: read `is_active` only to attach a label (`allocation-candidates.ts:169,299`, `card-actions` route:100,186, `instances` route:137,247, `valid-decks` route:58, `printings` route:197,424, `builder-status` route:69, `reconcile-overuse.ts:172`) [Confirmed] | Label only; no filtering | Stop returning/using `isActive` (or leave the field unread). No behaviour change | none |

### 1d. Where to get the status for these label sites
Add one helper `fetchDeckStatuses(supabase, userId, deckIds?)` (in `src/lib/deck-list-data.ts`) that pages `deck_cards` and returns `Record<deckId, DeckStatus>`. Use it only where a status word is shown (supply-pool, instances route). Where the flag was only a tag (CardLocator, locate, card-actions, valid-decks, printings, builder-status) just remove it; no extra query.

### 1e. Callers of the old readiness rule
`move-here/route.ts` (lines 116, 167, 202; has its own `DECK_SIZE = 100`), `import-destinations-list.ts` (also used by `manabox-collection-import.ts:317`), `connector/PendingCard.tsx:21`, `connector/tools/list-decks.ts:73`, test `generic-basics.test.ts:71-90`, `move-here/route.test.ts:109`. All keep one function name; its body changes.

## Part 2. The status rule (settled by owner; open points flagged)

`computeDeckReadiness(slots, target)` in `src/lib/deck-readiness.ts` is rewritten (same file, same callers, one source of truth):
- Input rows are the deck's **countable** rows only (`isCountableCard`: excludes Maybeboard and Sideboard). Callers that filtered only Maybeboard now use `isCountableCard`.
- `sleeved` = rows where `countsAsSleeved` (real copy, original or proxy, or a generic basic not marked unsleeved). This is the same function the tile "(N sleeved)" and the deck-page header use.
- `size` = number of countable rows.
- `sleeved === 0` (including empty list) -> **Draft**.
- Otherwise Playable only when `sleeved === size` and size matches the target: Commander `size === 100` exactly; 101 all sleeved and 99 all sleeved are **Assembling**.
- Otherwise **Assembling**.
- Non-Commander formats (open point a): by the format's `countRule` in `src/lib/format-config.ts`. `exact` -> size equals `deckSize`. `minimum` (Standard, Modern, etc., 60) -> size at least `deckSize`. No target (Casual, `deckSize: null`) -> size above 0. All of these also need every counted card sleeved.
- The return type keeps `size`, `sleeved`, `unsleevedGenerics`, `state`. The signature becomes `computeDeckReadiness(slots, required, countRule = 'exact')`. A shared helper `deckTargetFor(format)` in `format-config.ts` returns `{ deckSize, countRule }`.

Companion cards (D-058, a separate card row in the command zone) are counted by today's rule, like in the tile count. A deck with a companion therefore has 101 rows and is never Playable. Left as is to keep tile count, header and status in agreement. See Q8.

## Part 3. Tile badges

`src/components/DeckTile.tsx`: replace `isActive?: boolean` with `status?: 'draft' | 'assembling' | 'playable'`. Same round `size-6` badge, top-right.
| Status | Icon (lucide) | Colour | `aria-label` and `title` |
|---|---|---|---|
| Draft | `FlaskConical` (existing) | `#8F51D5` purple (existing) | Draft |
| Assembling | `Construction` | `var(--signal-warning)` amber `#EF9F27` (existing status colour; D-013 keeps it out of the WUBRG palette) | Assembling |
| Playable | `Check` (existing) | `var(--accent-primary)` green | Playable |

Tile styling that keyed off `isActive` now keys off Playable: full opacity and the green border only for Playable; Draft and Assembling keep the dimmed look they have today. The old amber/red "completeness" border tiers and glow are removed (they only applied to active decks; a Playable deck is by definition fully sleeved, so only green remains). `getReadinessTier`, `ReadinessTier`'s amber/red/overcount and the tile's `completeness` prop stay only if still used for something else; otherwise remove them and the unused imports (`Ban`, `Hash`, `BookOpen`) so lint stays clean. Check usage with the tests before deleting.

## Part 4. Ordered implementation steps

- [ ] 1. **Setup and baseline.** In the worktree run `npm ci`, then `npm test`; record the failing tests (expected: TIDY-01/TIDY-02, ImportIntentFlow env flag, connector description). Verify: failures match that list only.

- [ ] 2. **Status rule and its unit tests.** Rewrite `computeDeckReadiness` as in Part 2; add `deckTargetFor` to `src/lib/format-config.ts`. Replace the old `computeDeckReadiness` tests in `src/lib/generic-basics.test.ts` and add `src/lib/deck-readiness.test.ts` covering: Commander 0 sleeved of 0 and 0 of 100 = Draft; 14 of 100 = Assembling; 100 of 100 = Playable; 101 all sleeved = Assembling; 99 all sleeved = Assembling; 100 with one unsleeved = Assembling; maybeboard and sideboard rows excluded (build rows through the `isCountableCard` path, i.e. a test of the helper used by callers); 36 generic basics marked sleeved count, 36 marked unsleeved do not; Standard 60 and 61 sleeved = Playable (`minimum`), 59 = Assembling; Casual all sleeved = Playable, none = Draft. Add a "tile and header agree" test: for a mixed row set, `computeDeckReadiness(...).sleeved` equals `computeSleevedCounts(rows)[deckId]`.
  Files: `src/lib/deck-readiness.ts`, `src/lib/format-config.ts`, `src/lib/deck-readiness.test.ts` (new), `src/lib/generic-basics.test.ts`.
  Verify: `npx vitest run src/lib/deck-readiness.test.ts src/lib/generic-basics.test.ts src/lib/deck-list-data.test.ts`, all pass.

- [ ] 3. **Update the rule's other callers.** `move-here/route.ts` (drop `DECK_SIZE`, use the deck's format target and countable rows; keep `sourceWasPlayable` meaning), `import-destinations-list.ts` (filter via `isCountableCard`; keep the extra "unowned" word as is, see Q7), `connector/PendingCard.tsx`. Update `move-here/route.test.ts`, `import-destinations-list` tests, `PendingCard` tests as the new rule requires (e.g. a 100-card list with nothing sleeved is now Draft). Verify: `npx vitest run src/app/api/decks src/lib/move-here.test.ts src/lib src/components/connector src/components/manabox-import` passes apart from the known failures.

- [ ] 4. **Deck list route returns the status.** In `src/app/api/decks/route.ts`: group countable rows per deck (the loop already iterates `allDeckCards`), compute `status` per deck with `computeDeckReadiness`, using each deck's `format`. Add `format` to the select. Add `status` as the computed word (rename legacy `status` field out of the response; the old `status: 'brewing'|'in_rotation'` and `is_active` fields are removed from the select, the type, and `order('is_active')`; order by name only, per Q1 default). Update `src/app/api/decks/route.test.ts`. No new query: this is the same rows the route already reads. Verify: `npx vitest run src/app/api/decks/route.test.ts`.

- [ ] 5. **Tile and Decks page.** Change `DeckTile.tsx` per Part 3, `src/app/page.tsx` (type `Deck` gets `status`, drop `is_active`/`status` legacy fields, drop `activeCount` and the active/inactive split, render one grid in API order), `DeckTile.test.tsx` (replace the two "active" tests: three badge tests by `getByLabelText('Draft'|'Assembling'|'Playable')` and `title`; dimmed when not Playable; tile count text unchanged). Search `src` for any other `DeckTile` user (`grep -rn "<DeckTile"`) and update props. Verify: `npx vitest run src/components/DeckTile.test.tsx`, then `npm run typecheck`.

- [ ] 6. **Remove the toggle everywhere.** Delete `src/components/ActiveToggle.tsx` (+ test if any), `src/app/api/decks/[id]/active/route.ts` (+ test), the import and the element in `src/app/decks/[id]/page.tsx`, and `is_active`/`status` from that page's `Deck` type if unused. Stop writing `is_active` in: `api/decks/create/route.ts:65`, `api/brew/save/route.ts:146` (keep `mode`), `api/brew/session/route.ts:33`, `api/ai/brew/save/route.ts:105`, `lib/manabox-deck-import.ts:312`, `lib/deck-import.ts:303,405,490` (keep the `isActive` option because it drives import claims; rename it to `createClaims` only if Q4 is answered). Add a test file `src/lib/no-active-control.test.ts` that reads the source tree and fails if `ActiveToggle`, `/active` route files, or the strings "marked active" / "Mark as Active" exist under `src` (excluding tests and `docs`), and that `src/app/api/decks/[id]/active/route.ts` does not exist. Verify: `npx vitest run src/lib/no-active-control.test.ts && npm run typecheck`.

- [ ] 7. **Remove the flag from label sites.** Per 1b/1c: CardLocator tag and locate sort; card-actions, valid-decks, printings, builder-status, instances routes stop selecting or returning `is_active`/`isActive` and `assignedDeckIsActive` (update the response types and the consumers in `InstanceDetailPanel`, `StatusChipPopover`, `DeckPickerPopover`, `PicklistV2`, `picklist-groups`); supply-pool and allocation-candidates set `deckStatus` to the computed word through `fetchDeckStatuses` (step 4's helper, added to `deck-list-data.ts` here with a unit test). `InstanceDetailPanel.tsx:461` moves at once for every status (Q3 default). `allocation-rollup.ts:fetchActiveDemand` is **not changed until Q2 is answered**; leave it reading `is_active` (it is the one remaining reader) and record that in the report. Reconcile subtitles: remove the "Active/Brew" line per Q5 default (the SQL function and its `isActive` key stay untouched). Update affected tests (`ReconciliationSummary.test.tsx`, `MoveHereControl.test.tsx`, `ImportDestinationPicker.test.tsx`, `reconcile-overuse.test.ts`). Verify: `npm run typecheck` and `npx vitest run src/components src/lib src/app` show no new failures.

- [ ] 8. **In-app chat `list_decks`.** `src/lib/tool-registry.ts:1219-1275`: remove the `is_active` filter and ordering, list every deck with its computed `status` (via `fetchDeckStatuses`), reword the description and the empty message ("You don't have any decks yet"). Keep `include_inactive` accepted and ignored for compatibility. Test in `tool-registry` tests if present, otherwise add one with a fake client. Verify: `npx vitest run src/lib/tool-registry`.

- [ ] 9. **Connector.** `src/lib/connector/tools/list-decks.ts`: remove `is_active` from `DECK_COLUMNS` and `DeckRow`; `toDeckSummary` drops `isActive`, `activeNote`, and the `readiness` field; the summary's `status` field becomes the computed word (Draft / Assembling / Playable); `sleevedCount` is computed with the shared rule (`countsAsSleeved` over countable rows; today it counts every row with a copy, including maybeboard, so it can disagree with the tile). `list_decks` fetches the slot columns it already fetches plus `copy_id, generic_sleeved` and computes both from the same rows (drop the separate `copy_id not null` query). `get-deck.ts`: also fetch `generic_sleeved`, compute `sleevedCount` and `status` with the shared rule over all rows, then list as before (maybeboard hidden in the page, unchanged). `list-deck-cards-by-ownership.ts:104-105`: drop the unused `is_active` select. `include_inactive` description becomes "Kept for compatibility; has no effect. All of your decks are always listed." Update `src/lib/connector/tools/index.ts` descriptions for `list_decks`/`get_deck` if they mention active (the `create_deck` text at line 52 was flagged by grep: read it and fix any "active" wording). Update the contract type `docs/oracle/contracts/claude-connector-slice-a.types.ts` (`DeckSummary`: remove `isActive`, `activeNote`, `readiness`; `status: 'Draft'|'Assembling'|'Playable'`; `sleevedCount` comment). Update tests: `src/lib/connector/__tests__/tools.test.ts:154-172` (new expectation: `status: 'Draft'`, no `activeNote`/`isActive`, JSON contains neither "marked active" nor "inactive"), `facts-in-tools.test.ts:87`, `ownership.test.ts:11,88`, `bracket.test.ts:10`, `edit-tools.test.ts:378`. Add connector tests: Commander 100/100 sleeved = Playable; 14/100 = Assembling; maybeboard card with a copy does not change `sleevedCount` or status. Verify: `npx vitest run src/lib/connector` (the known description-test failure may remain; nothing else).

- [ ] 10. **Docs.** (a) `docs/oracle/specs/vocabulary.md`: add a section "Deck status" with the three states, the rule (Part 2), the three tile icons, colours and labels (Part 3), and update every row listed in 1b; resolve section 11 Question 2 text as answered; say the Import picker word and status chip. (b) The test plan is **not in the worktree** (untracked in the main checkout): edit `/Users/bradknewstubb/Developer/Personal/oracle_app/docs/oracle/test-plan-2026-11-17.md` directly: line 22 data summary ("all 'not marked active'" becomes "statuses are automatic; at the time of writing all are Draft or Assembling; confirm with the read-only check"), Part G step 4 line 180 ("Each says 'not marked active by you'..." becomes "Each shows its status (Draft, Assembling or Playable) and a sleeved count that matches the Decks page tile"), and any other hit of `grep -n -i "active" ` that refers to decks (line 153 is the connector page, leave it). Add a step to Part A or D: "Decks page: each tile badge is flask (Draft), construction (Assembling) or tick (Playable); there is no active toggle on the deck page". (c) Other docs that describe the flag (`docs/oracle/specs/claude-connector.md` is about connector state, leave; `specs/know-where-cards-are.md`, `contracts/*.md`, `status.md`, `decisions.md`, `roadmap.md`) are listed in the report, **not edited** (decisions.md and status.md are off-limits; contracts are Architect-owned).

- [ ] 11. **Read-only check on the 19 real decks.** Add `scripts/check-deck-status-readonly.ts`: using the service-role client, only `select` (no insert/update/delete/rpc that writes), read `decks` and `deck_cards`, compute `computeSleevedCounts` and `computeDeckReadiness` for each deck, print `name | listed | sleeved | status` and exit non-zero if any status disagrees with its counts (Playable with sleeved != listed; Draft with sleeved > 0; Assembling with sleeved = 0 or Playable-eligible). Run with the owner's `.env` from the main checkout (`/Users/bradknewstubb/Developer/Personal/oracle_app/.env*`). If credentials are not available to the agent, write the script and put the exact command in the report for the owner. Never write to the database.

- [ ] 12. **Full check and report.** `npm run check`; the only failures allowed are the three known ones. Write the report to `docs/oracle/reports/2026-11-18-developer-deck-status.md` (format in AGENTS.md) with the challenges below, and the owner steps (there are none for the database).

## Part 5. Database (item c)

No migration. `decks.is_active` (NOT NULL, default false) and `decks.status` stay. After this change the app writes neither and reads only `is_active` in `allocation-rollup.ts` (until Q2) and the reconciliation SQL functions (`20260926140000_...`, `20260927120000_...` return an `isActive` key that the app no longer shows). Existing values (all 19 decks `is_active = false`; `status` values brewing/in_rotation) are ignored, so there is nothing to migrate. Deploy order does not matter: the old app and the new app both work with the current database.

What the owner must run: **nothing**. Optional later cleanup (needs separate approval, not drafted now): drop `decks.is_active` and `decks.status` after the reconciliation functions and `allocation-rollup.ts` stop reading them. Because no database change is made, there is no draft in `supabase/drafts/` and no throwaway-database test.

## Challenges to locked decisions (for the report)
- **D-002**: its rule changes. Today a list under 100 is Draft whatever is sleeved and a full unsleeved list is Assembling. The owner's rule bases Draft/Assembling on how many cards are sleeved, and makes more than 100 cards never Playable. The Casual rule and the generic-basics clause (D-032) are kept.
- **D-059**: its three states (Unowned cards / Assembling / Playable) and the "Use proxies" toggle plan are replaced by Draft / Assembling / Playable. It was parked and unbuilt.
- **D-043**: "all three deck states stay calm grey" and "sort Playable, Assembling, Draft" are replaced by the three icons and colours above; sort order awaits Q1.
- **D-031**: its readiness sentence (a complete unsleeved list is Assembling) no longer holds (it is Draft now). The Sleeved/Unsleeved import choice itself is untouched.
- **D-012 / D-013**: still satisfied (icon plus label, hues outside WUBRG). **D-029**, **D-032**, **D-037**: unchanged.

## Decisions for the owner

Behaviour questions (each says what you would see). Recommendation first.

1. **Order of decks on the Decks page.** Today it is A to Z (no deck is active). Recommend keeping A to Z. Alternative: Playable first, then Assembling, then Draft (what D-043 anticipated), which moves finished decks to the top. The plan implements A to Z.
2. **Collection "Allocation" numbers.** That screen only counts decks marked active, and none are, so it shows no demand and no shortfall for any card. Recommend counting every deck (D-029 says all decks count equally), which would make demand and shortfall numbers appear for the first time. Alternative: leave it as is. The plan leaves it untouched until you answer; it is the one place still reading the old flag.
3. **Taking a card from another deck.** Today the app never asks "Sleeve from Active deck?" because no deck is active, so cards move at once. Recommend: ask for confirmation only when the card comes from a Playable deck, because the move makes it Assembling. Alternative: never ask. The plan keeps today's behaviour (never ask).
4. **The "Brew / Active" choice when importing decks (onboarding).** This is a control that marks a deck active, but it also decides whether the import reserves a copy for every card. Recommend renaming it to "Sleeved / Not sleeved yet" (the wording D-031 already approved), keeping the behaviour. Alternative: remove the choice and always import as planned. The plan leaves the behaviour and wording as they are until you answer.
5. **Reconcile screens show "Active" or "Brew" under each deck name.** Recommend removing that line (the deck's status isn't needed there). Alternative: show the new status word, which needs a small extra lookup. The plan removes the line.
6. **Chat assistant's deck list.** It says "You don't have any active decks" today. Recommend listing every deck with its new status. The plan does this.
7. **Wording changes you will notice because the rule changed.** The Import destination picker and the "now Assembling" notice after moving a card use the same status. A 100-card deck with nothing sleeved now reads Draft (was Assembling); a deck with 40 sleeved of 60 listed reads Assembling (was Draft). Also, the Import picker's "Unowned" word stays for decks with no copies at all. Confirm that is acceptable.
8. **Companion card.** A companion sits outside the 100 (D-058), but the tile count, the header and this status all count it today, so a Commander deck with a companion and 100 other cards would show 101 and never be Playable. The plan keeps the shared counting rule. Recommend a separate small fix to exclude the companion everywhere if you use companions.
9. **Other formats (open point a).** The plan makes a deck Playable when it has at least the format's minimum (60 for Standard, Modern etc.), exactly 100 for Commander, and for Casual any size above zero, with every counted card sleeved. Your proposal was "equals the target". The difference is a 61-card Standard deck: Playable here, Assembling under "equals". Confirm.
10. **Assembling colour.** Amber, with the construction icon. It is the existing warning colour, so it also reads as "needs attention"; the tile's amber unresolved-conflict badge sits top-left. Say if you want blue or another colour.
11. **Deck page.** The toggle is removed and nothing replaces it. Do you want the status word shown in the deck page header?

## Digest

Verified in the worktree: build/test commands from `package.json` (`npm test`, `npm run typecheck`, `npm run lint`, `npm run check`); no `node_modules` present (not run; baseline to be recorded in step 1). Test files read exist: `src/components/DeckTile.test.tsx`, `src/lib/deck-list-data.test.ts`, `src/lib/generic-basics.test.ts` (readiness tests at lines 71-90), `src/app/api/decks/route.test.ts`, `src/app/api/decks/[id]/move-here/route.test.ts`, `src/lib/connector/__tests__/tools.test.ts` (list_decks tests at 154-172).

| File | Block to change | Test |
|---|---|---|
| `src/lib/deck-readiness.ts` | `computeDeckReadiness(slots, required)` and `DeckReadiness`; currently `complete = size >= required`, `state = !complete ? 'draft' : allSleeved ? 'playable' : 'assembling'` | new `deck-readiness.test.ts`, `generic-basics.test.ts` |
| `src/lib/format-config.ts` | add `deckTargetFor`; uses existing `deckSize`/`countRule` fields | `deck-readiness.test.ts` |
| `src/lib/deck-list-data.ts` | `computeSleevedCounts` (unchanged, reused), `isCountableCard` (reused), add `fetchDeckStatuses` | `deck-list-data.test.ts` |
| `src/app/api/decks/route.ts` | select at line 50, `.order('is_active')` at 52, `decksWithCompleteness` map at 146 | `route.test.ts` |
| `src/components/DeckTile.tsx` | props `isActive`, `getStatusIcon`, `getReadinessTier`, badge blocks at 231-250, `!isActive && 'opacity-80'` | `DeckTile.test.tsx` |
| `src/app/page.tsx` | `Deck` type (25-26), `activeCount` (124), `filteredActive/Inactive` (298-299), `isActive` prop (326), grid (401) | via `DeckTile` tests, typecheck |
| `src/app/decks/[id]/page.tsx` | line 14 import, line 293 `<ActiveToggle>`, type lines 48-49 | `no-active-control.test.ts` |
| `src/components/ActiveToggle.tsx`, `src/app/api/decks/[id]/active/route.ts` | delete | `no-active-control.test.ts` |
| `src/lib/connector/tools/list-decks.ts` | `listDecksInput.include_inactive` text, `DECK_COLUMNS`, `DeckRow`, `toDeckSummary`, `listDecks` body | `__tests__/tools.test.ts` |
| `src/lib/connector/tools/get-deck.ts` | row select (line ~63), `sleevedCount` (line 80), `toDeckSummary` call (101) | `__tests__/tools.test.ts`, `facts-in-tools.test.ts` |
| `src/lib/tool-registry.ts` | list_decks tool definition and handler at 1219-1275 | new test |
| `src/app/api/decks/[id]/move-here/route.ts`, `src/lib/import-destinations-list.ts`, `src/components/connector/PendingCard.tsx` | calls to `computeDeckReadiness` | their existing tests |
| `docs/oracle/specs/vocabulary.md`, `docs/oracle/contracts/claude-connector-slice-a.types.ts`, `/Users/bradknewstubb/Developer/Personal/oracle_app/docs/oracle/test-plan-2026-11-17.md` (lines 22, 180) | wording | none |
