# Review: card-tags-why-rarity

Verdict: APPROVED (no blockers)

Evidence checked against the diff, base 138ea4f to HEAD (2 commits), and the coder's recorded results in the commit messages. Suites not re-run.

- Existing Tags only: no new Tag list, pipeline or AI fill in the diff. get_deck Tags code is untouched. Tags stay readable by Claude through get_deck and search_collection.
- Why in the card modal: already at base (OverviewTab, per-slot route, 200 limit, autosave). The diff does not touch it. It stays hidden until the column draft 20261120110000 is applied, and the report says so.
- Claude fill/change: set_card_why (edit-tools.ts) writes through ai_set_card_why. Every write leaves a card_why log row (History, Undo). Undo is refused if the owner edited since (draft SQL, _ai_blocker_card_why). Rehearsal evidence: 20 PASS, 0 FAIL on a throwaway Postgres.
- Rarity and Pauper (card-printing-facts.ts, get-deck.ts): rarity comes from the printing in use (copy printing, else slot printing). pauperLegal is true when any printing of the oracle id was ever common, so a rare printing is never flagged illegal. Unknown values are omitted. A failed read gives rarity_unavailable. Tests cover this (8 passed).
- Stored data: only drafts under supabase/drafts (card_why_claude_write draft and rollback). Nothing applied. The report states two pending approvals, the apply order, and the DB-6 conflict.
- Report format: follows AGENTS.md (Role, Status, Task, Summary, Changed files, decisions, assumptions, challenges, open questions, verification). It adds one extra section, which is harmless. States clearly that stored-data changes are pending.
- Keep: not built.
- Recorded results: npm test 365 files / 4540 passed; new tests passed; typecheck and lint show only known errors that also exist on main.

Non-blocking observation (no action required for approval): setCardWhy reads the current Why just before writing and sends that as the base, so the "refused if the owner edited after you read it" guard only covers the instant between that read and the write. A Why the owner edits after Claude's get_deck can be overwritten. Nothing is lost: the old text is kept in History and Undo restores it.
