# Part B review: slice 2 (DV-04 reason + unified History)

Verdict: APPROVED. No blockers.

Evidence checked (diff main...HEAD, Part B commit 5bb312a; recorded results in the commit message and report, suites not re-run):
- Reason required on all 11 write tools through one shared field (change-reason.ts): empty, missing, over 200 characters or multi-line is refused with a message telling Claude what to send. set_deck_setup covers the slice 1 dated Strategy paragraph (strategy_add). Every tool description asks for one plain sentence.
- Stored via S4 draft only: new table ai_change_reasons (not the hold-reason column), draft 20261119110000 plus rollback in supabase/drafts, nothing applied. Thin front doors on ai_submit_change and ai_approve_pending. No _ai_plan, _ai_execute or other DB-2/DB-5/S3 function is touched; no earlier draft redefines the two wrapped functions, so those rollbacks are unaffected. test_s4.out: 38 pass, 0 fail, including rollbacks of S3, CC-25, DB-5..DB-1 with S4 applied. Earlier drafts rerun 0 fail (commit message).
- Missing table tolerated: reads return no reasons, probe via user client detects a missing table ("could not find"/"does not exist") and adds a plain reason_note. Waiting requests read the reason from the stored request, so it shows even before S4.
- UI: ClaudeReason line in ChangeRow (Recent changes and History) and PendingCard; nothing rendered when absent. History is one dialog: "Changes Claude made" (reason, Undo) then "Saved versions"; Strategy window's See in History opens it through the shared open state.
- No edits to decisions.md, status.md, Picklist or chat code. Report present in AGENTS.md format with owner summary, 5-minute test and open points.

Non-blocking notes (declared in the report, owner decisions pending):
- The literal label "Changed by Claude" is not printed; rows keep "time · Claude" with "Reason:" under the sentence.
- Reason lives in a separate table rather than a column ("column or equivalent" allowed).
- Create deck and set deck setup store the reason in a second call; failure is reported to Claude.
