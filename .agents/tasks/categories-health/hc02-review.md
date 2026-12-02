# Five categories per card, 60-character names, card window lists all (HC-02)

HC-02 raises the per-card category cap from 3 to 5 and the name limit from 16 to 60 on every save and read path. The card window now lists every category a card holds, with an edit panel for removing and adding. The first category still decides the list group, and two connector tool descriptions now say a category is where a card sits, not a role, and to use exact names. Health code is untouched by this commit, so the deck total stays separate from per-category counts. Scope rules hold: no migration, no stored-value rewrite, no edits to decisions.md or status.md, no Picklist changes, chat code kept. HC-01 shows no regression in the diff or in the recorded results.

Watch for: stored names over 60 characters or lists over 5 entries are still cut when the card window re-saves them (possible, only for data written outside the app's own paths). The new free-text name field in the card window is a coder-flagged decision the owner has not confirmed.

**Verdict**: APPROVED

## High-level view

The cap and name limit now come from one place (`categoryUtils`), and both save routes, the bulk "move category" route, the dropdown editor, the card window and the paused chat check all read from it. Over-limit input is refused with a message instead of being cut, which closes the damage path the audit found in the card window (rebuilding a list from names cut to 16).

The card window replaces its single chip with a list of every category. The first is outlined and labelled "Shown in the list". The edit panel offers Remove, a pick-list of the deck's own categories, and a free-text field with a counter. The deck's category vocabulary now includes categories held only as extras, so those names appear in pick-lists.

Connector wording is fixed in `add_cards_to_deck` and `set_card_category`. Both say a category is where a card sits, not a role, and to use exact names. They also say health reads card text, not categories, "for now". The `get_deck_health` description and the three plain lines are left for HC-05, as the report says.

<details>
<summary>Issues (3)</summary>

1. **Read-side cut can still damage unusual stored data** (possible, low) — `parseCategoriesCapped` still cuts names to 60 and lists to 5 when reading. A card whose stored list is longer (for example a comma-text list from `brew/save`) would lose entries once saved from the card window. Fine to accept for now. Optionally check a live count of cards over 5 entries or over 60 characters before HC-03.
2. **Free-text name field needs the owner's yes** (confirmed, process) — the report lists it as an open question. It lets the owner coin categories health will not know about until HC-04. Keep it only if the owner confirms.
3. **Reserved-name filter is only in the card window** (confirmed, low) — "Maybeboard", "Sideboard", "Commander" and "Companion" are blocked as extras in the card window, but the dropdown editor and the plain routes accept them. The dropdown editor's vocabulary can include "Maybeboard" or "Sideboard" because they are first categories on other cards. The deck-list save route does not refuse them. This predates HC-02, but the 5-slot cap makes more room for it.

</details>

<details>
<summary>Details</summary>

### One shared cap and a refuse-not-cut rule

`MAX_CATEGORIES_PER_CARD` (5), `MAX_ADDITIONAL_CATEGORIES` (4), `MAX_CATEGORY_LENGTH` (60) and the new `validateCategoryNames` sit in `categoryUtils`. The single-card route and the bulk route both call the validator and return 400 without writing. Route tests cover five accepted in order, a sixth refused, a 61-character name refused, and bulk refusing six in all. This matches Claude's own `set_card_category` (1 to 5, 60), so the two paths agree. The chat proposal check also takes the new 60, which is the only chat-code change and does not delete anything.

### Remaining read-side cut

Reading still goes through `parseCategoriesCapped`, which cuts entries past the fifth and names past 60. For anything written through the app or Claude this does nothing, because both refuse over-limit values. The card window rebuilds a card's list from what it read, so a card holding a stored list outside the limits would lose the excess on its next window save (possible; needs a data check to confirm any such card exists). The audit named three live names over 16 characters, all under 60, so existing data is safe on the evidence in the audit.

### Card window with several categories

The first chip is `i === 0`, so the list group still comes from the first entry and the list code is unchanged. Remove is offered only for entries after the first. The "add from deck" list excludes categories the card holds and the reserved names. The free-text path matches the deck's existing spelling ignoring case, rejects duplicates, and checks the 60 limit before saving. Tests were rewritten from the old one-chip rule, which the slice replaces on purpose. The browser check recorded four whole names, group unchanged, no overflow at 1280 and 390, and an intercepted save so no hosted write occurred.

### Deck total versus category counts

HC-02 does not touch `deck-health.ts`. The deck total is still `mainListCount` (distinct main-list cards weighted by quantity), the first category still decides main list versus Maybeboard or Sideboard through `isMainListCard`, and nothing sums per-category counts. The coder's rail check shows the same numbers as HC-01 for both test decks.

### Connector wording

`add_cards_to_deck` and `set_card_category` carry the three required points: category is where a card sits, use the exact names from `get_deck`, and no near-match such as "Card Draw". The `category` field description matches. The report notes `add_cards_to_deck` had already lost "Give every card a role category" in HC-01. The collection tools already say roles are guessed from rules text and not read from the deck's categories, so no change was needed there.

### Test coverage

Covered: category utilities, both routes, the dropdown editor, the card window (several chips, add, remove, full, long name), connector wording, and the chat proposal limit. Not tested: a stored list longer than the limits going through the window, and the reserved-name behaviour in the dropdown editor. The screen reader pass was not run.

</details>

<details>
<summary>File map</summary>

HC-02 commit 8df5673: `categoryUtils.ts` (limits, validator), `categories/route.ts` and `bulk/route.ts` (accept 5 and 60, refuse), `useDeckCategories.ts` (whole names, extras included), `CardWindow.tsx` (all categories, edit panel), `CategoryTagEditor.tsx` and `CardGroupSection.tsx` (up to four extra dropdowns), `connector/tools/index.ts` and `edit-tools.ts` (wording), `chat-card-proposals` (60 limit), related tests, the report and screenshots. No supabase, decisions.md, status.md or Picklist files changed. Full diff: `git diff main...HEAD` in the hc-01-02 worktree.

</details>
