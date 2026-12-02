# Review: tags-fill

Verdict: APPROVED. No blockers.

Evidence checked (diff main...HEAD, commit message results, developer report; suites not re-run):
- Draft 20261120100000 (next free after 20261119120000) and its rollback are new files in supabase/drafts/. Two new tables, ref_tag_list (40 rows, 13 broad) and ref_card_tags (PK oracle_id, tag_key, source; run_id; filled_at). Row security on, SELECT for authenticated only, ALL for service_role. Nothing existing touched. Rollback refuses while rows exist. Rehearsal: test_tags 26 PASS, test_chain 16 PASS, test_s5 34 PASS, with the earlier drafts in place.
- Mapping (src/lib/card-tags.ts) matches 5a, 5b and 5c for all 40 Tags: Scryfall slugs, the steal_control exclusion, Lands matter and Pinger dropped, nested tags not separate. The draft seed matches the code, and a test asserts it. There is one mapping source.
- Fill job: service role read from .env.local, no secrets in the diff. Inserts use ignoreDuplicates/ON CONFLICT DO NOTHING (idempotent), one run id, batches of 1000, --dry-run reads only, --undo-run removes by run id. Real run refuses if the stored Tag list differs from the code. The local-Postgres path accepts localhost only. The recorded hosted run was a read-only dry run, with no hosted writes.
- Tests: 64 pass (40 Tags, dropped/nested, oracle_id keys, idempotency, batching, undo, dry-run shape). The one full-suite failure (ImportIntentFlow) also fails on main.
- Brief: only the owner decision and a matching gate update are added. Report has all required sections, dry-run numbers and Gene's commands. Owner-facing text uses Tag/Category/Why. "Role" appears only in the report header and "service role".
- No edits to Picklist, deck rail, health, card window, connector descriptions, decisions.md, status.md or CC-26 tables/drafts. The only addition in the roles-db evidence folder is a README row for the new test.

Non-blocking note: Targeted removal gives 4,873 cards against 4,911 in section 5a. The developer applied "minus sweepers and land removal" with sub-tags and found "player burn" is not a sub-tag of removal. I could not reproduce 4,911 either, and every other Tag matches to the card. The deviation is disclosed with evidence and listed as an open question. It is a 38-card difference that a re-run can correct, so it is not a blocker. Gene should get the Architect to confirm the rule before the real run.
