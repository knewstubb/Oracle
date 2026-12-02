# Review: default-category-rule

Verdict: APPROVED. No blockers.

Evidence:
- Single shared rule: `defaultCategoryForTypeLine` in src/lib/type-line.ts (land first, front face, Group: Type order). `deriveDefaultCategory` and the Moxfield helper are one-line wrappers around it, so there is no second copy.
- Add-one route, batch route, chat-proposal confirm: the stored `default_category` guess is no longer read. All three derive from the type line. Batch also falls back to the printing's type line.
- Connector `add_cards_to_deck`: an explicit category is kept as given. A card with no category gets its type's category, and "Other" only if the lookup fails.
- Existing rows are not rewritten. No migration, no supabase files, no card-window, CardWindow, Picklist, decisions.md or status.md changes in the diff. Archidekt/ManaBox/Moxfield imports already used the shared rule, and upgrade/apply and brew/save were left alone (null and explicit categories).
- Tests cover Artifact Land (both formats), Legendary Artifact // Legendary Artifact Land, Creature // Land, Instant // Land, plain Creature, Basic Land and Artifact Creature, plus connector and chat expectations.
- Commit message records full vitest (only the known ImportIntentFlow failure), tsc (only the known AddToPicklist errors) and eslint on touched files (clean). Not re-run.
- Report follows the AGENTS.md format, gives before/after per path, reports the slice 8 overlap and has a plain owner summary with two examples.

Non-blocking notes: "Task as received" in the report is a paraphrase, not verbatim. The commit message does not say the failures were compared against main.
