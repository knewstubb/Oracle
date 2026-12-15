# Oracle backlog
As of 15 December 2026. Replaces the 22 November version.

Evidence: checked against main (everything below is pushed; origin matches the latest commit, df180a3), the reports from 2 to 15 December, and the decisions register. Not checked this time: the live site, the hosted database, and whether the latest changes are deployed. "Pushed" means on main, not confirmed live.

Unfinished work only, grouped by what you would see in the app. This is a summary, not a priority order or approval to start work.

## Built, waiting for your click-through or decision
- **Bracket names and re-confirm** (pushed 15 Dec; D-064). Decks saved before 14 Dec show "Set under the old rules, please confirm" until you pick a bracket. Check one flagged deck, and that picking a bracket clears the flag.
- **Wishlist, merged** (pushed 9 Dec). Wanted and Short in decks views; the old Reconcile link opens Short in decks. Not yet tested: the heart on real data.
- **Combos tab** (merged 2 Dec, slice 1). Check on a real deck: Combos tab, Add to deck and Undo.
- **Printing swap and picker** (pushed 9 Dec). The commander art follows a new printing. Not checked: the "Own N" label on a card you own, and the phone picker.
- **Phone card overlay** (pushed 7 Dec). Swipeable card details on phone. No owner check recorded.
- **Phone deck toolbar** (report 10 Dec). The report says done, but this code is not yet saved to main, so it is not live. It needs saving before it can be tried.
- **Page speed, batches 1 and 2** (pushed 9 Dec). Faster sign-in checks, parallel loading, saved phone copies, self-hosted icon fonts, lazy previews. Not measured after deploy. Your checks: Vercel's function region is not overridden in its settings, and Supabase uses the newer signing keys (otherwise sign-in checks stay slow).

## Approved, not yet built or checked
- **Claude buying list** (CC-18): built, but not yet aligned to the new Short in decks rule, and not tried in a real Claude chat.
- **Claude real-chat checks:** create decks (CC-15), colour check (CC-21), category filing (CC-22), empty-list wording (CC-19), live connector scenarios (TEST-02), the category tool live test (CAT-01), and the wider 16 to 17 Nov click-through (TEST-01).
- **Claude runs Picklists and storage (CC-16) and imports decks (CC-17):** approved 17 Nov, not built (no such tools on main).
- **Bracket follow-ups:** a Claude edit to another field of a flagged deck clears the flag, because it refreshes the saved date. Fixing needs a database change and your approval. Also: remove the old "Bracket 5 can't be saved yet" messages (harmless), and refresh the Game Changers list (the official per-category list is not confirmed).
- **Clean-up leftovers** (CLEAN-09, CLEAN-11, CLEAN-12): a read-only check of tables only removed code used; decide later on held items (YouTube, cron, old database snapshot, internal addresses); Collection sort by Qty takes about 13 seconds (not rechecked since 22 Nov).
- **Page speed follow-ups:** the collection value total is still slow (measure after deploy); card images stay at the sizes Scryfall offers (resizing needs Vercel, cost not approved); caching of shared reference data later.
- **Deck library polish:** tile slide animation, reduced-motion handling, tilted drag copy. The second step of faster opening (Deck health loading with the deck) is not built; a later choice.

## Decisions waiting for you
- **D-037 wording:** still names the Reconcile page as the shortage view. Since the Wishlist merge, the shortage view is the Short in decks part of Wishlist. Gene to draft; needs your approval.
- **Claude edits clearing the bracket flag:** fix with a database change, or accept it.
- **Spacing (POLISH-01):** which Figma differences to fix (recommended: the rail titles first).
- **Word (POLISH-02):** change "Available" to "Open" on the Cards tab (needs a vocabulary change approved).
- **Next priority:** the question from 22 Nov (what to work on after clean-up and deck opening) is still unanswered in the docs.

## Collection
- Location switcher row with All cards and Proxies (UX-01).
- Click a card to edit its key details (UX-02).
- Show where each card's copies are (UX-12).
- Edit card quantities (UX-15); decide whether this means owned copies, deck quantity or both.

## Deck library and deck pages
- Review the icons on deck tiles (UX-06).
- Deck header audit (UX-04). The left side panel is already on main (DV-01), so check the header-into-sidebar request (UX-14) against it before scoping.
- Deck Health beside the slot-usage bar (UX-11). Consider the deck-page audit (UX-13), header and this bar together.
- Sideboard (UX-16): agree how it differs from Maybeboard. The import rule currently puts sideboard cards into Maybeboard (D-018, D-022), so changing it needs your approval.

## Consistency across the app
- Standardise buttons (UX-07). Audit the Tools menu (UX-08).
- Finish consistent labels, badges, filters and loading/error displays.
- Spacing and word choices: see Decisions above.

## Better advice and card information
- **Card Tags** (RQ-12): ramp, draw, removal and mechanic tags, read-only on cards and usable as a filter. Brief awaiting your approval; not built. Includes the per-card Why and Keep flag.
- **Deck Health categories** (HC-01 to HC-08): proposed; HC-03 needs the D-060 decision first. Includes land-count and colour maths (RQ-13).
- **Bracket check** (RQ-14): show what a deck's cards imply, warning only when that is higher than the bracket you set. Needs brackets filled in for all decks (RQ-07).
- **EDHREC card scores** (EDH-01): brief approved 22 Nov; the second slice waits for your approval of the stored-data draft. EDHREC's permission is needed before any public version.
- **Combos, later slices:** a Sleeve button for cards held by another deck; combos on a phone-width screen.
- **Deck strategy block** (DV-02): built on main; whether its stored-data drafts are applied was not verified. The proposal to partly replace the older strategy tab (CC-26) awaits your approval.
- **Proposed, no brief yet** (each needs a brief first): deck jobs (RQ-04); commander rules that change card value (RQ-05); reference commander (RQ-06); filling in strategies for all decks (RQ-07); EDHREC build lists (RQ-08); deck-aware re-grade of suggestions (RQ-09); connector data gaps, including two-faced cards with no facts and six decks not at 100 cards (RQ-11).
- Improve matching between what cards produce and what a deck needs; compare suggestions using three real decks and the actual collection.

## More Claude improvements
- Category management: renaming, merging, suggested categories (CC-11).
- Fill in card facts for about 100 owned cards that have none (CC-10).
- Trade binder location type that Claude leaves out of suggestions by default (CC-25; the Trade Binder is currently called Black Binder).
- Game logging and playgroups (CC-08): approved, scheduled last.
- Per-deck notes and a decision log; strategy advice using EDHREC and combo information (later).
- Dropped 2026-11-18: warning when two decks plan the same single-copy card (CC-24).

## Parked or needing a fresh check
These are retained from older plans, not a claim that the problems still occur.

- Finish the broader collection/loading review; check the other filters really change results.
- Check adding a proxy for an unowned card.
- Recheck collection imports that have no Scryfall ID column.
- Finish the original-copy shortage view, once D-037 is decided.
- Make "Break down deck" available on screen and finish the remaining card-movement work.
- Finish controls for generic basic lands and the remaining deck-state work.
- Revisit suggestions alongside what now exists (Claude through the connector is the advisor).
- Check Import deck with Moxfield links (Moxfield account import went with the old importer).
- Mana-curve slider.
- Prepare for other users only when sharing becomes a priority.
- Revisit backups and recovery when the core app is working.

Vector-based recommendations: closed 9 November (not a go), parked.

## Removed since 22 November (finished)
Phone card overlay; Wishlist merge; page speed batches 1 and 2; bracket names, Bracket 5 saving and the re-confirm flag; deck printing swap; combos slice 1 (merged 2 Dec); audit clean-up (merged 27 Nov); Claude larger edits and limits (applied 17 Nov); Claude creates decks (CC-15); deck rename and reorder; faster deck opening and icon font.

## About this view
Refreshed 15 December 2026 from main, the reports of 2 to 15 December and decisions.md. The live site, the hosted database and deployment were not checked.

Full task table and history:

`docs/oracle/backlog-details.md`

