# HC-01: six default Deck health rows in the rail and in Claude's read

HC-01 replaces the five-row "Well covered / N short" check, which compared counts with the EDHREC average, with six fixed rows. Lands, Ramp, Card Advantage, Targeted Removal and Board Wipes / Mass Disruption are checked against the Command Zone ranges (Light below the minimum, Ok inside, Heavy above the maximum). Game Plan & Win Conditions is a plain total. The counts come from today's classifier and nothing is stored. The rail, the details panel and `get_deck_health` all read the one object built by `buildDeckHealth`, so Claude's read matches the rail by construction. The work was checked against the task, audit HC-01, D-061 and the spec, and the coder's recorded results were read but not re-run.

Watch for: the `guide` field (25 to 30) is sent to Claude on the Game Plan row (possible, low); the add-cards tool wording now stops telling Claude to file cards by role, which goes slightly past "only as far as required" (likely, low); `GENERAL_GUIDE` and `roleState` remain as deprecated dead code until HC-08 (confirmed, low).

**Verdict**: APPROVED

## High-level view

Health is now six rows keyed by a fixed kind, not by display name. The five ranged rows use `verdictFor`, which implements Light, Ok, Heavy with the ends inclusive. Game Plan is the remainder: every main-deck nonland card that no other row counted, plus cards with no card text, which a visible note names. EDHREC survives only as a `reference` figure per row and a header label, and no verdict reads it.

One shared builder feeds the rail, the panel, the connector and the chat helpers. The connector result is the same `rows` array the rail draws. The old "2 short" rule and the EDHREC-as-target path are gone from `buildDeckHealth`, where the audit's delete list puts them. Chat code is adapted to the new shape and kept.

Double-faced lands are shown beside the Lands count ("+ 2 double-faced") and in mana sources. They never enter the land count, any row or the total. The rows can add to more than the card count when one card counts in two rows, and a note says so.

Connector wording was updated for `get_deck_health`, the two collection tools and the two category-writing tools. The wording is accurate against the code.

<details>
<summary>Issues (3)</summary>

1. **Game Plan guide sent to Claude** (possible, low) — the Game Plan row in the connector result carries `guide: {min: 25, max: 30}` next to `range: null`. Claude could read it as a range and report a verdict. The tool note says there is no range. Optional: drop `guide` from the connector payload and keep it only for the panel sentence.
2. **Add-cards wording goes slightly past the minimum** (likely, low) — `add_cards_to_deck` now tells Claude to leave the category out. This is true on main (`defaultCategoryForTypeLine`) and avoids misleading Claude about health. It is a behaviour nudge beyond "as far as HC-01/HC-02 require". Keep, but state it to the owner. The new "health reads card text, not categories" sentences must be revised in HC-03.
3. **Deprecated dead code left** (confirmed, low) — `GENERAL_GUIDE`, `roleState` and the "kept until HC-08" comments remain. The audit schedules removal in HC-08, so this is consistent. Do not let it slide past HC-08.

</details>

<details>
<summary>Details</summary>

### Six rows, one builder, no second classifier

`buildDeckHealth` counts through the existing `classifyDeckCard` and `rolesForCard` and maps roles to kinds (`KIND_ROLE`, `ROLE_KIND`). No new classifier was added. `HEALTH_KIND_ORDER` always yields six rows, including at 0, and the kind drives behaviour, so renaming a label cannot change a count. `DEFAULT_RANGES` matches the task: 35 to 38, 10 to 12, 10 to 12, 10 to 12, 3 to 6. The Light rule is "below minimum" and replaces the old two-short rule. The header counts only the five ranged rows.

### Game Plan and the uncategorised note

Game Plan has `range: null`, `verdict: null` and the summary "No range. Everything not counted above." The no-card-text cards are counted in it and named in `notes.uncategorised`, as the task requires. The audit proposed excluding them, so the coder recorded this as an owner-directed change. The spec allows "about 25 to 30" only as a quiet panel sentence, and the rail never shows it. The `guide` field does reach the connector payload (Issue 1).

### Double-faced lands and the overlap total

`isDoubleFacedLandCard` uses the type line ("Spell // Land") and skips cards whose text says "transform". This is an approximation because `ref_cards` has no layout column, and the coder flags it. A card is counted once in mana sources even when it is also ramp. The rail shows the count on a third line ("+ 2 double-faced") instead of the task's inline "36 lands + 2 double-faced". This follows the spec and is acceptable. The overlap note ("99 cards in the list. 2 cards count in more than one row, so the rows add to 101") matches the audit numbers for A rot to process.

### States and accessibility

Each verdict is an icon plus a word: down arrow with "Light", tick with "Ok", up arrow with "Heavy". Game Plan shows "Total" in grey. Light and Heavy share amber and are told apart by arrow and word. The spec records 7.98:1 for amber text on the rail, which clears 4.5:1, and the evidence screenshots exist at 1280 and 390 px. Rows are buttons with full spoken labels. The coder did not run a screen-reader pass and says so.

### Connector wording

`get_deck_health` now describes six rows, the verdict words, the "never add the rows" warning and EDHREC as reference only. `search_collection` and `get_collection_summary` add "not read from the deck's categories", so the claim that roles come from Deck health stays true. `set_card_category` now says the first name is the displayed group and that categories do not change health counts. All of these are true of the HC-01 code. The in-app chat prompt wording was lightly updated and nothing was deleted. The connector still waits up to 8 s for EDHREC even though it is now reference only. The coder notes this and it is not wrong.

### Constraints and tests

The diff has no migration and no hosted write. Picklist files are untouched. `decisions.md` and `status.md` are not in the diff. Tests were updated for deck-health, chat, gap, the connector, the rail and the panel. The coder records 337 files and 4223 tests passing, tsc showing only the 4 known errors and eslint matching main. No test directly compares the connector rows with the rail rows. Both read the same builder output, so the risk is low.

</details>

<details>
<summary>File map</summary>

Full diff: `git -C .worktrees/hc-01-02 diff main...HEAD`

- `src/lib/deck-health.ts` — six rows, ranges, verdicts, notes, double-faced lands, mana sources
- `src/components/deck-rail/RailHealth.tsx`, `DeckHealthPanel.tsx`, `deck-health-parts.tsx` — rail rows, details panel, shared marks and notes
- `GapDetail.tsx`, `HealthStrip.tsx`, `HealthPill.tsx`, `deck-health-gap.ts`, `deck-health-chat.ts`, `deck-chat-prompt.ts` — adapted to the new row shape
- `src/lib/connector/tools/*` — shared health object, updated tool wording
- tests and the docs under `docs/oracle` (spec, mockup, reports, evidence screenshots)

</details>
