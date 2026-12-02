# Running notes for the final report (combos slice 1)

## Step 1 (design update, 2026-11-22)
### Vocabulary conflicts (vocabulary.md NOT edited, needs owner approval, D-043)
- "Open" (allocation convention, owner Q5) vs "Available" (vocabulary section 3 and the Cards tab). Combos uses Open. Backlog item POLISH-02 added to align the Cards tab later.
- "Claimed by <deck>" (brief, convention) vs vocabulary "Unavailable" plus reason "In <deck>". Combos follows the brief.
- "Planned" and "In deck" (vocabulary placement words): chips on combo cards say Original / Proxy / Planned. "In deck" is not a chip because the section heading "In your deck" says it; the vocabulary expresses In deck as a filled badge shape plus the copy type (Original/Proxy). Planned keeps the vocabulary's outline shape (dashed here) with a dashed-ring icon (D-012 needs an icon; the vocabulary gives Planned none). Icons check, dashed ring and list are new in the mockup only.
- "On your Maybeboard" chip is new wording (not in vocabulary).
### Assumptions
- A Maybeboard missing card shows its ownership chip plus the "On your Maybeboard" chip, and Add to deck only when owned (Open or Proxy), per the earlier "owned only" approval. Q4 text did not say what to do for an unowned/Claimed Maybeboard card.
- Maybeboard Add/Undo copy: "Moved Mana Crypt to Prosper as Planned." / "Moved Mana Crypt back to the Maybeboard." / "Couldn't move Mana Crypt. Nothing was changed." / "Couldn't undo. Mana Crypt is still Planned in Prosper."
- Plan says answers dated 2026-11-26; the task prompt says 2026-11-22. Docs use 2026-11-22.
- Mockup checked only with `node --check` on its script, not clicked in a browser in this step.
### Challenges
- none so far
## Step 2 (apply, 2026-11-22)
- Applied 20261122130000_deck_combo_checks to the hosted database (Supabase tools available, no blocker). Rolled-back smoke test passed first, table absent afterwards; then applied; read-only check: table empty, RLS on, 1 select policy, anon no access, signed-in users read only, only the server key can save. Old deck_combos untouched (0 rows). EDHREC scores draft (20261122140000) left in drafts, not applied.
- Latest hosted migration before this: deck_order. Hosted version numbers use apply time (deck_order is 20261125015400 hosted vs 20261122120000 in the repo); no renumber needed locally.
## Step 7 browser check (2026-11-22, second test account)
Ran the worktree on port 3100 (webpack mode: Turbopack refuses the symlinked node_modules in the worktree). Second account only. Test data left in that account: decks "ZZ Combos test deck", "ZZ Other deck", "ZZ Empty combos deck"; 5 collection copies (Basalt Monolith, Rings of Brighthearth, Power Artifact, Hullbreaker Horror, one Forsaken Monument proxy).
### Gotcha (not a bug in the slice)
- The owner's shell has LOCAL_AUTO_LOGIN_EMAIL/PASSWORD set, so a dev server started from it signs in as the OWNER automatically, even with the variables deleted from .env.local. Started the server with those two variables unset. Anyone running browser checks must do the same.
### Passed
- First check, loading: skeleton cards plus "Checking…" button (screens 01, 02). Result lists "In your deck" (2) and "One card away" (22).
- Saved list on reopen shows at once (03); auto re-check ran because the deck changed (04).
- Chips on every card: Original, Planned (dashed), Proxy, Open, Claimed by ZZ Other deck, Unowned, On your Maybeboard (04, 05).
- Add to deck, Maybeboard card (Power Artifact): moved to Planned, toast "Moved … as Planned." with Undo; Undo put it back on the Maybeboard with Open chip (05-08).
- Add to deck, plain card (Forsaken Monument, proxy): toast "Added … as Planned. Sleeve it when you are ready."; Undo removed it (09, 10).
- Check again: saved list stays visible while "Checking this deck…" (11, 12).
- Spellbook down (server address pointed at a dead host, reverted afterwards): with a saved list: "Out of date · Checked 1 Dec", amber notice, list kept, Try again (13). With no saved list: "Couldn't check combos", never "No combos" (14). Recovery after restoring the address worked.
- Empty result: "No combos found for this deck." (15).
### Untested
- Mobile width (Combos tab is hidden below the sm breakpoint by design).
- Failed Add to deck / failed Undo (error toasts), the 20 second hard stop, the cooldown (quiet) path, "Show 12 more" expand.
- Claimed card as a missing card has no Add to deck button; not clicked further (no Sleeve action on Combos in slice 1).
### Observations (no fix needed)
- Success toasts appear slowly in dev because of "Compiling…" on first use; the actions themselves worked.
- Console shows manifest.json syntax error on every page: unrelated to combos.
### Bugs
- none found in the Combos tab.
## Step 7 tester run (2026-11-22)
No review.json existed. Existing tests already cover every area asked; no new tests added.
Before (main baseline) -> after (worktree): npm test ~3797 pass, 10 skipped -> 3895 pass, 10 skipped, 0 failed. tsc 0 -> 0 errors. lint 1 error (PicklistV2) -> 1 error (same file), 183 warnings. Connector tests 490 pass -> 509 pass, 4 skipped. Build: passed with `next build --webpack` (default Turbopack fails: worktree node_modules is a symlink).
Untested: real Spellbook network calls (mocked), cooldown/20s stop only via fake timers, mobile width (tab hidden below sm by design).
