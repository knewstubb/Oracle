# CC-12: connector deck list wording aligned with deck status words

The change edits one tool description (list_decks) so cards the owner does not have are called "unowned" and states this is a count, not a deck status. It also adds a wording test, fixes a lint error (`let` to `const`), and adds the report. The deck status words (Brewing / Assembling / Playable) already matched the app's readiness rule [Confirmed: src/lib/deck-readiness.ts], and the app has no Unowned cards status or Use proxies toggle yet, so the connector correctly does not return one. The change is small and within the constraints.

Watch for: other connector descriptions still say "not owned" (possible, wording drift only); the report's open point is stated as a question about the Unowned status rather than the exact words (confirmed, minor).

**Verdict**: APPROVED

## High-level view

The list_decks description now says "original, proxy or unowned (unowned is not a deck status; it is only a count of cards)". The returned field name notOwned and the enum value not_owned are unchanged, which keeps the connector contract intact. D-059's Unowned cards state is deliberately not added, because the app does not build it yet. Following D-059 literally would make the connector disagree with the Decks page.

The diff touches only `src/lib/connector/` files and one report. Nothing is in `supabase/drafts/20261118120*`, the `_ai_*` functions, the card window or roles code, Picklist components, `decisions.md` or `status.md` [Confirmed: git diff name list]. No database change is applied.

The commit message records connector vitest 336 passed, full vitest 3819 passed with 0 failed, eslint on the connector folder clean, and tsc showing 4 known AddToPicklist errors. These results were read, not re-run.

<details>
<summary>Issues (3)</summary>

1. **"not owned" wording elsewhere** (possible) — list_deck_cards_by_ownership and get_buying_list descriptions still say "not owned" while list_decks now says "unowned". Decide whether to align them in a later slice; the test covers only list_decks.
2. **Report open point is about the status, not the exact words** (confirmed) — the report asks whether to add an Unowned status but does not ask the owner to confirm the exact wording ("unowned" vs "Unowned cards") used in the description. Add that line.
3. **"Task as received" is a paraphrase** (confirmed) — AGENTS.md asks for the handoff verbatim. Minor; the other report sections follow the format.

</details>

<details>
<summary>Details</summary>

## Deck status words versus D-059

D-059 defines three states, Unowned cards, Assembling and Playable. The app currently uses Brewing, Assembling and Playable. The coder kept the connector on the app's words, which is the safer reading of "align with the current app words". The report records the mismatch as a challenge to D-059 and does not edit the decision file, which respects the constraint.

## Report format

The report has all the AGENTS.md sections and a plain owner summary of three sentences with no code terms. It does include the owner decision (follow the app when Unowned cards is built). The changed-files list uses a backticked `let q` / `const q` note that is technical but sits outside the owner summary.

## Tests

One new test asserts the new phrase, the absence of the old phrase and the "not a deck status" text. It checks wording only, which fits a description-only change. Not tested: the other descriptions that still say "not owned".

</details>

<details>
<summary>File map</summary>

- docs/oracle/reports/2026-11-18-developer-cc12.md: new report
- src/lib/connector/__tests__/deck-status-wording.test.ts: new wording test
- src/lib/connector/tools/index.ts: list_decks description says unowned
- src/lib/connector/tools/list-decks.ts: `let` to `const`

Full diff: `git -C .worktrees/cc12-cc25 diff main...HEAD`

</details>
