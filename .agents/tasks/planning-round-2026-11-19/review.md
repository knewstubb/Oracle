# Review: planning round 2026-11-19 (deck page, Strategy window, card Tags, Claude change reason)

The planning round delivers every item a) to f) as docs, a mockup and status-file updates only, and I found nothing that contradicts the owner direction or its out-of-scope list. One small inconsistency remains (21 vs 22 decks). **Verdict**: APPROVED

Watch for: the spec says "all 21 decks today" while the audit, brief and slice plan say 22 (likely, minor, doc-only). The slice plan reorders the owner's suggested slices; this is disclosed and marked as a recommendation.

## High-level view

The diff has 13 files, all under `docs/oracle/`: audit, conflict list, three Gate 1 briefs, a Designer spec with an HTML mockup, a slice plan, two reports, and edits to `status.md`, `backlog-simple.md` and `vocabulary.md`. No code, migration, supabase file, chat deletion or Picklist change is present (confirmed by the name-only diff). `decisions.md` and the card-roles spec are not in the diff (confirmed).

Every document is labelled as a draft or proposal awaiting owner approval. A grep for "approved" finds only "awaiting approval" or "nothing is approved by being written" wording. CC-26 is added to `status.md` as "Proposed, awaiting owner approval: partly superseded by DV-02 and RQ-12" with status "PARTLY BUILT; proposed to be partly superseded" (confirmed).

Vocabulary: Tag, Category and Why are added to `vocabulary.md` section 13, marked "PROPOSED additions, awaiting owner approval", with "role", "job" and "strategy point" retired for new documents only. The spec uses the three words consistently. Older rows in `status.md` still say "role" in legacy text, which is expected.

Open questions in the slice plan, the three briefs and the conflict list each give the recommendation first, then the alternative and trade-off.

<details>
<summary>Issues (2)</summary>

1. **Deck count mismatch (likely, minor)**: the spec's empty-state row says "all 21 decks today", while the audit confirms 22 live decks and the brief and plan say 22. Align the spec to 22 (or drop the number) at the next edit.
2. **Slice order differs from the owner's suggestion (informational)**: the plan moves DV-04 to second and Tags to fourth, and says so explicitly with reasons and what changes. The owner should confirm; no change needed to the documents.

</details>

<details>
<summary>Details</summary>

## Deliverable coverage

a) Audit: covers deck fields and mapping, bracket empty on all decks, Why/Keep (not existing, new columns), History versus recent changes (different screens), chat dependencies including the new-deck brewing chat, Game Changers (a Scryfall flag, dropped by the stored copy), tag coverage on 2,832 cards, and drafts of stored-data changes, with live queries read-only (confirmed from the audit text and commit message).

b) Conflict list: covers D-060, D-a to D-d, Q4 to Q6, Q8, Q10, the daily-use "never push past target" answers, and the DB-6 draft, recommendation first, with decisions.md untouched (confirmed).

c) Briefs: `deck-page-left-rail-and-strategy.md`, `card-tags-and-deck-slot-why.md`, `claude-change-reason.md`. DV-03 is scoped in the audit and the plan.

d) Spec `deck-rail-strategy-tags.md` and mockup `deck-rail-strategy-tags.html`. The mockup source contains the empty, set, bracket-exceeded, loading, failed and offline states, the card details with Tags, Category, Why and Keep, a phone layout and accessibility hooks (dialog markup, 44px targets). The coder's commit message records a Playwright run of every state with 0 console errors. I did not re-run it, as instructed. The spec states a five-chip cap with searchable remainder, a 64px phone row, focus return, the colour-not-alone rule and 44px targets. The spec's contrast-ratio and focus-trap wording was not individually traced.

e) Slice plan: present, recommendation first, with dependencies, and deviation from the owner order disclosed.

f) `status.md` and `backlog-simple.md`: IDs DV-01 to DV-04, RQ-12, RQ-01, RQ-10 and CC-26 updated, all as "awaiting owner approval, not built".

## Out-of-scope check

No bracket-based blocking, filtering or refusing appears anywhere. The briefs and spec state it as a binding "never", and the spec lists "restricted", "limited" and "only suggest" as unused copy. The EDHREC picker and category manager stay in place. Claude-set health targets are dropped, not built. EDHPowerLevel is not used. The bracket warning is deferred to RQ-14 (slices ship with an empty warning area), which matches the owner's dependency statement.

## Tests

The commits record docs-only work with no builds or tests run, and the briefs add no code to test. I did not re-run anything.

</details>

## File map

<details>
<summary>Files changed</summary>

- `docs/oracle/reports/2026-11-19-architect-audit.md`: read-only audit
- `docs/oracle/reports/2026-11-19-architect-conflict-list.md`: conflicts with locked decisions
- `docs/oracle/briefs/deck-page-left-rail-and-strategy.md`, `card-tags-and-deck-slot-why.md`, `claude-change-reason.md`: Gate 1 drafts
- `docs/oracle/specs/deck-rail-strategy-tags.md`, `docs/oracle/mockups/deck-rail-strategy-tags.html`, `reports/2026-11-19-designer-...md`: Gate 3 proposal
- `docs/oracle/plans/2026-11-19-deck-page-tags-slice-plan.md`: slice order
- `docs/oracle/reports/2026-11-19-gene-planning-round.md`: close-out report
- `docs/oracle/status.md`, `backlog-simple.md`: IDs and statuses
- `docs/oracle/specs/vocabulary.md`: proposed section 13

Full diff: `git diff main...HEAD` in the worktree.

</details>
