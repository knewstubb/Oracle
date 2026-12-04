# Report: decks-side-rail
Role: Developer
Status: DONE
Task as received: Add a similar side rail to the Decks page as the Binders page: preset groups All/Playable/Assembling/Brewing, and a section for creating folders.

## Summary for the owner
The Decks page now has a left rail like Binders: All, Playable, Assembling, Brewing with deck counts, then a Folders section with + to create, and Manage folders to rename or delete. On phones the rail is a dropdown and tiles stay two across. No database change was needed.

## Changed files
- src/components/decks/DecksRail.tsx — new rail, phone dropdown, manage-folders window, drop decks onto folders
- src/lib/deck-library-groups.ts — filtering, counts, remembered choice
- src/app/page.tsx — rail replaces the folder chips; selection remembered (localStorage `oracle:decks:group`)
- src/components/storage/BindersRail.tsx — exports shared rail styles
- src/components/FolderChip.tsx (+ test) — removed, replaced by the rail
- tests: src/app/page.test.tsx, src/lib/deck-library-groups.test.ts

## New decisions made (need owner confirmation)
- Reordering tiles by dragging is off while any group other than All is open (was: only while a folder was open).
- Deleting a folder keeps its decks (they just become unfiled).

## Assumptions
- The existing "Group: Status" dropdown stays.

## Challenges to locked decisions
- none

## Open questions
- none

## Verification
- tsc --noEmit — clean; eslint — no errors
- vitest (src, excluding .worktrees) — 146 files passed
