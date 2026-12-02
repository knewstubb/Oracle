# Review: CC-26 slice 2 (card roles, editable in the card window)

Verdict: APPROVED. No blockers.

Evidence checked (diff 5fe8296...HEAD, 9 files, no supabase, docs/oracle/decisions.md, status.md or Picklist files touched):
- Server calls: `_slot_oracle_id`, `get_effective_card_roles` and `owner_set_card_role` are called from `card-window-stored-roles-server.ts` through the admin client with `authResult.id`. No id comes from the request. The PUT route checks deck ownership and that the slot belongs to the deck before writing. Argument names and types match the contract and the draft SQL (service_role grant only).
- Identity: roles are keyed by oracle_id resolved from the slot. A slot with no match returns 422 and the window goes read-only. A scryfall_id is never passed as a card id, and `owner_set_card_role` refuses one anyway.
- Add / remove / clear: the chip x sends 'clear' for the user's own add and 'remove' otherwise. Restore sends 'clear'. Undo replays `previous.owner_effect`. These match the function's semantics.
- Merge: a text-read role shows only when no stored layer speaks about that role. A removed role stays hidden, and a baseline role replaces its guess. This is the gap in contract and spec, and it is flagged in the report (open question 1). Failed stored read shows a message plus the text guess read-only (D-030).
- Wording: "Universal roles", "Set by you", "Standard", "Worked out from card text", "You removed: X. Restore", "Saved" with Undo for 10s, and "Standard roles come from Oracle." match spec 5.1, 7.7 and section 6. The allocation terminology is not involved.
- Report exists in AGENTS.md format. The open points are marked: how stand-in and stored roles combine (Q1), and whether Undo stays (Q2). The summary names Murky Business, Rocco's Secret Sauce and Arti-facts with test steps.
- Recorded results in commit messages: new tests pass, full vitest 310 files / 0 failures, tsc only the 4 known AddToPicklist errors, eslint clean on touched files. No missing verification.

Non-blocking note: the owner summary is longer than the 2-3 sentences AGENTS.md asks for and mentions "drafts folder". It gives the test steps in its third paragraph. This is not a correctness issue.
