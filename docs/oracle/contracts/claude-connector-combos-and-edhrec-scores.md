# Contract: Claude connector tools for combos and EDHREC card scores
Architect, 2026-11-22. Brief (Gate 1 approved; owner answers Q2, Q4, Q6, Q7): `docs/oracle/briefs/combos-and-edhrec-scores.md`. Extends `claude-connector-slice-a.md` and `claude-connector-slice-b.md`. Types: `docs/oracle/contracts/combos-and-edhrec-scores.types.ts`. Data contracts: `combos-tab.md`, `edhrec-card-scores.md`. **Slice 1c built the two combo tools (`get_deck_combos`, `check_deck_combos`) and `cache-store.ts` with `saveDeckComboCheck` only. The two score tools and `saveEdhrecCardScores` are slice 2, not approved, not built.** A tool added to `src/lib/connector/tools/index.ts` fails the registry snapshot test until this contract is followed and the snapshot updated.
## 0. Plain words
Claude gets four tools. Two read what Oracle already saved (combos for a deck, EDHREC scores for a deck's commander) and never contact the outside sources. Two ask the outside source and save a copy (check a deck for combos, refresh a commander's scores). None of them changes the owner's collection or decks. Ownership ("do you own it, is it free, which deck has it") is always read from the owner's own collection at the moment Claude asks.
## 1. The four tools
Slice 1 registers only the two combo tools; the two score rows below are slice 2, not approved.
| Tool | Does | Outside call | Writes |
|---|---|---|---|
| `get_deck_combos` | Returns the saved combos for one deck: "In your deck" and "One card away", each missing card with fresh ownership, the date checked, and `fresh` or `stale` | Never | Nothing |
| `check_deck_combos` | Checks the deck with Commander Spellbook only if needed (never checked, deck changed, or `force`), saves, returns the same answer as `get_deck_combos` | Commander Spellbook, only when needed | The saved check for that one deck |
| `get_commander_card_scores` | Returns EDHREC cards for the deck's commander with inclusion, synergy, and for each card whether the owner owns it and whether it is in the deck; filters; paging | Never | Nothing |
| `refresh_commander_card_scores` | Fetches that commander's scores from EDHREC and saves them, only when the saved ones are missing or 14 days old | EDHREC, only when needed | The shared scores row for that commander |
Types: `GetDeckCombosInput`, `CheckDeckCombosInput`, `CombosToolResult`, `GetCommanderCardScoresInput`, `CardScoresToolResult`, `RefreshCommanderCardScoresInput`, `RefreshScoresToolResult`.
### Descriptions Claude sees (must say these things; wording is the Developer's)
- `get_deck_combos`: says it reads the saved list only; when `status` is `none` or `stale`, call `check_deck_combos`; always tell the owner the "checked" date and say so when the list is stale; "one card away" combos name the missing card and whether the owner owns it and where it is (for example "you own it, it is in Korvold").
- `check_deck_combos`: says it may contact Commander Spellbook, that the owner's collection and decks are not changed, that it does nothing when the saved list is current unless `force` is true, and that a failed check never means "no combos".
- Both combo tools carry **D-036(b)**: before proposing a card for an infinite or game-winning combo package, ask the owner whether they want one if their preference is unknown. And **D-063**: never refuse or filter a suggestion because of bracket.
- `get_commander_card_scores`: says scores are EDHREC's, shared across users, with a fetched date; `inclusion` is the share of that commander's decks playing the card (0 to 1) and `synergy` is how much more often it appears with this commander than with others; `unknown` ownership means "could not be read or matched", not "not owned".
- `refresh_commander_card_scores`: says it may contact EDHREC, is limited to once per 14 days per commander, and should be used only when the answer says `none` or `stale`.
## 2. Annotations (and the connector snapshot test)
- `get_deck_combos`, `get_commander_card_scores`: the existing `READ_ONLY_ANNOTATIONS` (read-only, closed world).
- `check_deck_combos`, `refresh_commander_card_scores`: a **new** `CACHE_REFRESH_ANNOTATIONS = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true }`. Not destructive: nothing is deleted from the collection or decks; a saved copy is replaced by a newer copy of the same thing. Open world: they contact an outside service.
- The tool-name list changes (four added), so the registry snapshot test and the connector tool-count line in its docs are updated in the same slice.
## 3. The write path for the two cache tables (answers brief Q6)
Today connector tools hold a select-only database handle and cannot write [Confirmed: `src/lib/connector/user-client.ts`; audit section 2].
- Add **one** small module, `src/lib/connector/cache-store.ts`, the second (after `connection-store.ts`) allowed to use the server key. It exposes exactly two functions (slice 1 builds only `saveDeckComboCheck`; `saveEdhrecCardScores` waits for slice 2), `saveDeckComboCheck` and `saveEdhrecCardScores`, each calling only the matching database function (`save_deck_combo_check`, `save_edhrec_card_scores`). It exposes no table access, no other function and no generic query. A test proves the module's exports are exactly those two.
- Tools receive these two functions through the tool context, as edit tools receive the gateway. Tool modules do not import the server key (the existing "cannot reach the service role" rule stays).
- `save_deck_combo_check` receives the **verified user id from the connector token**, never an id from Claude's input, and refuses a deck that is not that user's. `save_edhrec_card_scores` takes no user id because the data is public; the commander always comes from the caller's own deck, so Claude cannot make Oracle fetch an arbitrary commander.
- **Not covered by D-034a, so it needs recording.** D-034a covers Claude's changes to decks and the collection. This is a different thing: saving a cache copy. Proposed wording for Gene to put to the owner at Gate 5: "Claude may ask Oracle to check a deck for combos or refresh EDHREC scores. Oracle saves the copy it gets. Nothing in the collection or decks changes, so no approval step and no undo apply." Not recorded here (the decisions register is Gene's).
- Not written to `ai_change_log` (it is not a deck or collection change; there is nothing to undo). If the owner wants an audit of Claude-triggered fetches, that is a separate small addition (logging the tool name and time), not designed here.
## 4. Limits
### Response size (Claude's side)
- Every answer stays under `MAX_RESPONSE_BYTES` (40 KB) using the existing `fitRows`: rows are dropped from the end and the answer says so (`more: true`, `page` totals). Never cut silently (D-030). If not even one row fits: `TOO_LARGE`.
- Free text cut at 300 characters (`MAX_STRING_CHARS`); card names and combo results' card names are never cut.
- `get_deck_combos` and `check_deck_combos`: `limit` 1 to 25 per section, default 15, with `offset`; most-played combos first. A two-faced card shows both names. With 15 combos of up to 5 cards a normal answer is about 8 to 12 KB `[Approximate]`; the Developer measures it in slice 1c with the largest real deck and records the number.
- `get_commander_card_scores`: `limit` 1 to 100, default 40, with `offset`, sorted by inclusion descending (`position`); a card is about 200 bytes with its ownership fields, so 100 cards is about 20 KB `[Approximate]`.
- Measured in slice 1c (test `combos-tools.test.ts`): a full page of 25 in-deck plus 25 one-away combos of 4 to 5 cards each with short card names is about 26 KB, under the 40 KB cap; a normal default page (15 per section) is about 16 KB. Longer real card names can push a 25 + 25 page past the cap; `fitRows` then drops rows from the end, `page[].more` is true and a note says so. Each missing card also carries `ownershipText` (plain words, for example "Claimed: owned, but in Korvold."). A failed `check_deck_combos` is `{ ok: false, error, saved? }` where `saved` is the last saved list marked stale.
- Request size: the existing `MAX_REQUEST_BYTES` (32 KB). Inputs are small (numbers, a filter word, a short list of types).
- Saved lists hold at most 200 combos per section and 400 score cards. If a saved list was cut, the answer says `savedListCut: true` with the real total.
### Calls to outside sources
- Commander Spellbook: at most one request per deck per 60 seconds, whoever asks (the owner's tab or Claude); one request at a time; 20 s timeout; `429` handled (combos-tab.md section 2). If the cooldown is running the tool returns the saved copy with `SOURCE_BUSY` only when no saved copy exists, otherwise the saved copy with `source: 'saved'` and a note.
- EDHREC: one commander per call, never a batch; at most once per 14 days per commander (so a second call returns `already_fresh` and makes no request); 1.5 s minimum gap process-wide; one at a time; a refresh already running answers `SOURCE_BUSY`; the tool does not retry on `429` (edhrec-card-scores.md section 2).
- The claude-side cost of a refresh is one EDHREC request. Claude cannot refresh all commanders in one call; the owner's load script does that (edhrec-card-scores.md section 5).
## 5. Never from another user
- Every query on user tables carries `user_id` = the verified connector token's user (the existing rule [Confirmed: `src/lib/connector/tools/common.ts`]). A deck id that is not the caller's gives `NOT_FOUND`, the same answer as a missing deck.
- Saved combo checks are per user and read with `user_id` and `deck_id`; the database policy and the save function enforce the same rule a second time.
- The shared scores row holds no user data. It is only ever opened after the deck is confirmed to be the caller's. "Owned", "in deck" and "claimed by <deck>" come only from the caller's collection and decks; a deck name in an answer is always one of the caller's own.
- No tool accepts a user id, a raw EDHREC slug, a Spellbook card list or card names from Claude. The deck's own cards and commander are read server-side. A test calls each tool with another user's deck id and expects `NOT_FOUND` with no outside call made.
## 6. Freshness rules Claude sees
| Data | Fresh when | Claude is told |
|---|---|---|
| Combo check | The saved fingerprint equals the deck's cards now. **No time limit** (owner answer Q2) | `status` `fresh` / `stale` / `none`, `checkedAt`, and for `stale` the reason: `deck_changed`, `source_unreachable` or `source_busy` |
| EDHREC scores | `fetchedAt` is less than 14 days ago | `freshness` `fresh` / `stale` / `none`, `fetchedAt`, `rowStatus` (`not_found` = "EDHREC has no scores for this commander yet", not an empty list) |
| Ownership, in-deck, Planned | Always read now | Nothing to say; never saved |
- A source that cannot be reached: the tool answers with the error and, when a saved copy exists, includes it with its date marked stale (brief scenario 6). Never "no combos", never "unowned".
- The notes array in every successful answer carries the fixed guidance lines (D-036(b); "tell the owner the date"; for stale answers, "this list may be out of date").
## 7. Errors
Reuses `NOT_FOUND`, `INVALID_INPUT`, `LOOKUP_FAILED`, `TOO_LARGE` from slice A. Adds, as tool errors with `retryable`: combos: `NO_CARDS`, `DECK_TOO_LARGE`, `DECK_NOT_RESOLVED`, `SOURCE_UNAVAILABLE` (retryable), `SOURCE_BUSY` (retryable later), `SAVE_FAILED` (the answer is still returned, not saved); scores: `NO_COMMANDER`, `SOURCE_UNAVAILABLE`, `SOURCE_BUSY`, `SAVE_FAILED`. The Developer adds the new codes to the shared error type. A tool error never carries another user's data.
## 8. Acceptance (for the Tester; mocked sources, the separate test account)
1. `get_deck_combos` on a never-checked deck returns `status: none`, no outside call.
2. `check_deck_combos` on it calls the mocked Spellbook once, saves, and a second call returns `source: saved` with no call; `force` after 60 s calls again; `force` inside 60 s does not.
3. Add a card to the deck, `get_deck_combos` returns `stale / deck_changed`; `check_deck_combos` refreshes it.
4. Spellbook down with a saved list: saved list returned, `stale / source_unreachable`, error not "no combos". Down with nothing saved: error, `status` not `fresh`.
5. A missing card owned only in another deck shows `claimed` with that deck's name; owned free shows `open`; ownership read failing shows `unknown`.
6. Another user's deck id returns `NOT_FOUND` for all four tools and no outside call.
7. Scores: `none` then `refresh` (mocked EDHREC) saves one row; a second refresh returns `already_fresh` with no call; a row aged 15 days refreshes; `not_found` page returns the "no scores yet" answer; 403 and 429 are `SOURCE_UNAVAILABLE` / `SOURCE_BUSY` and nothing is saved.
8. Filters `missing_from_deck`, `owned`, `not_owned`, `owned_not_in_deck`; `unmatchedNames` counts names that did not match; a 100-card page fits under 40 KB.
9. The registry snapshot lists the tools with the right annotations (slice 1: the two combo tools); `cache-store` exports exactly its functions (slice 1: one).
## 9. Locked decisions
D-034 / D-034a (not a deck change; the new cache-write path is flagged in section 3 for the owner), D-036(b), D-063, D-030, D-003. Challenges: none.
