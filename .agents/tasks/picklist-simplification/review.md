# All-decks Picklist lists every planned card, and Picked cards show "In your hand"

The all-decks Picklist now derives its rows from every deck's planned cards (same test as the per-deck route) and merges saved steps over them, with an Unowned section, per-deck and total "N of M cards placed", and an error state on any failed read. Part 2 adds an `in_hand` slot status so a Picked card no longer reads "Planned · Unowned", without touching the supply filters that exclude in-hand copies. The work matches the owner decisions and no blocking problems were found in the diffs or the recorded verification (134 tests passing; the only type errors are the known ones in AddToPicklist.test.tsx).

Watch for: the report's owner summary is longer than AGENTS.md allows (confirmed); the deck tiles on the deck list still count a Picked card as unowned (confirmed, disclosed by the coder); candidate lookup inside `getBatchRankedCandidates` can still hit the 1000-row cap on very large collections (possible, existing code).

**Verdict**: APPROVED

## High-level view

The route reads decks, locations, saved steps and planned slots through the existing paged helper, looks up ranked candidates in 200-name batches, and throws on any failure so the page shows "Couldn't load the Picklist" rather than an empty state. This honours D-030 and the 1000-row requirement.

The builder gives each planned slot at most one copy, processing slots in a fixed order (deck name, card, slot id) and treating copies already in an open step as taken. A later slot that only has the same copy is flagged `blockedBy` and the UI hides its ticks, so the unique open-copy index (to_find/found) is never hit by a visible tick. Open steps win over derived rows; a Placed step whose slot is planned again is dropped as history.

Part 2 looks up `found` steps whose copy is still `in_hand` and marks those slots `in_hand`. The supply queries are unchanged. If the lookup fails, slots that would read Unowned or In decks read "Couldn't check". The chip, tile border, group label, mobile dot and popover all handle the new status.

<details>
<summary>Issues (4)</summary>

1. **Owner summary too long** (confirmed) — AGENTS.md asks for 2–3 plain sentences; the report's summary has six and includes a wording question. Trim to the change plus the one decision.
2. **Deck tile count still counts Picked cards as unowned** (confirmed, disclosed) — decide whether the owner wants the deck-list tile fixed; if so, raise as a follow-up.
3. **Candidate lookup row cap** (possible) — `getBatchRankedCandidates` can exceed 1000 copy rows for large collections, which would read as Unowned. Page it in a later change.
4. **New "In your hand" status not yet in the vocabulary/taxonomy** (confirmed, disclosed) — Architect/Gene to add to vocabulary.md and D-025/D-043 after owner confirmation.

</details>

<details>
<summary>Details</summary>

## One copy per row and the open-copy rule

Verified against the unique index `move_items_one_open_per_copy` (state to_find/found). The builder seeds `copyGoingTo` from existing open steps, then assigns each derived slot the first free-then-claimed copy not yet taken. A slot with only a taken copy is shown blocked, with no Picked or Can't find it. Missing steps are not in the index, and the builder does not treat them as taking a copy, which is correct. The winner of a contested copy is the alphabetically first deck, which the coder flags as an owner decision.

## In-hand status without changing supply

`loadInHandSlotIds` joins `found` steps to copies with `in_hand = true`, so stale steps are ignored. Other consumers of the status (`card-statuses` counts, CardsTab, CardSlotBadge, CardGroupSection, StatusChipPopover) were updated. The card-actions route computes its own context status for the action menu and is unaffected. Tests cover Picked → in_hand, unchanged unowned when nothing was Picked, stale step ignored, and failed lookup → failed.

## Report against AGENTS.md

Report format sections are all present, with status DONE and verification commands listed. Claims carry [Confirmed:] tags. Summary length is the only deviation. The report has no final-message paths in owner-facing text.

</details>

<details>
<summary>File map</summary>

Files in the report's Changed files list: all-decks route, builder, component and tests; supply-pool (export `fetchAllRows`); card-status and tests; card-statuses route; CardSlotBadge, CardsTab, CardGroupSection, StatusChipPopover, PicklistV2; the report itself. Full diff: `git diff -- <those files>`.

</details>
