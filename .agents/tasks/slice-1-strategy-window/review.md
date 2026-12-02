# Strategy window and Claude reading it (DV-02 slice 1)

The change adds a Strategy block above the deck tabs that opens a Strategy window (target bracket 1 to 5, one-line summary, Strategy text, playgroup). It also changes the connector so `get_deck` returns deck, strategy, health, cards in that order, and so `set_deck_setup` can append a dated paragraph to the owner's Strategy. The stored-data change (S3) exists only as a draft and rollback in `supabase/drafts/`. App code works both before and after it is applied.

Watch for: (1) the old Deck Intent form on the Strategy tab still edits the same fields, so two places overlap (confirmed, disclosed, not blocking). (2) Focus-trap wrap, amber/red contrast and phone breakpoint were not checked in a real browser (confirmed, disclosed).

**Verdict**: APPROVED

## High-level view

Owner constraints hold. S3 is draft-only with a rollback and a 38/0 throwaway rehearsal recorded in the commit message. No hosted write and no applied migration appear in the diff. Read paths fall back when columns are missing. Save says in the window what was and was not stored. Bracket 5 against an old check gets a plain message.

The connector write path appends "Claude, <date>: ..." after the owner's text. The old replace-all `strategy_notes` input is removed. The bracket-empty text tells Claude to ask. Tool descriptions say the bracket never limits suggestions, and nothing in the diff filters or refuses by bracket. The warning function returns nothing until an implied-bracket value exists, and today the server returns none.

Out-of-bounds files are untouched: no Picklist, chat, `decisions.md`, `status.md` or CC-26 files appear in the diff. Two small exceptions to "nothing else touched" are listed in the issues.

The report exists in AGENTS.md format. It has a 6-step Yedora test and states plainly that "See in History" opens today's Version History (saved deck versions, not Claude's changes). Brackets show number-first, and the name is added on the block and window.

<details>
<summary>Issues (4)</summary>

1. **Contract file edited outside the Developer lane** (confirmed) — `docs/oracle/contracts/connector-card-facts-and-deck-health.types.ts` was changed (BracketInfo comment, `whyEmpty` text). The report discloses it. Have the Architect/Gene acknowledge it.
2. **Two places edit the same fields** (confirmed) — the old Deck Intent form still edits bracket, Strategy and playgroup and can replace the Strategy text. The report asks the owner. Decide on removal in the next slice.
3. **Pre-S3 `strategy_add` has no stale-read check** (likely) — until S3 is applied, the append is read-then-write through the old function. An owner edit made between Claude's read and write could be lost. The report discloses this and the check arrives with S3. Apply S3 soon or accept the short window.
4. **Browser-only accessibility checks outstanding** (confirmed) — the focus trap wrap (Save back to Close), the exact amber-300/red-300 contrast and the 640px vs 720px phone breakpoint were not measured. Run step 2 of the Yedora test in a real browser and measure contrast.

</details>

<details>
<summary>Details</summary>

### Draft-only stored-data change with tolerant app code

The S3 draft and rollback live under `supabase/drafts/`. Nothing in `supabase/migrations/` changed. `setDeckSetup` probes for `summary, updated_by` and refuses summary, playgroup and bracket 5 with a plain message when the columns are absent. It changes nothing in that case. The window route falls back to the older fields. The draft mentions CC-26 only as a base-state note, with no CC-26 object changed.

### Add-only Strategy writes

`addDatedParagraph` keeps the owner's text byte for byte and adds a dated paragraph after a blank line. The result is capped at 4000 characters and returns null on overflow. The patch also carries `strategy_notes_base`, which S3's function uses to refuse a stale write. Before S3, that key is passed to the old function and the stale check does not exist (issue 3).

### Overlap with the Deck Intent form

`StrategyTab.tsx` only has its bracket list swapped for the shared five names, with 5 now offered. The form's other behaviour is unchanged. The Deck Intent form can still replace Strategy text, which is outside Claude's add-only rule but is the owner's own edit.

### Not tested

No save path ran against a real database, since no test account exists. Rehearsal covers the SQL. Component tests use jsdom, which has no layout, so focus wrap is untested.

</details>

<details>
<summary>File map</summary>

Full diff: `git diff main...HEAD` in the slice-1-strategy-window worktree.

- `src/components/deck-strategy/*` — new block, window, helpers and tests
- `src/app/api/decks/[id]/strategy-window/route.ts` — new GET/PUT for the window
- `src/app/api/decks/[id]/strategy/route.ts` — bracket 5, last-changed-by with fallback
- `src/lib/deck-bracket.ts`, `deck-strategy-window.ts`, `deck-strategy-window-server.ts` — rules and server reads and saves
- `src/lib/connector/**` — read order, set_deck_setup changes, wording, tests
- `src/app/decks/[id]/page.tsx`, `VersionHistoryPanel.tsx`, `StrategyTab.tsx` — mount block, controllable History, new bracket names
- `supabase/drafts/*s3*` — draft and rollback, not applied
- `docs/oracle/reports/...` — report and rehearsal evidence; other `.out` files differ only in folder path in error lines

</details>
