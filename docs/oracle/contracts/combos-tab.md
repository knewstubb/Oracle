# Contract: combo check (Combos tab, saved combos)
Architect, 2026-11-22. Brief (Gate 1 approved): `docs/oracle/briefs/combos-and-edhrec-scores.md`. Audit: `docs/oracle/reports/2026-11-22-gene-combos-and-edhrec-scores-audit.md`. Design: `docs/oracle/specs/combos-tab.md`. Types: `docs/oracle/contracts/combos-and-edhrec-scores.types.ts`. Stored data: `supabase/drafts/20261122130000_deck_combo_checks.draft.sql`. Claude tools: `claude-connector-combos-and-edhrec-scores.md`. **Nothing is built and nothing is applied.**
## 0. Plain words
Oracle asks Commander Spellbook about one deck, saves the answer with the date and a fingerprint of the deck's cards, and shows that saved answer. It asks again only when the deck's cards changed or the owner presses Check again. Whether the owner owns a missing card is never saved; it is read from the collection every time.
## 1. What exists today
- The Combos tab reads `GET /api/decks/[id]/combos`, shows an empty message pointing to a removed chat, and a fixed "Out of date" label [Confirmed: `src/components/CombosPanel.tsx`; audit section 1].
- The route uses the admin client and does not filter by user [Confirmed: `src/app/api/decks/[id]/combos/route.ts`; audit section 1]. **The new route must filter by the signed-in user.**
- `deck_combos` (old text format, one row per deck): no writer exists; 0 rows on 2026-11-06, not re-counted [Confirmed: audit section 1]. Left alone by this contract.
- `src/lib/spellbook-client.ts` no longer exists on main; the two bugs (wrong field for card names, least popular first) are in the deleted file at `1e2dbf4^` and must not be reproduced (section 2) [Confirmed: audit section 1].
## 2. Commander Spellbook request (slice 1a)
- One request per check: `find-my-combos` with the deck's main-list cards and its commander(s) [Confirmed live in audit: returned `included` and `almostIncluded`]. **Confirmed live 2026-11-30 in slice 1a** (one call, recorded in `src/lib/__fixtures__/spellbook/find-my-combos-basalt-sol-ring.json`): `POST https://backend.commanderspellbook.com/find-my-combos`, no login, body `{ "main": [{ "card": "<name>", "quantity": 1 }], "commanders": [{ "card": "<name>", "quantity": 1 }] }` (cards are sent by name; Spellbook has no id input). The answer is `{ count, next, previous, results }` where `results` is one object with the lists `included`, `almostIncluded`, `almostIncludedByAddingColors`, `includedByChangingCommanders` and others; only `included` and `almostIncluded` are read. A variant has `id`, `popularity`, `bracketTag`, `uses[].card.{name, oracleId, faces}`, `produces[].feature.name`, `description`. For the two-card test, `next` was `null` (not paged). If `next` is ever a link, the client follows it (same body, only links on backend.commanderspellbook.com) up to 5 pages, then stops and treats a still-incomplete answer as `SOURCE_UNAVAILABLE` (never as a short list); a multi-page answer has not been seen, so that path is covered by a fake-fetch test only `[Approximate]`. A two-faced card is named `"Front // Back"` with `faces: 2`; the client splits it into `name` and `backName`.
- Limits from Spellbook's published description: 600 main cards and 12 commanders. Over that: `DECK_TOO_LARGE`, no request made.
- Maybeboard cards are never sent (D-005). Planned cards are sent (a Planned card is in the main list; the tab labels it Planned).
- Name fix: a combo card's name is `uses[].card.name`, its id `uses[].card.oracleId`. The plain-words result is the produced features' names (`produces[].feature.name`), joined with " and "; `description` is the step-by-step text and is NOT the result.
- Order fix: sort the saved lists by popularity **descending** (ties by variant id). Do not rely on Spellbook's order.
- Two-faced cards: store front name in `name` and the other face in `backName`.
- "One card away" means exactly one card missing and inside the deck's colours: Spellbook's `almostIncluded` list. The other lists (needs another colour, by changing commander) are not shown and not saved.
- Politeness: unauthenticated; timeout 20 s; on `429` wait the `Retry-After` seconds once if it is 10 or less, else fail with `SOURCE_BUSY`; never more than one request at a time per process; at most one request per deck per 60 s (`SAME_DECK_COOLDOWN_MS`) whoever asks; far under Spellbook's "80 per minute is safe". Headers: `User-Agent: TheOracle/<version> (personal MTG deck manager; <contact>)` where `<contact>` comes from the environment variable `OUTBOUND_CONTACT` (the owner sets it; never hard-coded) and `Accept: application/json`. The tab shows "Combos from Commander Spellbook" with a link, as Spellbook asks.
- Whether Spellbook's terms allow a public multi-user version is unclear [Approximate: audit section 5]. Same open item as O-002; this feature does not close it.
## 3. The deck fingerprint ("did the deck change?")
- `v1:` + SHA-256 (hex) of this text: the sorted, de-duplicated `oracle_id`s of the deck's main-list cards, a line `|`, then the sorted `oracle_id`s of its commander(s). One function, unit-tested, used by the tab, the route and the Claude tools.
- Ignored on purpose: Maybeboard cards, quantities, finish, printing, Planned versus sleeved, notes and categories. Changing any of these does not trigger a re-check.
- A deck card with no `oracle_id` makes the deck unresolvable: `DECK_NOT_RESOLVED`, no request, and the saved copy (if any) is served as stale with the reason `deck_changed`. Slice 1a checks how common that is on the owner's real decks (read-only) before 1b builds on it `[Approximate]`.
## 4. Stored data (summary; the draft file is the truth)
Table `deck_combo_checks`: primary key `deck_id` (one saved check per deck), `user_id` (own-row read policy), `deck_fingerprint`, `shape_version`, `checked_at`, `in_deck` and `one_away` (lists of `SavedCombo`, each cut at 200), `in_deck_total` and `one_away_total` (real totals).
- **Per user, not shared.** The answer depends on one user's deck, and the Spellbook data itself is not copied into Oracle (no bulk load). A shared cache of individual combos would have nothing to cache.
- **Write path:** only `save_deck_combo_check(user, deck, fingerprint, lists, totals)`. One statement: the new check replaces the old one, or nothing changes. It refuses a deck that is not the user's (`deck_not_found`). Signed-in users and the connector's read handle cannot write.
- **Failure halfway:** a failed Spellbook request writes nothing. A failed save leaves the previous row. The tab still shows the new list as "Checked just now" and the next open checks again (spec section 10).
- **Not saved:** ownership, Planned flags, failures, "Out of date". These are computed when read.
- Old `deck_combos` rows are ignored, never read, never deleted by this contract (section 8).
## 5. Freshness rules (owner answer Q2: combo checks never expire by time)
| Situation | What happens | Spellbook called? |
|---|---|---|
| Never checked | Check now, save | Yes |
| Saved fingerprint equals the deck's now | Show the saved list, "Checked <date>" | No |
| Fingerprint differs (deck changed) | Show the saved list as updating, re-check, replace | Yes, once per open |
| Owner presses Check again, or Claude asks with `force` | Re-check, replace | Yes, unless the same deck was asked within 60 s |
| Re-check fails | Keep the saved list, status `stale`, reason `source_unreachable` or `source_busy`; retry only by the owner (Try again) or Claude | Not again automatically |
| Saved list is old but the deck did not change | Still `fresh`. There is no time limit | No |
- A page open or a tab open **never** calls Spellbook when the saved fingerprint matches. A failed automatic check is tried once per page load, not in a loop.
- `status`: `none` (never checked and nothing saved), `fresh` (saved and the fingerprint matches), `stale` (saved but the deck changed or the last re-check failed). A failed check with nothing saved is an error (`SOURCE_UNAVAILABLE`), never `none` with empty lists, never "No combos found" (D-030).
## 6. App routes (Developer implements; no handler code here)
| Route | Behaviour |
|---|---|
| `GET /api/decks/[id]/combos` | Looks up the deck with `user_id` = the signed-in user (404 `NOT_FOUND` otherwise, the same answer for "not yours" and "missing"). Reads the saved check, computes the fingerprint now, reads ownership and Planned flags fresh, returns `DeckCombosView`. **Never calls Spellbook.** Replaces the old route. |
| `POST /api/decks/[id]/combos/check` | Same ownership check. Body `{ force? }`. Runs the table in section 5, calls Spellbook only when needed, saves through the one function, returns `DeckCombosView` and `called`. On failure returns the error plus the saved list marked stale, if one exists. |
| Add to deck (Q3) | Reuses the existing "add a card to the deck's list as Planned" action and its Undo; no new write path here. If that Undo cannot be reached from the tab, that is a gap to report to the Architect before 1b ships. Not designed here. |
Rules for both: every query carries the signed-in user's id; the admin client may be used only after the deck is confirmed to be the user's; error text never reveals another user's data.
## 7. Ownership of the missing card (read fresh every time)
Computed per `missing.oracleId` for the signed-in user only, using the same owned and in-deck logic as `list_deck_cards_by_ownership` (reuse, do not copy). Matching is by `oracle_id` (D-003) with no name fallback. Result: `open`, `proxy`, `claimed` (with the name of the user's own deck that holds the copy), `unowned`, or `unknown` when the read failed. A failed read is `unknown` and "Couldn't check ownership", never `unowned`. A card on this deck's Maybeboard is flagged `onMaybeboard` (spec Q4) and does not count as in the deck.
## 8. What gets deleted when this ships (slice 1b)
- Old `CombosPanel` empty text, fixed "Out of date" label and old list shape; the old route; the test id and e2e check update.
- Old `deck_combos` table and its rows: **not deleted by this contract.** First a read-only row count. Dropping it (rows included) needs the owner's explicit approval (AGENTS.md rule 5) and is its own step in the slice plan. Until then nothing reads it.
- The stale `spellbook-client.ts` backlog line and feature-inventory row 98.
## 9. Locked decisions
D-030 (states and failures explicit), D-063 (nothing blocked or filtered by bracket), D-005 (Maybeboard ignored), D-003 (oracle_id for cards), D-043 (vocabulary: "Checked <date>" and "Check again" on this tab differ from the vocabulary's "Last checked + Refresh"; the owner confirms the exception, per audit section 6). Challenges: none.
