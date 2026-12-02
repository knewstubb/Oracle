# Review: combos-and-edhrec-scores (Gate 1 brief + Gate 2 audit)
Verdict: APPROVED. No blockers.

Evidence
- Diff 15a9cb7...HEAD touches 4 files, all under docs/oracle (brief, audit, backlog.md, backlog-details.md). No source, migration or script files. Commit message records read-only work and no build, test, database call or push.
- Brief holds all six scenarios, the never-list, new words, and owner questions Q1-Q5 with recommendation first (Q6, Q7 added). Open points are questions, not decisions.
- Audit covers every requested area with [Confirmed]/[Approximate] tags. Spellbook client: file is absent on main (deleted in 1e2dbf4); I read it at 1e2dbf4^ and both bugs are present (`u.name` at line 78, `ordering=popularity` at line 63). The audit's account is correct.
- Backlog rows (Spellbook notes, RQ-08, RQ-14, COMBO-01, EDH-01) show brief drafted, awaiting approval.
- Locked decisions (D-030, D-063, D-034/a, D-036, D-005, D-043) are cited; no challenges raised.

Non-blocking note
- Brief Q3 says Add to deck adds a "planned card". D-025 uses Sleeved/Unsleeved for owner-facing wording; worth rewording at build time.
