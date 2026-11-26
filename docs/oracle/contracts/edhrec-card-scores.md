# Contract: EDHREC card scores
Architect, 2026-11-22. Brief (Gate 1 approved): `docs/oracle/briefs/combos-and-edhrec-scores.md`. Audit: `docs/oracle/reports/2026-11-22-gene-combos-and-edhrec-scores-audit.md`. Types: `docs/oracle/contracts/combos-and-edhrec-scores.types.ts`. Stored data: `supabase/drafts/20261122140000_edhrec_card_scores.draft.sql`. Claude tools: `claude-connector-combos-and-edhrec-scores.md`. **Nothing is built and nothing is applied. Scores have no screen in the app (owner answer Q1).**
## 0. Plain words
For each commander the owner plays, Oracle saves EDHREC's list of cards with two numbers: **inclusion** (share of that commander's decks that play the card) and **synergy** (how much more often it appears with this commander than with others). The list is public and the same for everyone, so it is shared. Claude reads it and adds, from the owner's own collection, whether the owner owns each card and whether it is in the deck.
## 1. What exists today
- `src/lib/edhrec-client.ts` reads EDHREC's undocumented JSON, spaced at least 100 ms apart, with 10 s timeout, two retries, User-Agent `TheOracle/0.1.0`; `parseCommanderPage` returns name, header, type, synergy, deck count, potential decks and inclusion per card [Confirmed: file]. `getCommanderTopCards`, `getCommanderStaples`, `formatEDHRECResponse` are unused since the chat was removed [Confirmed: audit section 2].
- Deck health caches the commander's typical numbers in `ref_commander_role_targets`, keyed by EDHREC slug, shared, no synergy [Confirmed: migration `20261111120000`; audit section 2]. Same pattern as here.
- `ref_edhrec_recommendations` exists, 0 rows, nothing reads or writes it [Confirmed: audit section 2]. Not used (section 3).
- Nothing refreshes EDHREC on a schedule today (the GitHub syncs are off) [Confirmed: audit section 2].
## 2. Source and request rules (owner answer Q7: few, slow, polite)
- Source: the commander page JSON, via `getCommanderPage` (reuse it; parse with `parseCommanderPage`). Saved cards are `allCards` (lands included), sorted by inclusion descending, `position` 1 to n, at most 400.
- **Volume:** about 24 commanders. **At most one fetch per commander per 14 days**, enforced twice: by the app before asking, and by the database function as a backstop (`scores_fresh_enough`). There is no "force" for the 14-day rule; a newer `parser_version` may re-save early.
- **One at a time and slow:** one request in flight in the whole process, at least 1.5 seconds between requests (`SCORE_LIMITS.MIN_GAP_MS`), 10 s timeout. A whole-fleet refresh of 24 commanders therefore takes about 40 to 60 seconds. The existing 100 ms gap is not used for this feature.
- **Retries:** none on `429` (stop the batch, do not retry the same day, tell the owner). One retry after 5 s on a `5xx`. Two failures in a row stop a batch.
- **Headers:** `User-Agent: TheOracle/<version> (personal, non-commercial deck tool; <contact>)` with `<contact>` from the environment variable `OUTBOUND_CONTACT` (set by the owner; never hard-coded), `Accept: application/json`. No cookies, no `Referer`. The JSON host may ignore them; they cost nothing. "If supported" (owner wording) means: send them, do not depend on them.
- **404 is "no page". 403 is not.** The existing client treats 403 as "not found". For scores a 403 may mean "blocked" (audit: the JSON host answers 403 for its robots file), so it must NOT be saved as `not_found`. Slice 2a makes one request for a known-missing commander to learn which code EDHREC really returns, records it as a test fixture, and treats only that as `not_found`. A 403 stays `SOURCE_UNAVAILABLE`.
- EDHREC's terms say personal, non-commercial use and no automated requests. Going ahead for the owner's own use is the owner's decision (Q7). **EDHREC's permission must be asked before any public or multi-user version** (O-002 stays open; this feature does not close it). Nothing in this design lets a user choose a commander to fetch: the commander always comes from one of the user's own decks (section 5).
## 3. Stored data (summary; the draft file is the truth)
Table `ref_edhrec_card_scores`: primary key `edhrec_slug`, `commander_name`, `status` (`ok` 20+ cards, `thin` 1 to 19, `not_found` none), `deck_count`, `cards` (list of `SavedScoreCard`), `card_count`, `parser_version`, `fetched_at`. Signed-in users read; only the server writes, through `save_edhrec_card_scores(...)`.
- **Shared reference data, no `user_id`.** The scores are public and identical for every user; "do you own it" is worked out per user at read time and never saved. This matches `ref_commander_role_targets` (approved 2026-11-11).
- **Why not `ref_edhrec_recommendations` (the audit said "probably no structural change"):** it is keyed to `ref_commanders.id`, but a deck's commander is not always a `ref_commanders` row (and Deck health already keys EDHREC data by slug, which also covers partner pairs); it has one row per card so a refresh would delete and re-insert (a clear-and-recompute); it has no place for "EDHREC has no page" or a fetched date. The empty table is left alone; dropping it is a separate step that needs the owner's approval (section 8).
- **One row per commander, replaced whole.** No half-written lists, no delete step. A failed fetch writes nothing; the previous row stays and is served as stale (D-030).
- **Identifier rule (D-003):** `edhrec_slug` is EDHREC's own key (a partner pair is both slugs sorted and joined with "-", the existing `commanderSlug` rule). Cards inside are identified by NAME only, because EDHREC supplies no oracle id or scryfall id. Matching to the owner's cards reuses the name lookup the card-facts contract uses (exact name, then front face). A name that does not match is `unknown` and counted in `unmatchedNames`, never "not owned".
## 4. Freshness rules (owner answer Q2: fresh for 14 days)
| Saved row | `freshness` | What the read tool does | What the refresh tool does |
|---|---|---|---|
| None | `none` | Says so; tells Claude to call refresh | Fetches, saves |
| Under 14 days old | `fresh` | Serves it with `fetchedAt` | Does nothing, returns `already_fresh` and `nextRefreshAllowedAt` |
| 14 days or older | `stale` | Serves it, marked stale, with `fetchedAt` | Fetches, saves |
| `not_found` row under 14 days | `fresh`, `rowStatus` not_found | "EDHREC has no scores for this commander yet" | Does nothing (same 14 days, owner's rule) |
- A refresh that fails keeps the old row: the read tool then serves it as `stale` and the refresh tool returns an error with `savedFetchedAt`. A failed fetch is never shown as "no scores" or as an empty list.
- Reads never call EDHREC. Only the refresh tool and the batch job do.
## 5. Whose commanders, and the batch job
- **Which commanders (owner answer Q4):** every deck of the owner that has a commander (about 24). The commander comes from the deck (the same lookup Deck health uses for `commanderSlug`); decks without one are skipped and reported. Duplicates (two decks, one commander) share a row. `decks.is_active` is not used.
- **Load job (slice 2a):** a script run by the owner, named `scripts/load-edhrec-scores.ts`: for one user id, finds the slugs, **dry-run by default** (prints the list, makes no request, writes nothing), then with `--write` fetches one at a time (section 2) and saves through the function. Resumable (skips rows under 14 days), stops on a 429. This is the owner-approved hosted write (section 7). No scheduled job in this slice (audit section 4, option (a)).
- **In the app:** no screen. A later "in 92% of decks" note on card rows is not designed and not built.
## 6. Read path for Claude (summary; tools are in the connector contract)
`get_commander_card_scores(deck_id, ...)`: the deck must be the caller's. Reads the saved row for that deck's slug, then adds `ownership` and `inDeck` per card from the caller's collection and the deck, using the same logic as `list_deck_cards_by_ownership` (one batched lookup, not one per card). The caller never supplies a slug.
## 7. Owner approvals and rehearsal needed before anything touches the hosted database
1. Approve the table and function (the draft). Rehearsed offline; see the report. Applying is a separate owner-approved step.
2. Approve the first fleet load (about 24 requests, about 2,400 to 9,600 saved card entries, under 1 MB in total [Approximate]) as a hosted write. Dry-run output is shown first.
## 8. What gets deleted when this ships (slice 2a and 2b)
- `getCommanderStaples`, `formatEDHRECResponse` and the text formatting in `edhrec-client.ts`; `getCommanderTopCards` is reused or removed.
- The false "ref_edhrec_recommendations was removed" comment in `scripts/sync-edhrec-data.ts` line 544.
- Not deleted by this contract: the empty `ref_edhrec_recommendations` table. A read-only count first; dropping it needs the owner's approval. The switched-off GitHub workflows and old one-time scripts stay (owner answer 2026-11-22).
## 9. Locked decisions
D-030, D-003, D-063. O-002 stays open. Challenges: none.
