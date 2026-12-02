# Review: card-tags-display (28fe701...HEAD)

Verdict: APPROVED

## Evidence
- Constraints hold. The diff has no migration, no hosted write (read queries only) and no change to decisions.md, status.md, supabase/drafts, the CC-26 tables, Picklist code or the in-app chat code. No classifier or Deck health file is changed. A connector test checks that the get_deck health block and Categories are identical with and without Tag data. Unchanged health code means the Yedora numbers (37/18/6/6/0/34) cannot move. The developer did not re-read them in the browser, which I accept given the unchanged code.
- No "role" in new owner-facing text. The new strings say Tag. The only new "role" mentions are `getByRole` in tests and a connector sentence saying the old `roles` filter is "Not the same as Tags".
- Collection Tag filter (rollup/printings routes, collection-tag-filter.ts):
  - An unknown Tag returns 400. A failed Tag read throws, so the screen shows its error state and not an empty list.
  - Without a Tag filter, the rollup and printings query paths are the same as before. With one, the copies are listed, limited to tagged cards, then paged.
  - Tag, colour, Basic and search filters combine.
- Connector: `tags` and `tags_match` are added to the search filters. Each result and each get_deck card carry `tags`, and a failed read sets `tags_unavailable` instead of an empty list. The tag filter counts as a card-fact filter, and tests cover the facts-in-tools and search paths.
- Recorded verification (read, not re-run): vitest 4374 passed with only the known ImportIntentFlow failure, tsc shows only the 4 known AddToPicklist errors, and eslint shows 0 errors. The PicklistV2 lint error is not in the changed files. A browser check was done at 1280 and 390 width.
- Screenshots exist in docs/oracle/reports/evidence/card-tags-display/: 01 desktop, 02 desktop with Sacrifice outlet picked, 03 phone sheet.
- Reports exist in AGENTS.md format: the developer report has Status, Task as received, Summary, Changed files, New decisions, Assumptions, Challenges, Open questions and Verification. The design report is also present.

## Scope note (not a blocker)
The brief I was given lists three card window items: the Tags section, replacing the editable Universal roles section, and hiding the text-reading stand-in. None of these is built. The developer's "Task as received" and the design report both record a Gene scope change on 2026-11-20: the owner asked for a full card details redesign, so card window work moved there. The card-details-modal owner spec plans the Oracle tags chips. The original owner messages do not mention the card window. I treated the recorded handoff as the approved task. I could not see Gene's original message, so Gene should confirm that the three card window items now belong to the card details redesign.

## Open item for the owner (already in the developer report)
A full 100-card get_deck can now come back in two pieces because of the 40 KB limit. Nothing is lost, and the answer says so.
