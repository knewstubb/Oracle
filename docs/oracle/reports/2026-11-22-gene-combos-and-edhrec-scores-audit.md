# Report: combos-and-edhrec-scores-audit
Role: Gene (Gate 2 audit, read-only)
Status: DONE

Task as received: Gate 1 (brief) and Gate 2 (read-only audit) only, for the feature "give the owner and Claude two pieces of card data that matter for deck advice: (1) COMBOS (Commander Spellbook) and (2) EDHREC CARD SCORES (per-card inclusion and synergy for a commander)", with the owner decisions of 2026-11-22: fetch when needed and save a copy (no bulk load, no leaving Claude to fetch from the websites); combos checked per deck, "in the deck" and "one card away" (naming the missing card and whether the owner owns it), also available to Claude through the connector, with the two known Spellbook client bugs fixed; EDHREC scores for the owner's own commanders only (about 24 decks), refreshed on a schedule or on request, with owned and in-deck flags for Claude; Combos tab with automatic checking, "Checked <date>", "Check again", two sections, Add to deck when owned, and the saved list with "Out of date" plus a retry when Spellbook is down, never a spinner that does not end (D-030). Brief: `docs/oracle/briefs/combos-and-edhrec-scores.md`.

## Summary for the owner
The Combos tab is empty in practice: nothing in the app makes combos any more, and the table behind it had no rows when last counted on 6 November, so "Out of date" labels a list that probably does not exist. Commander Spellbook offers a "check this whole deck" request, so one request can give both the combos you have and the ones one card away. EDHREC card scores are not stored anywhere today. Seven questions are in the brief, the main ones being whether scores show in the app or only to Claude, and whether you are happy with EDHREC's rules about automated use.

## 1. What exists today: combos

- **Combos tab.** The tab is on the deck page (hidden on very narrow screens) and renders `CombosPanel` [Confirmed: `src/app/decks/[id]/page.tsx` lines 311 and 341]. The panel loads `GET /api/decks/[id]/combos` and expects a saved list shaped `{ combos: [{ cards[], result, bracket? }] }`. With a 404 or an empty list it shows "No combos documented yet. Ask Kiro to analyze this deck for combo lines." (the chat it points to was removed). With a list it shows "Combo Lines (N)" plus a hard-coded "Out of date" label [Confirmed: `src/components/CombosPanel.tsx`]. The label is not computed from any date.
- **Saved combos table.** `deck_combos`: one row per deck (`deck_id` primary key), `content` as text holding the JSON, `user_id`, `generated_at` [Confirmed: `supabase/reconciliation/pre-ledger/outer-migrations/001_initial_schema.sql` line 297; types in `src/types/supabase.ts`]. Own-row security rules were added 2026-11-16 [Confirmed: `supabase/migrations/20261116100000_rls_own_row_policies.sql`].
- **Who writes it.** Nobody in the current code. A search of `src`, `scripts` and `supabase/migrations` finds only the read route [Confirmed]. The old writers (Upgrade tab, chat tool `mtg_combos_search`, old scripts) were removed in commits `e6d09e5`, `5c91130` and `1e2dbf4` [Confirmed: `git show`]. The feature inventory still says "written only by old scripts" [Confirmed: `docs/oracle/feature-inventory.md` row 98].
- **What the hosted table holds.** Baseline on 2026-11-06 was 0 rows in `deck_combos` [Confirmed: `docs/oracle/archive/vector-trial-2026-11/reports/2026-11-06-architect-v02-kickoff-checks.md`]. I made no database call today, so this is not re-checked. The owner's "frozen July data" is therefore unconfirmed: the tab probably shows the empty message, not a list with the label. A read-only row count should be the first step of the build.
- **Route safety gap.** The route uses the admin client, checks only that someone is signed in, and looks up the deck by id with no `user_id` filter [Confirmed: `src/app/api/decks/[id]/combos/route.ts`]. Any signed-in user could read any deck's saved combos by guessing the number. Harmless with one user, but it contradicts "never another user's data" and blocks a public version. The new version must filter by the signed-in user.
- **Spellbook client.** The file named in the backlog, `src/lib/spellbook-client.ts`, **no longer exists on main**. It was deleted in `1e2dbf4` (chat removal) and can be read at `1e2dbf4^` [Confirmed: `git log --all -- src/lib/spellbook-client.ts`]. The backlog line is stale. Nothing else in the app calls Spellbook. Both bugs are real; I confirmed each against the live API:
  1. **Wrong field for card names.** The client read `uses[].name`. In the API each `uses` item is `{ card: { name, oracleId, … }, quantity, zoneLocations, … }`, so the name is `uses[].card.name`. The old code returned blank names [Confirmed: one live call to the variants list for "Sol Ring"].
  2. **Least popular first.** The client asked for `ordering=popularity`, which is ascending. Live check: that order starts with combos of popularity 0, while `ordering=-popularity` starts with 372,286 and 46,679 [Confirmed: two live calls].
  - Also found: no timeout, no handling of `429 Too Many Requests` (Spellbook asks clients to handle it), and it looked up one card at a time, so a 100-card deck would need up to 100 requests. The `description` field holds the step-by-step instructions, not the result. The plain-words result ("Infinite colorless mana") is `produces[].feature.name`.
- **Better request for a whole deck.** Spellbook has `find-my-combos`: send the deck's cards and commander(s) and get back `included` (every card present), `almostIncluded` (one card missing, within the deck's colours), and separate lists for "one card missing but needs another colour" and "by changing commander". A test with Basalt Monolith and Sol Ring returned 0 included and 2 almost-included (for example Basalt Monolith + Forsaken Monument, "Infinite colorless mana", popularity 68,191) [Confirmed: one live call]. Limits in its published description: up to 600 main cards and 12 commanders. Paging behaviour for large result sets is not verified and must be checked in the build. The `estimate-bracket` request exists too (see section 8).
- **Scripts.** None for Spellbook on main [Confirmed: `scripts/` listing]. The only EDHREC-and-commander scripts are in section 2.
- **The 106,266-combo trial.** The trial loaded 106,266 combos and 378,470 card slots (V-13) into three trial tables (`ref_combo_variants_trial`, `ref_combo_pieces_trial`, `ref_card_embeddings_trial`) [Confirmed: `docs/oracle/backlog-details.md` V-13; `docs/oracle/archive/vector-trial-2026-11/contracts-drafts/vector-trial/20261106120000_vector_trial_tables.sql`]. It ended NOT A GO on 2026-11-09. On 2026-11-10 the owner approved removal and ran the SQL: the three trial tables, the similar-cards function and the vector extension were dropped from the hosted database, and the code branches were deleted [Confirmed: `docs/oracle/backlog-details.md` "Vector recommendation trial" section]. What remains is the archive (reports, the draft migration, grades, scores) and the 450 rows in `ref_build_cards`. I did not read the trial's combo reports; the trial's one positive result was that 14 of 23 combo-only cards graded 2 or higher [Confirmed: archive README].
- **Bulk file exists, not chosen.** Spellbook publishes every combo as one file (`variants.json.gz`) for people who want all of it. The owner chose not to bulk load, so it is not used [Confirmed: owner decision 2026-11-22; Spellbook API description].

## 2. What exists today: EDHREC

- **Client.** `src/lib/edhrec-client.ts` reads EDHREC's undocumented public JSON (`json.edhrec.com`): the commander page (card lists with synergy, deck counts, inclusion worked out as decks over potential decks) and the average deck. Requests are at least 100 ms apart across the process, time out at 10 s, retry twice (500 ms, 1.5 s) on 429 and 5xx; 404 or 403 means "not found"; any other failure is `EdhrecUnavailableError`, which callers must never cache [Confirmed: `src/lib/edhrec-client.ts`]. User-Agent is `TheOracle/0.1.0`.
- **Unused chat helpers.** `getCommanderTopCards`, `getCommanderStaples` and `formatEDHRECResponse` in the same file return name, synergy, inclusion, deck count and card type per card. Nothing outside the file calls them since the chat was removed [Confirmed: grep of `src`]. They are the natural base for the new scores.
- **Commander targets and Deck health.** Deck health looks up a commander's typical numbers lazily, when a deck is checked, and saves them in `ref_commander_role_targets` (shared, same for every user; fresh for 14 days when ok and 7 days when thin or not found; a failed refresh serves the last saved row marked "may be out of date" and failures are never saved) [Confirmed: `src/lib/commander-targets-server.ts`, `src/lib/commander-targets.ts`, migration `20261111120000_ref_commander_role_targets.sql`]. Its `cards` column keeps name, roles and inclusion for non-land cards but **no synergy**. This is the pattern the owner described ("fetch when needed and save a copy") and is already in use.
- **The connector does not save that cache.** Claude's Deck health call reads the saved row if fresh, else works the numbers out live and does not save, because connector tools only hold a select-only database handle [Confirmed: `src/lib/connector/deck-health-loader.ts` header and `connectorTargetsProvider`]. A connector tool that fetches and saves needs a deliberate, narrow write path (see section 6).
- **Build tables.** `ref_commander_builds` (one row per commander and theme; 1,885 builds on 2026-11-06) feeds the build picker and the deck "build" routes [Confirmed: `src/app/api/commanders/[id]/builds/route.ts`, `src/app/api/decks/[id]/build/route.ts`] and Deck health's fallback numbers. `ref_build_cards` (the cards per build) held **0 rows on 2026-11-06 and 450 rows on 2026-11-20** (3 builds, loaded by the trial) [Confirmed: archive v02 report; `docs/oracle/reports/2026-11-20-architect-tag-frequency-proposal.md`]. The tag pass of the sync created the builds; the card pass (theme sub-pages, top 100 by inclusion, one request per build at 200 ms spacing, commanders with 300+ decks by default) was apparently never run at scale [Approximate]. Why the table was empty is recorded as unknown in the earlier report. The 1,885 builds also include commanders the owner does not play, which is part of why filling every build is a poor fit.
- **Other EDHREC tables.** `ref_edhrec_recommendations` (commander, card, synergy, inclusion, deck count, position; shared, read-only for signed-in users) exists in the hosted database with **0 rows** and nothing in `src` reads or writes it; a comment in `scripts/sync-edhrec-data.ts` line 544 wrongly says it was removed [Confirmed: grep; migration `20260805195645`; 2026-11-20 report counts]. `ref_commander_cards` holds 11,082 rows of card role and position with no scores [Confirmed: `src/types/supabase.ts`; v02 report]. A local snapshot (`data/commander-context`, dated 12 Sep 2026, 1,885 builds, 94,250 rows) has no link from builds to commanders and is not an up-to-date source [Confirmed: 2026-11-20 report].
- **Scripts and schedule.** Several one-time and sync scripts exist (`sync-edhrec-data`, `sync-user-commanders`, `sync-edhrec-builds`, `sync-commander-rankings` and others) [Confirmed: `scripts/`]. The weekly "Sync EDHREC Data" and daily "Sync Commanders" GitHub workflows were switched off with owner approval [Confirmed: `docs/oracle/backlog-details.md` T-43]. The only scheduled job in the app is the daily price refresh on Vercel [Confirmed: `vercel.json`]. So today nothing refreshes EDHREC data on a schedule.
- **Caching summary.** Only commander typical numbers are cached (above). Scores per card are not stored for any of the owner's commanders.

## 3. What the Claude connector offers today

- Read tools (select-only handle, every query carries the owner's user id [Confirmed: `src/lib/connector/tools/common.ts`]): collection summary, search collection, list decks, get deck, get deck health, list deck cards by ownership (proxy or not owned), buying list, change status, recent changes. Edit tools add cards, remove cards, move to Maybeboard, set categories, create a deck, set deck setup, set the one-line why, add a card to the collection, sleeve a free copy, swap a proxy for an original, make a proxy, request a card move, and undo [Confirmed: `src/lib/connector/tools/index.ts`].
- A new tool must be registered explicitly and fails the snapshot test until the connector contract is updated [Confirmed: comment in `src/lib/connector/tools/index.ts`]. A contract for this feature is needed next to the other `claude-connector-*` contracts.
- Read tools are marked "closed world" (no outside calls). A tool that may call Spellbook or EDHREC would be marked open-world.
- **Where the new tools fit.** (a) A deck-combos read: input a deck; output the "in the deck" and "one card away" lists, each missing card with the owner's ownership status (owned and free, owned and in another deck, or unowned, worked out fresh from the collection), the date checked, and an "out of date" flag. (b) A commander-card-scores read: input a deck or commander, with a limit and filters for "missing from the deck", "owned" and "not owned"; output each card's inclusion, synergy, owned, in deck, and the date saved. Both reuse the existing "owned" and "in deck" logic behind list-deck-cards-by-ownership and get-deck.

## 4. How the data should be stored and refreshed

| Data | Whose | Where | Freshness |
|---|---|---|---|
| Combo check result for one deck | One user's (depends on that user's deck) | The existing per-user combos table, with a new shape (list, date checked, and a short fingerprint of the deck's main-list cards at the time) | Re-check when the fingerprint no longer matches (the "deck changed" rule); Check again on demand; no time limit unless the owner chooses one (brief Q2) |
| "Do you own it", "in deck" | Computed at read time | Not saved | Always fresh |
| EDHREC card scores for a commander | Shared reference data (public, the same for every user) | The existing, empty `ref_edhrec_recommendations` (fits: synergy, inclusion, deck count, position, updated date), plus a per-commander "last fetched" mark | 14 days (matches Deck health), refreshed on request or by a scheduled job |

- **Shared versus per user.** Spellbook's combos are public and the same for everyone, but a combo check answers "this deck", so the result is per user and the Spellbook data itself is not copied into Oracle. EDHREC scores are public reference data and are shared, like the commander targets; no user id.
- **Why not a shared combo cache.** Without a bulk load there is no list to cache. A per-deck result is enough for one user; if a public version needs it, a shared cache of individual combos can be added later.
- **Stored-data changes needed (described only; no migration written).**
  1. *Combos:* change the saved shape in the per-user combos table (add "checked at" and "deck fingerprint" columns; keep `user_id`; the existing `generated_at` may serve as the date). Additive and small. **Needs owner approval and a rehearsal on a throwaway copy of the database before the hosted one**, per the process.
  2. *EDHREC scores:* probably **no structural change**, since the table exists. Possible additions: a "fetched at" per commander (a small new table or a column), and a way to hold a partner pair (the table points at one commander row). Writing rows to the hosted table is a **hosted write that needs the owner's approval** (the same condition as RQ-08), with a rehearsal on a throwaway copy first. The owner's "about 24 commanders" is roughly 24 requests per refresh at about 100 rows each, so under 3,000 rows [Approximate].
  3. *Old saved combo rows:* the old text format is unreadable by the new tab. Recommend ignoring (not deleting) them; the first check overwrites a deck's row. Deleting rows is a destructive operation and needs explicit approval (AGENTS.md rule 5).
  4. *Connector write path:* if Claude can trigger a check or a refresh (brief Q6), the connector needs a narrow write permission limited to these two cache tables. Today it has none. No access to the collection or decks changes.
- **Refresh options for scores.** (a) Lazy: fetch when a deck's scores are asked for and the saved ones are older than 14 days (the Deck health pattern, no schedule needed). (b) A weekly Vercel scheduled job for the owner's commanders. Recommend (a) plus a "refresh now" request, because (b) adds a job to maintain for about 24 small requests.
- **Which commanders.** The decks table has an `is_active` field, but the vocabulary says there is no Active or Inactive switch anywhere, so it is not a usable "owner's commanders" list [Confirmed: `src/types/supabase.ts`; `docs/oracle/specs/vocabulary.md` section on deck status]. Using every deck with a commander avoids it (brief Q4).

## 5. Request limits and politeness

- **Commander Spellbook.** Published guidance (the schema's description at `backend.commanderspellbook.com/schema/`): do not export the whole dataset through the API; make sparse, unauthenticated requests, "a few HTTP calls per user interaction"; name the service in the User-Agent; 80 requests per minute "should be a safe rate"; handle 429; credit and link back to commanderspellbook.com [Confirmed: read from the schema]. One whole-deck request per check, with a timeout, a 429 pause and a named User-Agent, fits. I did not find a separate terms page for the API; whether commercial or public use needs more is **unclear**. The Combos tab will carry the credit link.
- **EDHREC.** There is no documented public interface (`edhrec.com/api` is a 404, and `json.edhrec.com` answers 403 for its robots file) [Confirmed: three live calls]. `edhrec.com/robots.txt` disallows only article-preview and deck-preview paths. The site's Terms of Service grant access "solely for your own personal, noncommercial use" and forbid using "software or automated agents or scripts … to generate automated searches, requests, or queries to the Site" [Confirmed: `edhrec.com/terms`, read once]. Oracle's existing use (Deck health, the sync scripts) is in tension with that clause. Single-user, low-volume use is a modest risk; a public multi-user version is a real one. Recommend: few, slow, one-at-a-time requests, no refresh of the same commander within 14 days, and ask EDHREC for permission before any public version. This is brief Q7 and links to open item O-002.
- **Our own limits.** The existing EDHREC client keeps requests at least 100 ms apart and retries on 429 and 5xx. For a 24-commander refresh a gap of 1 second or more would be kinder and costs about 30 seconds in total; recommend raising it for this job.
- **Calls made during this audit (all read-only).** Spellbook: schema page, root index, and variants list for "Sol Ring" in both orders (2 calls), plus one find-my-combos query with two cards. EDHREC: robots file for the site and for the JSON host, the terms page, and the API address. Total 11 requests (the schema and terms pages were each fetched twice); none wrote or changed anything.

## 6. Locked decisions touched

- **D-030** (loading, failed and stale states explicit): governs the Combos tab states and the Claude "out of date" flag. A failed check must never read as "no combos" or "unowned". Consistent with the brief.
- **D-063** (Claude through the connector is the advisor; chat paused; nothing blocks or filters suggestions because of bracket): the combo tools must not refuse or filter by bracket. The empty-state text "Ask Kiro to analyze this deck" points at a removed chat and must go.
- **D-034 / D-034a** (Claude changes are undoable; connector limits): a combo check is not a deck change. Add to deck is a normal owner action; Claude adding the missing card keeps the existing rules. A new narrow cache-write path for the connector is not covered by D-034a and should be recorded if approved.
- **D-036(b)** (ask before including an infinite-combo package when the owner's preference is unknown): applies when Claude proposes a "one card away" infinite combo. Add to the connector tool description.
- **D-005** (Maybeboard is a separate relation; ignored when filtering "already in deck", owner answer 2026-11-06): combos count main-list cards only.
- **D-043** (shared vocabulary is locked): new words must be added to `vocabulary.md` only with owner approval. One conflict to settle: the vocabulary says the Out of date notice offers "Last checked 10:42 + Refresh", while the owner chose "Checked <date>" and "Check again" for this tab. Recommend the owner confirms the Combos tab wording as an intentional exception, or the vocabulary entry is updated.
- **O-002** (open: external API rate limits, multi-user): not locked, but the scores slice should not close it.
- **Allocation terminology convention** (not a decision): "Claimed by <deck>" is the status and "Sleeve" the action; no "claim" or "pull" wording in the one-card-away rows.
- Challenges to locked decisions: none.

## 7. What will be deleted when the new version ships

- The old empty-state text and the hard-coded "Out of date" label and old combo list shape in `CombosPanel` (replaced, test id `combos-out-of-date` and the e2e "combos tab loads" check updated) [Confirmed: `src/components/CombosPanel.tsx`; `tests/e2e/oracle-smoke.spec.ts` line 243].
- The old combos route that returns the raw saved text (replaced by one that checks the deck and filters by user).
- The unused chat helpers `getCommanderStaples`, `formatEDHRECResponse` and the text formatting around them in `edhrec-client.ts`; `getCommanderTopCards` is reused or renamed.
- The false comment about `ref_edhrec_recommendations` in `scripts/sync-edhrec-data.ts`; the stale `spellbook-client.ts` line in the backlog; feature-inventory row 98.
- Old `deck_combos` rows: not deleted (see section 4, point 3). Nothing from the closed trial needs deleting; it is already removed.
- Not deleted: the switched-off GitHub sync workflows and old scripts (the owner's 2026-11-22 answer keeps old one-time scripts).

## 8. How combos could later feed the bracket check (RQ-14), not built now

- Each Spellbook combo carries a bracket tag and a card count. If the saved combo check keeps those two fields for every "in your deck" combo, RQ-14 can count two-card combos from the saved result with no second request, and can say "cards imply at least Bracket N". Cost now: two extra fields in the saved list.
- Spellbook also has `estimate-bracket` (send a deck, get a bracket tag, classified cards such as Game Changers, and the combos behind the estimate). It might supply the whole RQ-14 answer in one request. I did not call it; it lists optional sign-in methods and its authentication needs are unchecked. RQ-14 still has to apply the owner's rule that the cards only prove a minimum bracket.
- RQ-14 stays unbuilt and keeps its own brief; D-063 (nothing is blocked because of bracket) still applies.

## Changed files
- `docs/oracle/briefs/combos-and-edhrec-scores.md` — Gate 1 brief (new)
- `docs/oracle/reports/2026-11-22-gene-combos-and-edhrec-scores-audit.md` — this audit (new)
- `docs/oracle/backlog.md` — combos and EDHREC lines marked brief drafted, awaiting approval
- `docs/oracle/backlog-details.md` — Spellbook note, RQ-08, RQ-14 and the Spellbook notes updated; new rows COMBO-01 and EDH-01

## New decisions made (need owner confirmation)
- None taken. Seven open points are in the brief as owner questions (Q1 to Q7).

## Assumptions
- "About 24 decks" is the owner's figure; I did not count decks (no database read).
- Maybeboard cards do not count toward a combo (owner answer 2026-11-06).
- Spellbook's whole-deck request returns the owner's one-card-away combos well enough at 100 cards; paging and size need a check in the build.

## Challenges to locked decisions
- none

## Open questions
- Is the hosted combos table really empty (last counted 6 Nov)? A read-only count is the first build step.
- Can the connector get a narrow permission to save checks and scores? (brief Q6)
- EDHREC's rules on automated requests (brief Q7).
- Does `find-my-combos` need a login at higher volumes, and how does it page? Unverified.

## Verification
- Read-only code and document reads in the worktree (git, grep, file reads) — as cited above.
- 11 read-only requests to public sources (list in section 5) — all answered; Spellbook confirmed both client bugs and the whole-deck request; EDHREC terms read.
- No build, test run, migration, database call or write — none run.

## Owner answers recorded 2026-11-22
All seven brief questions answered and Gate 1 APPROVED (see the brief). Note: EDHREC permission must be asked before any public multi-user version; for now requests are few, slow, sequential, with identifiable polite headers if supported.
