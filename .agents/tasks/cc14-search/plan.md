# CC-14 items 2 to 5 (plus 6): better collection search for Claude, and the cards with no card data

Worktree: `/Users/bradknewstubb/Developer/Personal/oracle_app/.worktrees/cc14-search` (branch `cc14-search`, base b637d79). Role of this document: audit findings, decisions, ordered plan.
Owner approval: 2026-11-18 ("Yes") for items 2, 3, 5, 6 and sort from item 4. "Leave out chosen locations" is CC-25, not here.

## 1. Audit: Claude's claims checked against code and live data (live reads were read-only)

| # | Claim | Result | Evidence |
|---|-------|--------|----------|
| 1 | Cannot search words in rules text; keyword filter only matches printed abilities | CONFIRMED | `filterFields` in `src/lib/connector/tools/collection-filters.ts` has no text filter. `keywords` is pushed to the view column `keywords` (the library's keyword list, e.g. Flying). The tool description says so itself. |
| 2 | Cannot filter for Legendary | CONFIRMED | No such field. Data is there: the view column `type_line` (`connector_collection_copies`) holds "Legendary Creature — ...". Live: 4,196 library cards have Legendary in the type line and `ref_cards.is_legendary` agrees on all of them (0 mismatches). `ref_cards.can_be_commander` is true for 3,482 cards. |
| 3 | Needs counts by subtype and by mana value in one call | CONFIRMED | `GROUP_BY` in `get-collection-summary.ts` is type, colour, location, kind, role. Both needed columns (`subtypes`, `mana_value`) already exist in the view. |
| 4 | Needs sort by name or mana value | CONFIRMED | `readMatchingCopies` in `collection-view.ts` has a fixed order (name, card, original before proxy, copy). No sort input. |
| 5 | 86 owned cards have no card data | PARTLY WRONG ON THE NUMBER, RIGHT ON THE PROBLEM | Live: **100 cards (124 copies)** have no row in the card library (`ref_cards`) out of 2,832 cards (4,550 copies). That matches CC-10 ("~100 cards, 124 copies"). The "86" in the view comment is a different thing (86 library rows that write colours as "BW"). |
| 5b | Two-faced "Front // Back" names fail to match, which explains some | REFUTED | All owned names are stored in full ("A // B") and the library stores slash names in the same form; 8 owned two-faced cards match fine. For all 57 slash-named missing cards the library has NO row under the full name, the front name, or "Front // %" (0 of 57). Name matching is not the cause and no code change to matching fixes any of the 100. |
| 6 | Search returns rules text by default | CONFIRMED | `include_rules_text ?? true` in `search-collection.ts`. Test `collection-search-filters.test.ts` line ~142 asserts the default is on. `get_deck` already defaults to off. |

### 1.1 Why the 100 cards have no data (counted by cause, live 2026-11-18)

All 100 exist in `ref_printings` (the printings table, found by `oracle_id`, so the identifiers are good: no bad `scryfall_id`/`oracle_id` problem). They are missing from `ref_cards` (the one-row-per-card library the filters read) because the library was loaded before these cards existed or never included those layouts.

| Cause | Cards | Copies | Detail |
|-------|------:|-------:|--------|
| A. Single-faced cards released after the library load | 43 | 43 | Newest printing 2026-08-14 to 2026-10-23, layout normal. |
| B. Two-faced "A // B" cards, new set (layout "prepare") | 22 | (part of 81) | Printings 2026-04 to 2026-10. |
| C. Two-faced, older sets: adventure 11, modal DFC 9, transform 9, split 6 | 35 | (part of 81) | The library holds only 132 slash-named cards (7 of 171 adventures, 31 of 101 modal DFCs, 84 of 401 transforms, 0 of 136 splits): the loader skipped most multi-face cards. |
| B + C total | 57 | 81 | |
| **Total with no library row** | **100** | **124** | |

Second data problem found: **all 132 slash-named library rows have no rules text** (`oracle_text` is null; 8 of them are owned). So even a two-faced card that has facts has no rules text, and rules-text search, roles and the facts block all see "no text" for it. The type lines of these rows also use Scryfall's space-separated subtypes ("Human Scientist Hero"), while the view splits subtypes on commas, so a subtype filter sees one odd word instead of three.

Fixable in code now: nothing for the 100 (no mismatch to fix). Everything that fixes them writes to the live database, so it is a prepared script needing owner approval (FEAT-002). What code CAN do now (FEAT-001): count and list them honestly (new `no_card_facts` filter, existing coverage note) and count cards with a library row but no rules text.

## 2. Decisions on the open points (plain words, owner can overrule)

1. **Rules-text search.** One new input `text` plus `text_match`. Default `all_words`: every word you type must appear somewhere in the card's rules text, any order, not case sensitive, partial words count ("counter" finds "counters"). `phrase`: the exact words in that order (a phrase never runs across the gap between two faces). Why default all-words: Claude's example "puts a +1/+1 counter" would find nothing as a phrase because real rules text says "put a +1/+1 counter" and "this creature", not "puts" or the card's name; all-words is forgiving, phrase is for precision. When a text search finds nothing, the answer carries a short hint about that wording.
2. **Two-faced cards.** Text search covers both faces. Once the data script is approved, a two-faced card's text is stored as front face, a separator, back face. A phrase cannot span the separator; with all-words, one word may be on the front and another on the back. Until the script runs, two-faced cards without stored text cannot match and are counted in the coverage note ("N cards have no rules text").
3. **Legendary.** `legendary: true` = the type line contains Legendary on either face (so Legendary artifacts, vehicles, planeswalkers, enchantments and the back face of a two-faced card all count). `legendary: false` = no Legendary on either face. A SEPARATE `can_be_commander: true` filter uses the library's own "can be a commander" flag (legendary creatures, plus cards that say they can be your commander). Claude should use `legendary` for "legendary things" and `can_be_commander` for "commander candidates". `false` for either means the opposite and still never matches cards with no data.
4. **Cards with no data.** Unchanged principle (never guessed, always counted): a card with no library row can never match a type, colour, mana value, subtype, keyword, role, legendary, commander or text filter, and the answer says how many owned cards were skipped. New: `no_card_facts: true` lists exactly those cards (and cannot be combined with filters that need data). The coverage note also reports cards that have a row but no rules text. The real fix is the approved data script.
5. **Sort.** `sort_by`: `name` (default) or `mana_value`; `sort_order`: `asc` (default) or `desc`. Ties by name. Cards with no data always come last, whichever direction. Search only.
6. **Counts.** `get_collection_summary` `group_by` gains `subtype` (a card with two creature types counts under both, so groups overlap and the note says so; cards with no subtype are "No subtype"; no data is "No facts") and `mana_value` (0, 1, 2, ... in number order, "No facts" last). Still at most 60 groups, `groupsTruncated` says if cut.
7. **Rules text off by default** in search results (`include_rules_text` default false); `true` brings it back. Rules text is only included on request, so a text search shows which cards matched by name and type line, and Claude asks again with it on for the few it wants to read.
8. **Speed.** No database change is needed for any of the search work. The new text and commander checks reuse the one batched read of the card library that role search already makes (100 names per request, 4 at a time), and only run when one of those filters is used, after the cheap database-side filters have narrowed the list. Worst case (no other filter) is 29 requests, same as a role search today. A later optional speed-up (add rules text and commander flag to the existing view so one request does it) is NOT built here; it would need an owner-approved view change. A test pins the number of requests.

## 3. Owner-visible risks and approvals
- NEEDS OWNER APPROVAL (not applied): FEAT-002 data script `supabase/drafts/cc14-backfill-ref-cards.ts`. In plain words: add the 100 missing cards to the shared card library (from Scryfall, by `oracle_id`) and fill in the missing rules text and subtype spelling for the 132 two-faced library cards. It adds 100 rows and changes only text/type-line fields that are empty or wrongly spaced on 132 rows; it changes nothing of the owner's decks or collection. Dry run prints exactly what would change; rollback file and a saved change list undo it.
- No database migration is needed for search.
- TIDY-01 (known failing test in `registry-and-isolation.test.ts`): get_deck's description says "no prices here" but the test expects "estimate". Fix the test (assert the real wording). Report it.

## 4. Ordered implementation plan (2 independent FEATs; FEAT-001 first)

See `/Users/bradknewstubb/Developer/Personal/oracle_app/.agents/tasks/cc14-search/features/`. Summary:

- [ ] FEAT-001 (search): filters `text`, `text_match`, `legendary`, `can_be_commander`, `no_card_facts`; `sort_by`/`sort_order`; `group_by` subtype and mana_value; rules text off by default; descriptions, contract, tests, TIDY-01.
- [ ] FEAT-002 (data fix, prepared only): Scryfall-to-library mapper with tests, dry-run/apply/rollback script in `supabase/drafts/`, rollback SQL, README with plain-words approval text. Never run with `--apply` by an agent.
- [ ] Final: integration check, write report `docs/oracle/reports/2026-11-18-developer-cc14-search.md` in the AGENTS.md report format (lists the approval-needed script, TIDY-01, decisions above). Do not touch `decisions.md` or `status.md`.

Verify commands (checked: `npx vitest --run src/lib/connector` runs from the worktree, today 297 pass, 1 fail = TIDY-01): `npx vitest --run src/lib/connector src/lib/ref-card-backfill`, `npm run typecheck` (main has 4 pre-existing errors; add none), `npx eslint <changed files>`.

## Digest

- `src/lib/connector/tools/collection-filters.ts`: `filterFields`, `refineFilters`, `factFilterNames`, `applyPushdown` (all read). Add fields and pushdown for legendary (ilike `%legendary%` on view column `type_line`, plus `facts_available`), no_card_facts (`facts_available` false). Covered by `__tests__/collection-search-filters.test.ts` (line ~333 asserts the exact input key list: update).
- `src/lib/connector/tools/collection-query.ts`: `findMatchingCopies`, `classifyNames` (reads `ref_cards` `name, type_line, oracle_text`, batches of 100, 4 parallel). Add shared `readLibrary` and the text / can_be_commander step. Covered by `collection-search-filters.test.ts`, `collection-summary-groups.test.ts`.
- `src/lib/connector/tools/collection-view.ts`: `NarrowRow`, `NARROW_COLS`, `groupByCardAndKind`. Add `mana_value`, `subtypes`, sort helper.
- `src/lib/connector/tools/search-collection.ts`: default `include_rules_text` true to false, sort inputs. `get-collection-summary.ts`: `GROUP_BY`, `EXTRA`, tally. `index.ts`: two long descriptions. `__tests__/registry-and-isolation.test.ts` line 47 (TIDY-01).
- `src/lib/connector/__tests__/view-db.ts`: fake view; understands eq/in/ilike/gte/lte/contains/overlaps/is/order/range but NOT `not`; its `ref_cards` branch returns whole `LibCard` rows by `in` name (ignores other filters). Needs `not` for ilike and `can_be_commander` on `LibCard`.
- Contracts: `docs/oracle/contracts/connector-collection-search.md` (sections 1 to 13; add 14) and `connector-collection-search.types.ts` (`SearchCollectionInput`, `CollectionSummaryInput`, `SummaryGroupBy`).
- Live schema facts: `ref_cards` columns name, type_line, color_identity, mana_cost, mana_value, oracle_text, power, toughness, edhrec_rank, commander_legal, is_legendary, is_creature, default_category (jsonb, nullable), can_be_commander, keywords; NOT NULL on name, type_line, color_identity, commander_legal, is_legendary, is_creature; primary key on name; no triggers; public read policy only (no write policy: writes need the service role). `ref_cards` has no `oracle_id` column; `ref_printings` has `oracle_id`, `name`, `layout`. `user_cards.oracle_id` is text.
- Verified: tests run; baseline 297 pass, 1 fail (TIDY-01). Not verified: Scryfall response shape for layout "prepare" (new); the mapper must work from `card_faces` generically and tests use fixtures.
