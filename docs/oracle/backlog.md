# Oracle backlog
Updated 22 November 2026 (fifth update: the Combos tab and the two Claude combo tools are built on a branch, not merged, waiting for your click-through; EDHREC card scores still wait for your approval of the stored-data draft).
Updated 22 November 2026 (fourth update: you approved the combos and EDHREC card scores brief; combos come first).
Updated 22 November 2026 (third update: brief and audit drafted for combos and EDHREC card scores, awaiting your approval).
Updated 22 November 2026 (second update, audit clean-up built but not merged: see the new section below; items for removed features corrected).
Updated 22 November 2026 (deck rename, reorder and faster deck opening are finished and no longer listed).
Updated 19 November 2026 (planning round: briefs and designs drafted for the deck page, Strategy window, card Tags and Claude change reason; all awaiting owner approval).

Unfinished work only, grouped by what you would see in the app. This is a summary, not a priority order or approval to start work. Finished work and history are left out.

## Audit clean-up: built, waiting for your click-through before merge
- Removed: the Workbench tab with its curve view and Piled and Free-form layouts, the in-app chat and AI brew screen, the Upgrade tab, the Strategy tab and the old "Bring your collection over" importer. The deck page now has Cards, Picklist, Analysis and Combos.
- Changed: an empty account's home page offers Import collection and Import deck; Analysis shows only what the left rail does not; Combos shows an "Out of date" label; the Collection status filter works; Settings hides Clear All Data unless the app runs on your own computer.
- Owner answers 22 Nov: the build picker stays in the deck header until you design a new home; Analysis stays as it is for now; Combos keeps the "Out of date" label; proxy-only cards behave as recommended and "Short" is the filter word; the old one-time scripts stay; Piled and Free-form are gone with the Workbench; the archive is approved. Still open: what to do with the other listed leftovers (YouTube, cron, workflows, the old database snapshot, unused internal addresses) and a read-only database check of data only the removed code used.
- Found in your click-through and fixed on the branch: Log out did nothing on your own computer (local auto sign-in signed you straight back in; now it stays logged out until you sign in by hand). The Collection list sort by Qty is slow (about 13 seconds, same before the clean-up); a failed sort now shows an error instead of a long spinner. Making the Qty sort fast is a separate item (CLEAN-12).
## Next priority: open question
Decided so far: clean-up, then rename and reorder decks, then faster deck opening (all done). You then said Deck health is not the biggest blocker, so the next item is open. Candidates: collection and storage tools; Claude doing deck work; the deck page itself (strategy block, sideboard); trusting what is already built by walking through it in the app. Deck health work stays proposed, neither approved nor cancelled.

## Polish waiting for your choice
- Spacing differences from the Figma design, found by the 2026-11-22 check: the rail titles "Strategy & bracket" and "Deck health" sit 5 px too low (recommended first); the tab underline in the Deck settings window is 5 px too far; spacing and width of the line above Mana production differ; card group headings have less space than the design (that design frame is older, so confirm it first). You have not yet chosen which to fix.

- Use the word "Open" instead of "Available" on the Cards tab, so a free card reads the same on the Combos tab and the Cards tab (your answer 22 Nov: stick with one word). Not done now; the Cards tab is unchanged until you approve the word change.
## Approved work being progressed

- **Bigger Claude edits:** build or change a whole deck, move cards and undo the whole request in one click. Partly built; the stored-data change is still awaiting approval.
- **Create decks through Claude:** choose a name, commander, format, strategy and bracket. Built and live 2026-11-18; real-chat check still to do.
- **Import decks through Claude:** paste a decklist or give it a Moxfield/Archidekt link. Approved; planning underway.
- **Manage storage and Picklists through Claude:** create boxes, move copies and tick off cards. Approved; planning underway.
- **Buying list and wishlist:** see what a deck needs and estimated prices, and keep a wishlist. Buying list built but not tried through Claude; wishlist not built.

## Test and finish recent work

- Try the recent Picklist, storage, import, collection and Claude changes in the app.
- Check card printing, finish, proxy and price details on real cards.
- Try Claude's search, Deck health and card-category editing.

## Collection

- Switch between locations using a row above the list, with fixed **All cards** and **Proxies** options.
- Show where each card's copies are located.
- Click a card to open an editing window for its key details.
- Edit card quantities; decide whether this applies to the collection, decks or both.

## Deck library and deck pages

- Review the icons on deck tiles.
- Start Deck health and the other side panels loading together with the deck (the second step of faster opening; not built, a later choice).
- Small polish on reordering decks: tiles sliding into place, respecting reduced-motion settings, a tilted copy while dragging.
- Audit and refine the deck header.
- Move the deck header into a sidebar.
- Put Deck health beside the slot-usage bar (the old footer health strip is already gone).
- Audit Analysis, Combos and the other deck pages (the Workbench no longer exists).
- Add sideboard support; agree how it differs from Maybeboard.

The header, sidebar, Deck health and deck-page reviews should be considered together rather than redesigned separately.

## Consistency across the app

- Standardise buttons.
- Audit the Tools menu.
- Finish consistent labels, badges, filters and loading/error displays.

## Better advice and card information

- **RQ-12** Card Tags (was "card roles"): ramp, card draw, removal and mechanic tags such as sacrifice outlet, shown read-only on cards and usable as a search filter. Folds in RQ-01 and RQ-10; modifiers (RQ-03) stay later. Brief and design drafted, awaiting your approval. Not built.
- Distinguish one-use effects from repeatable effects and account for their cost.
- Let a card in a deck carry a one-line Why and a "Keep" flag (a job per card is dropped). Part of the RQ-12 brief, awaiting your approval.
- Account for commanders changing a card's role; for example, Urza makes artifacts into mana sources.
- Allow a reference or "secret" commander; for example, use Norin's suggestions for a Rocco deck built around Norin.
- Finish each deck's strategy, win conditions and bracket, and check that advice uses them.
- Load EDHREC card scores for every deck with a commander, for Claude's answers only (no new screen). Brief approved 22 Nov; comes after combos, as its own piece. Not started: it waits for your approval of the stored-data draft (nothing is stored yet). EDHREC requests stay few and slow; EDHREC's permission is needed before any public version. A small "in 92% of decks" note in the app is a later idea.
- Improve matching between what cards produce and what a deck needs.
- Compare suggestions using three real decks and the actual collection.
- Combos tab: built and checked on a branch, not merged. Waiting for your click-through (open a deck, Combos tab, check, Add to deck and Undo). Not built yet: a Sleeve button on cards held by another deck, and combos on a phone-width screen.
- Add mana base maths to Deck health: land count including double-faced lands, colour balance, and the chance of too few or too many lands. (New 2026-11-19.)
- Compare the bracket a deck's cards imply (Game Changers and known combos) with the bracket you set, and flag a mismatch. (New 2026-11-19.) The combos brief keeps what this will need, so it can follow later.

## More Claude improvements

- Improve search by card text, Legendary status, subtype and mana value. (Approved 2026-11-18; build started.)
- Show commander colours consistently (done), improve sorting and allow locations to be excluded (now a separate item: a trade binder type).
- Fill in missing card information, including checks for two-faced cards. (Approved 2026-11-18; build started.)
- Check decks with unexpected card counts and missing brackets.
- Add a trade binder location type that Claude leaves out of suggestions by default (new 2026-11-18).
- Add category management, including renaming, merging and suggested categories.
- Add per-deck notes and a decision log.
- Add strategy advice using EDHREC and combo information.
- Log games and playgroups. Approved, but scheduled after the earlier card-information and category work.

- Dropped 2026-11-18: warning when two decks plan the same single-copy card (a card on a list is only a plan).

## Parked or needing a fresh check

These are retained from older plans, not a claim that the problems still occur.

- Finish the broader collection/loading review. The status filter now works (waiting for merge); check the other filters really change results.
- Check adding a proxy for an unowned card. (The collection value banner was never shown and has been removed.)
- Recheck collection imports that have no Scryfall ID column.
- Finish the original-copy shortage view, including shortages currently covered by proxies.
- Make "Break down deck" available on screen and finish the remaining card-movement work.
- Finish controls for generic basic lands and the remaining deck-state work.
- Revisit suggestions and Undo work alongside what now exists. (The in-app chat advisor was removed; Claude through the connector is the advisor.)
- Check Import deck with Moxfield links. (Importing a whole Moxfield or Archidekt account by name went with the old importer.)
- Other later conveniences, including a mana-curve slider. (The Brew Canvas was removed with the Workbench.)
- Prepare for other users only when sharing becomes a priority.
- Revisit backups and recovery when the core app is working.

Vector-based recommendations remain parked; the trial is closed.

## About this view

Based on the detailed backlog as recorded on 22 November 2026 and corrected against the full-app audit and the clean-up. Older entries sometimes conflict with newer updates; those are kept as "needing a fresh check" rather than marked as current bugs. No priorities or locked decisions have changed.

Full task table and history:

`docs/oracle/backlog-details.md`
