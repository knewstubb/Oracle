# Brief: Wishlist

Status: agreed with owner in chat 2026-12-01 (copy of the working draft; confirmed decisions: entry = card, quantity, optional deck, note; printing and finish unspecified by default; prices from mtgsingles.co.nz cached and refreshed on a schedule, Auckland stores first via a hand-made list; language dropped from v1). The spec is `docs/oracle/specs/wishlist.md`.


## Purpose
A wishlist of cards Brad wants to acquire. Entries can be tied to a deck or be general. The main story: while upgrading a deck with Claude, Claude suggests a card, adds it to the deck, and adds it to the wishlist (or Brad adds it by hand).

## What each entry records
- Card. **Printing and finish are both optional and unspecified by default** (any printing, any finish incl. foil); Brad can pick them later when buying. Prices then show the cheapest across printings.
- Language
- Quantity
- Which deck it's for (optional)
- A note

Not in v1: priority, max price (can revisit).

## Where you add cards
- Deck card list (kebab / right-click menu)
- Card search results
- Import screen (replaces today's inert "Wishlist" tick box)
- Buying List (cards a deck is missing)
- Ask Claude
- Type or paste a list

## In the deck view
A wished card keeps its normal status icon (unowned, in another deck, etc.) and also gets a wishlist icon.

## Claude
Claude can add its own suggestions and remove only entries it added. Brad can remove anything. Removal is a soft delete (kept in history).

## Collection interaction
When a wished card is imported or added to the collection, it is removed automatically and Brad is told. The wishlist never changes collection counts or deck allocation.

## Pricing (needs more design)
- Prices come from **mtgsingles.co.nz**, fetched live, in NZD.
- Results should **prioritise sellers in the Auckland region**.
- Show a price per card and a total.
- Decided: there is no API, so prices are fetched from the site's pages. Each listing shows the seller's location, which is how we pick Auckland sellers.
- Decided: Auckland priority uses a hand-made list of Auckland stores for now (the data has store names, not locations).
- Open questions:
  - How long does a fetch take? This decides on-demand vs cached prices, so it needs a quick test.
  - Refresh on demand, or on a schedule? Cache how long?
  - Check the site's terms for automated fetching.
  - How does this relate to the existing Buying List, which uses Scryfall estimates?

## Data
Starting point: the unapplied draft `supabase/drafts/20261117200400_cc18_wishlist.draft.sql`. It will need changes for language and price data. No migration is applied without Brad's approval.

## Open questions
- Is there a dedicated Wishlist page, a deck tab, or both?
- Is a wishlist per deck viewable on its own?
- Should entries show the seller and price they were found at?

## Next step
Design/spec session: screens, then a data-model check against the draft, then build.
