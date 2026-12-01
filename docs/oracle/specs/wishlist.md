# Spec: Wishlist (design only, nothing built or applied)

Owner answers 2026-12-01 are applied below and marked *(owner decided)*. Open questions Q1-Q7 are closed. The NZD wishlist price source is an **approved decision** (wishlist only; the Buying List stays on Scryfall).

Date: 2026-12-01. Brief: `docs/oracle/briefs/wishlist.md`. Mockup: `docs/oracle/mockups/wishlist.html`. Starting draft: `supabase/drafts/20261117200400_cc18_wishlist.draft.sql` (unapplied, CC-18b).

## 1. What it is, in one paragraph
A list of cards Brad wants to buy. Each entry is a card, how many, optionally the deck it is for, and a note. It is not the collection: adding to the wishlist never changes what Brad owns or what is in a deck. Main story: Brad upgrades a deck with Claude; Claude suggests a card, puts it in the deck and on the wishlist; the deck shows the card as "Unowned" with a wishlist heart next to it.

## 2. Screens

### 2.1 Wishlist page (new, in the top bar next to Decks and Collection)
`/wishlist`. [Approximate: the top bar lists Decks and Collection in `src/components/*Nav*.tsx`; Wishlist becomes a third item.]

- **Header:** title, count of cards, **Add cards** button (menu: Search for a card, Paste a list), **Refresh prices** button with "Prices as of 2 hours ago".
- **Filters:** a deck picker (All / General / each deck) and a "Claude added" toggle. Choosing a deck is how one deck's wishlist is viewed on its own (answers "per-deck view": a filter, not a separate tab, in v1).
- **List:** one row per entry. Card image thumbnail and name; "for {deck}" chip or "General"; quantity stepper; "Any printing · Any finish" (tap to pick later); note (one line, tap to edit); "Added by Claude" or "Added by you" tag with date; price cell; remove (X).
- **Price cell:** the cheapest price at an Auckland store, with the store name ("$12.50 · Auckland Store 1"). If no Auckland store has it, the cheapest elsewhere, labelled *(owner decided)* "Not in Auckland: $11.00 · Store X". If Auckland is not the cheapest, a small line "Cheaper elsewhere: $9.80 · Store X". If nothing known: "No price yet". Prices are always NZD.
- **Footer (sticky):** "Total: $187.40 NZD for 14 of 16 cards · 2 have no price yet". The total is a minimum because unpriced cards are left out (same honest rule as the Buying List: unknown is never free).
- **Got it section (collapsed, below the list):** entries removed because the card arrived in the collection, plus anything removed by hand or by Claude, with "Put back". This is the soft-delete history.
- **Empty state:** "Nothing on your wishlist yet. Ask Claude to suggest upgrades, or add a card."
- **Prices unavailable:** the list still works with no prices; each price cell says "Prices unavailable" and the footer says "Total not available". A banner says "Couldn't update prices. Showing prices from {date}" when old prices exist. Never blocks adding, editing or removing (D-030: failed is shown as failed, not as zero).
- **Phone:** rows stack; price under the name; targets 44 px.

### 2.2 Deck view indicator
In the deck card list a wished card keeps its status badge (Unowned, In decks, Proxy...) and gets a second small **heart icon** to its right. Hover/tap shows "On your wishlist · 1 for this deck · cheapest Auckland $12.50". Click opens the Wishlist page filtered to that deck. The heart shape (not colour alone) marks it; the colour is a gold that no status uses [Confirmed: statuses use green, blue, purple, orange, pink, red in `src/components/CardSlotBadge.tsx`].
- The heart shows if there is an active entry for that card for this deck, or a general entry for the same card (shown as "General wishlist").
- The deck header gets a small chip "Wishlist 3" that opens the filtered page.
- Kebab / right-click menu on a card: **Add to wishlist** (for this deck), or **Remove from wishlist** when one exists.

### 2.3 Ways to add
1. **Deck card menu:** one click adds quantity 1 for that deck, toast "Added to wishlist · Undo".
2. **Card search results:** heart button on each result; adds a general entry; a second click opens quantity/deck/note.
3. **Import screens:** the old inert "Wishlist" tick box is gone from the live app (`WishlistCheckbox.tsx` does not exist on main; the old importer was removed in the audit clean-up, 2026-11-22, still on the `audit-cleanup` branch). Replacement: in the import review, any line that is not owned gets **Add to wishlist instead of importing** (per line, plus "all unowned lines"). Nothing is added to the collection for those lines.
4. **Buying List:** each missing card gets **Add to wishlist**, and shows the heart if already there. A button "Add all missing for this deck" adds every line in one go (existing entries get their quantity raised only up to the amount missing, never doubled).
5. **Ask Claude:** see section 4.
6. **Paste a list:** a box that takes "1 Sol Ring" style lines (reuses the existing list reader in `src/lib/import-text-parser.ts`). Preview shows recognised cards, unrecognised lines to fix, then a deck picker, then **Add N cards**. Note: a section headed "Wishlist" in a pasted deck list keeps going to the maybeboard [Confirmed: `import-text-parser.ts` line 57]. Cards reach the wishlist only by an explicit choice, never from a heading *(owner decided)*.

### 2.4 Duplicates
Same card, same deck (or both general), same printing and finish: raises the quantity instead of adding a second row. Same card for two different decks: two rows (each deck wants its own copy), and the page total counts both.

### 2.5 When a card arrives
When an import or a manual add puts a wished card into the collection, its entry is removed automatically and Brad is told: a message right after the import ("2 cards from your wishlist are now in your collection: Sol Ring, Rhystic Study"), the **Got it** section, and a small dot on the Wishlist item in the top bar until opened. Matching is by card (any printing). If the entry names a finish or printing, only a matching copy counts. If Brad wished for 3 and 1 arrives, the entry drops to 2 *(owner decided)*. Deck-tied entries for the deck being imported into are matched first. The wishlist never changes collection counts or deck allocation, in either direction.

## 3. Data model: what changes versus the draft
The draft already has: one table `wishlist_items` (card, quantity, optional deck, note, who added it, soft delete, one-active-row rule, own-rows-only access) and two Claude-only functions (add, remove-own). Keep all of that. Changes needed:

| # | Change | Why |
|---|---|---|
| 1 | `finish` becomes optional (empty = any finish incl. foil); remove default 'nonfoil'; allowed values stay nonfoil/foil/etched. | Brief: finish unspecified by default. Draft forces "nonfoil". |
| 2 | Uniqueness also includes `deck_id` (empty counts as "general") and treats empty finish as "any". | Draft merges the same card wanted for two decks into one row, losing the deck. |
| 3 | `removed_by` and the matching check allow `'system'`; new `removed_reason` ('removed', 'acquired'); new `acquired_seen_at` (when Brad was told). | Auto-removal on import is neither Brad nor Claude; needed for the "tell Brad" dot. |
| 4 | `ai_wishlist_add`: stop defaulting finish to 'nonfoil'; accept `quantity` cap 1-99 as is; return per-item results (added / raised / already owned) instead of one count. | Claude must tell Brad what happened. |
| 5 | Language: **not added** *(owner decided: no language on entries)*. | Keeps v1 small. |
| 6 | New table `nz_stores` (hand-made): `id`, `name` (as the site shows it), `is_auckland` (yes/no), `notes`, `added_at`. Unknown stores default to not Auckland. Read by everyone signed in, edited by Brad only (a small "Stores" list at the foot of the Wishlist page). The list **fills itself**: every store name seen in a price refresh is added automatically, unmarked (not Auckland). Brad only ticks which ones are in Auckland; new stores show a "New" tag until he has looked. *(owner decided)* | Brief: Auckland priority from a list Brad marks. |
| 7 | New table `store_price_cache` (shared, not per user, because prices are public): `oracle_id`, optional `printing_id`, `finish`, `store_id` -> `nz_stores`, `price_nzd_cents`, `in_stock`, `listing_url`, `fetched_at`. One row per store listing; replaced on each successful fetch. | Cached prices; many printings per card so "cheapest across printings" is computed when reading. |
| 8 | New table `price_refresh_runs`: `started_at`, `finished_at`, `trigger` (schedule / button), `cards_tried`, `cards_ok`, `cards_failed`, `error_summary`. | Truthful "Prices as of" and failure banner (same spirit as D-042). |
| 9 | Optional: unwanted rows in `import_sleeve_claims.wishlist` (the old per-claim flag, inert): leave as is, do not migrate. | Nothing reads it. |

Price columns are written only by the refresh job (service role). Users get read-only access. Nothing is hard-deleted anywhere. Rollback: drop the new tables and the two columns; wishlist rows hold only wishlist data. Each migration must be approved and applied on its own after a throwaway-database run, as with CC-13.

Identifier rules: entries store `oracle_id` for the card; `printing_id` (a `scryfall_id`) is only set when Brad picks a printing (D-003). Finish is its own field.

## 4. Claude connector behaviour
Tools (names are suggestions): `wishlist_add`, `wishlist_remove`, `list_wishlist`. Contract file to be written by the Architect.
- **wishlist_add:** up to 100 cards per call, 500 active entries max (from draft). Each item: card (by `oracle_id`, resolved with the existing card-name resolution, never inline), quantity, optional `deck_id`, optional note, optional finish/printing (normally left empty). Result per item: added, raised (already there), or `already_owned` (Brad owns a free copy not in any deck: Claude says so and does not add unless Brad insists). Claude adds with `added_by = claude`. If Claude is also putting the card in a deck, both happen in the same request so one Undo covers both.
- **wishlist_remove:** only entries Claude added. Brad's entries come back as "not removable by Claude, added by you". Soft delete. Brad can bring any entry back from Got it.
- **list_wishlist:** optional deck; returns entries, who added them, quantities. Prices: **not returned in v1** *(owner decided)*; the store's rules mention AI use. Total stays on Brad's page.
- Claude's tool text says: the wishlist is a list, it does not buy anything, change the collection or change a deck. Claude never claims a card was bought.
- The Claude can/can't list in `ConnectionTab.tsx` ("keep a wishlist (not built yet)") and the connector spec line in `specs/claude-connector.md` are updated when built.

## 5. Prices: mtgsingles.co.nz

### 5.1 How it relates to the Buying List
| | Buying List (CC-18a, built) | Wishlist (new) |
|---|---|---|
| Question it answers | What are my decks missing? | What have I decided to buy? |
| Stored? | No, worked out each time | Yes |
| Prices | Scryfall estimates in USD (D-035, D-040) | Real NZ store prices in NZD |
| Where | Claude only | Wishlist page, deck view; Claude gets the list, not prices |

They connect, not merge: the Buying List gets "Add to wishlist"; wishlist prices never replace Scryfall in the Buying List. Currencies are labelled everywhere so USD and NZD are never mixed. D-040 says prices come from Scryfall only, so a **new decision** is needed (Challenges in the report).

### 5.2 Quick checks done
- Site home page replied in about 0.1 s, twice. The unpublished price endpoint was **not** touched in this session, so its speed is unmeasured; the Developer measures it as the first build step.
- robots.txt: everyone is allowed in general (search allowed, "no AI training", "use for reference"). It names ClaudeBot, anthropic-ai and Claude-Web as blocked. Oracle's own server is not those, and must not pretend to be a browser or another bot: it identifies itself as "OracleApp (personal, contact {Brad's email})". It says nothing on the page about AI-input use.
- No terms of service page was reviewed; the endpoint is unpublished.
- **Pre-build step for Brad:** email mtgsingles.co.nz to ask permission for a once-a-day automatic price check of a personal wishlist (about 1 request per second, identified by name). Brad agreed to do this. Slice 4 (prices) does not start until he has a reply; slices 1-3 do not depend on it.

### 5.3 Refresh design (cached, never live)
- The Wishlist page only ever reads the cache. No page view triggers a fetch.
- **Scheduled** *(owner decided: daily plus a Refresh button)*: one refresh a day (Vercel scheduled job), plus **Refresh prices** button (at most once every 30 minutes, only the cards on the wishlist). Fetches only cards on active entries, oldest price first, one at a time, **max 1 request per second**, in batches of about 40 cards (about 40 s) so it fits a function time limit; the next batch carries on until all are done.
- **Fresh/stale:** under 24 h is fresh; 24-72 h shows "as of {date}"; older than 72 h greyed with "old price". Old prices are kept, never deleted, when a fetch fails.
- **Failure:** one card failing never stops the run; the run record counts failures; the page shows the banner. If the site is down for days, the wishlist works as normal.
- **Choosing the price per entry:** among in-stock listings matching the entry (any printing/finish if unspecified, else the chosen ones): cheapest at an Auckland store; else cheapest anywhere, labelled. Total = sum of quantity x chosen price.
- Fetch politely: stop at once on 429/403 and back off to the next scheduled run; never retry in a loop.

## 6. Out of scope for v1
Priority, max price, language, buying/ordering, store links beyond the listing link, price history, sharing a wishlist, mark-as-bought (arrival is detected by import).

## 7. Build slices (suggested)
1. Entries only: table (changes 1-3), Wishlist page, deck heart, deck menu and search add. No prices.
2. Import "add instead", paste list, Buying List buttons, auto-removal and notice.
3. Claude tools (changes 4).
4. Stores and price cache, refresh job, price cells and total (changes 6-8), after Brad has the shop's reply (pre-build step in 5.2).
