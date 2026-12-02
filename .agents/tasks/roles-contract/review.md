# Review: card roles and deck jobs contract (Architect)
Verdict: APPROVED. No blockers.

## Evidence
- Contract covers all seven required areas: roles per oracle_id with shared baseline and personal layer (sections 3, 4), per-deck data (3.3, 3.4), health on read with source order build, all-builds average, common guide, then strategy points (section 7, exact reads in 7.3), four Claude tools with refusal codes and plain texts (section 8), routes (section 9), slices DB-1 to DB-4 (section 11), Claude's first proposals stored only in the personal layer with a plain-words explanation (section 10, S3).
- 120-card direct limit, 121-200 to Pending, role+job on one card counting once (S9, 6.5) and one-click Undo through the log (6.3) are stated. Claude only writes Claude rows, so it never overwrites an owner value (S5).
- All eight drafts start with "DRAFT. NOT APPLIED. Needs owner approval". Every new user table has RLS enabled, a select-own policy and no write grant for signed-in users. ref_card_roles is readable by signed-in users and writable by service role only.
- Recorded results: 51, 84, 56, 52 and 12 PASS, 0 FAIL (counted in the .out files). Output files are timestamped after the last draft edit (16:15 vs 16:12). They cover second-user isolation, the append-only guard, batch Undo (all-or-nothing for Claude, partial for owner) and rollback fingerprint equality. I did not re-run them; nothing looked false.
- Brief and spec now record 7d-1 and 7d-2 as Answered (diff checked).
- git status: new files only under docs/oracle (contract, types, report, evidence) and supabase/drafts, plus edited brief and spec. No change under src/, decisions.md or status.md. Nothing committed.

## Non-blocking note
S12 gives jobs no effect on health counts (only the Plan line), while the brief's D-064 wording says strategy points and jobs adjust counts. The contract flags this as owner decision 3, so it is surfaced rather than hidden.
