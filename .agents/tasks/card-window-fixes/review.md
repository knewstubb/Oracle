# Review: card-window-fixes

Verdict: APPROVED. No blockers.

- Item 1: Every type grouping and sorting path goes through primaryType in type-line.ts (Group: Type, Sort: Type, DeckEditor, connector summary, deck-normalizer). The one place that did not follow it, Deck health countDeckTypes, now gives Land priority. Tests cover Artifact Land, Artifact, Land, Snow and legendary variants. The card window role chips still list both types. The report says the saved category "Artifact" is what shows under Group: Category (6 cards, 2 decks) and asks before changing it.
- Item 2: The role Undo and its 10-second timer are removed. "You removed X, Restore" and the add, remove and restore actions remain. The Category Undo is unchanged, which the report flags and the task allows.
- Item 3: save() updates the cached roles at once (applyOwnerAction), saves in the background, and restores the earlier state on failure with "Couldn't save that change, so it was put back." plus Try again. The final invalidate re-reads once the last pending save finishes, so overlapping edits end consistent. The report gives before and after measurements.
- Item 4: The box shows one chip and one "Category" select with the heading and hint wording requested. changePrimary keeps stored secondary categories, so no data is altered. The report states 0 of 1917 deck cards have secondary categories.
- Constraints: No database objects, Picklist components, decisions.md or status.md are touched. The report follows the AGENTS.md format with a plain owner summary and retest steps. Wording follows the terminology convention.
- Verification, from the commit message: full vitest has only the known ImportIntentFlow failure, tsc shows only the 4 known AddToPicklist errors, and eslint shows 0 errors on touched files.
