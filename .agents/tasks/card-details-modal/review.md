# Card details modal, slice 1 (deck context) replacing CardWindow

The change adds a 1080x600 card details modal (full-screen sheet below `sm`) with Overview, Printings, Copies and Rulings tabs. It replaces CardWindow, removes the roles UI and route, adds a "Why it's here" line behind a column probe, and ships the `why_here` draft migration with a rollback and a throwaway-database rehearsal. The binding owner decisions in plan.md (D1 to D4) are followed. The "Watch for" items below are non-blocking.

Watch for: the report's "Notes for later" still says the Tags read is local, which commit 79ac34d made false (confirmed); Yedora health was not opened in a browser, only inferred (confirmed); the old edit-instance dialog still rewrites a sleeved copy's printing (confirmed, outside the modal); "Swap in" is not built (confirmed, disclosed).

**Verdict**: APPROVED

## High-level view

The shell and tabs sit in `src/components/card-details/` behind one loader (`src/lib/card-details/load.ts`) and a details route. All owner-visible words come from `labels.ts`. The Tags tab now reads through the shared Tag read path from main, after the rebase.

Printing safety is enforced twice. The radios are disabled when the slot holds a copy, and the PATCH route refuses a `slotOnly` printing, finish or language change on a sleeved slot with 409 and writes nothing.

The Why line is gated by a column probe that treats error 42703 and any other probe error as "not available". The textarea is not rendered, and the PUT route returns 409. The draft adds one nullable text column with a 200-character check, and nothing was applied.

Deck health code is untouched. The only shared-file change is `RailCards.tsx` importing the hatch helper, which produces the same gradient string. The old CardWindow files, the roles route and the client roles libraries are deleted, and nothing in `src` still imports them.

<details>
<summary>Issues (4)</summary>

1. **Stale Tags note in report** (confirmed) — "Notes for later" and the Changed files list say the Tags read is local and should switch after card-tags-display merges. Commit 79ac34d already switched it. Update the note.
2. **Yedora evidence is inferential** (confirmed) — Plan item 10 asked for a browser check of Yedora's numbers. The report says the session is the test user and relies on no deck-health file changing, which I confirmed from the diff. Acceptable, but the owner should know the figures were not observed.
3. **Old edit dialog still mirrors printing onto a sleeved copy** (confirmed) — The CardGroupSection edit-instance dialog calls PATCH without `slotOnly`, so a printing change there still rewrites the attached copy. The modal itself is safe. The report should say so, so the owner can decide whether to close that path.
4. **Report verification numbers are from before the rebase** (likely) — The report quotes the c8a2ad7 results. The 79ac34d rebase results (4368 passed, 1 known ImportIntentFlow failure) appear only in the commit message. Add them to the report.

</details>

<details>
<summary>Details</summary>

### Printing change cannot move the attached copy

`PrintingsTab` returns early and disables the radios when `data.slot.copyId` is set. For an unsleeved slot it sends `slotOnly: true`. In `route.ts` the 409 guard runs after the ownership check and before any write. `copyUpdate` is only applied when `copyId != null`, and the guard fires first in that case. A stale modal that thinks the slot is unsleeved therefore cannot rewrite a copy, because the server re-reads `copy_id`. The guard also covers finish and language, not just printing. The one hole is the legacy edit-instance dialog, which is unchanged by design (the guard is opt-in because that caller relies on mirroring). It is documented in the route comment but not in the report.

### Why line hidden while the column is missing

`load.ts` only selects `why_here` when `whyColumnAvailable` is true, and `OverviewTab` renders `WhyField` only when `data.whyAvailable` is true. The probe is cached for 60 seconds. An unexpected probe error is logged and treated as hidden, which fails closed. The PUT route checks deck ownership (404) before the probe (409) and also maps a 42703 from the update to 409. Tests cover hidden-when-missing, autosave and retry.

The draft is a single `ADD COLUMN` plus a `CHECK` of at most 200 characters, with an already-applied guard. The rollback refuses while any text exists, unless `oracle.rollback_allow_data_loss` is set. The commit message records 0 FAIL across test_why (20), test_chain (19) and the earlier drafts. Nothing under `supabase/migrations` changed, and no hosted write is claimed.

### Roles removal

Removed: CardWindow and its test, `card-window-roles`, `card-window-stored-roles` (plus `-server` and the test), and the roles route with its test. Kept: `card-roles.ts`, `deck-health.ts`, the roles database objects and the chat code. None of the kept files appear in the diff. A grep of `src` finds no remaining importers. The only leftover mention is a table row in `docs/oracle/specs/card-roles-and-deck-jobs.md`, which is documentation and not blocking. The only other importer, `type-line-dfc-front.test.ts`, was fixed.

### Yedora health numbers

The diff has no change under deck-health, card-roles or the classifier. The commits report the full suite passing apart from the known ImportIntentFlow failure, which fails the same way on main. The report says plainly that real Yedora was not opened in a browser. That is the weakest evidence in the slice, though the code path is untouched.

### Report completeness

The report has every AGENTS.md section plus the contradictions list, flags for each owner-visible word change, the Why approval note, and the removed and kept lists. Issues 1 and 4 above are the gaps.

</details>

<details>
<summary>File map</summary>

Full diff: `git -C .worktrees/card-details-modal diff 28fe701...HEAD`.

- `src/components/card-details/*`: new shell, tabs, provider and tests
- `src/lib/card-details/*`: labels, loader, printings and copies shaping, Why probe
- `src/app/api/decks/[id]/cards/[cardId]/{details,why}`: new routes
- `src/app/api/decks/[id]/cards/[cardId]/route.ts`: opt-in `slotOnly` guard
- `src/components/CopySwatch.tsx`, `RailCards.tsx`: shared hatch
- `CardsTab.tsx`, `CardGroupSection.tsx`: switched to the new provider
- Deleted: CardWindow, the card-window libraries and the roles route
- `supabase/drafts/20261120110000_why_here_*`: draft and rollback, not applied
- `docs/oracle/reports/evidence/roles-db/*`: rehearsal scripts and outputs
- Report and screenshots under `docs/oracle/reports/`

</details>
