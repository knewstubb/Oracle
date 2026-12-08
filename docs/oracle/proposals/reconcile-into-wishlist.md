# Proposal: merge Reconcile into the Wishlist

Status: **for owner decision** (brief/audit stage, nothing built). Date 2026-12-09.
Mockup: `docs/oracle/mockups/wishlist-merged-reconcile.html`
Touches decisions D-027, D-037 (Reconcile is the shortage view), D-029, D-032, and the Wishlist brief.

## 1. What each does today

**Reconcile** (left menu, "Reconcile") — a list the app *works out for you*. It shows cards where more decks want a real copy than you own real copies of. Read-only: you can't act on anything there. [Confirmed: src/app/reconcile/page.tsx, src/lib/reconcile-overuse.ts]
- Example: you own one Smothering Tithe, Korvold and Prosper both run it → "Wanted 2×, you own 1 original".
- It is still on the **old rule**. A slot filled by a proxy is ignored, and cards you own no original of are hidden. So the cards you most need to buy (Mana Crypt as a proxy, never owned) don't appear. The fix (D-037, task T-37) was agreed in October but parked. [Confirmed: src/lib/reconcile-overuse.ts skips proxy slots and drops cards with no original]

**Wishlist** (left menu, heart icon) — a list *you or Claude keep by hand*. Each entry: card, quantity, optional deck, note. Shows NZD shop prices (switched off for now) and a total. When a real copy arrives in your collection it comes off automatically and you get a "Got it" notice. A gold heart shows in deck lists. [Confirmed: src/app/wishlist/page.tsx, supabase/migrations/20261201100000_wishlist.sql]

**Also related:** Claude's "buying list" (what decks are missing, Scryfall price estimates) works out nearly the same thing as Reconcile, but only inside a Claude chat. [Confirmed: src/lib/connector/tools/get-buying-list.ts]

## 2. Overlap and pain points

1. **Two places answer "what should I buy?"** One is worked out, one is hand-kept, and they don't know about each other. Reconcile doesn't show which cards are already wishlisted; the Wishlist doesn't show which cards your decks are short of.
2. **Reconcile is a dead end.** You see "Sol Ring: short 2", then have to go to the Wishlist and type it in.
3. **Reconcile misses the most important cards** (old rule, above).
4. **Three counting rules for "missing"**: Reconcile (old rule), Claude's buying list, and a deck's Unowned status. They can disagree.
5. **Jargon.** "Reconcile" and "overused" don't say what the page is for. ("Reconcile" also used to mean the old import screen, now deleted.)
6. Two left-menu items for one job.

## 3. Proposed design (recommended: Option A)

**One page, called Wishlist, with two parts:**

- **"Short in your decks"** (top, worked out automatically): every card where your decks need more real copies than you own, using the agreed D-037 rule. Each row: card, how many more you need, which decks, whether each slot holds a proxy or is empty, and one button: **Add to wishlist** (quantity pre-filled with the shortfall). Cards already wished show the gold heart and "1 on wishlist" instead.
- **"Wanted"** (main list, kept by you and Claude): exactly today's wishlist — prices, total, quantity, notes, "Got it" history.

The left rail filters both parts together: All · Short in decks · Wanted · Added by Claude · then one entry per deck. Picking a deck shows that deck's shortages and wishes in one place.

### The journey of a card you don't own

```mermaid
flowchart LR
  A[Card added to a deck] --> B{Own a free real copy?}
  B -- yes --> Z[Owned, in deck]
  B -- no --> C[Short in decks<br/>worked out automatically]
  C -- you tap Add --> D[Wanted<br/>on wishlist, priced]
  E[You or Claude add by hand] --> D
  D -- real copy added to collection --> F[Got it<br/>removed automatically, you're told]
  F --> G[Owned<br/>Picklist helps sleeve it]
```

| State | What decides it | Automatic or manual |
|---|---|---|
| Short in decks | Decks need more real copies than you own (proxy-filled slots count) | Automatic, nothing stored |
| Wanted | You (or Claude) chose to get it | Manual — one tap from "Short", or added by hand |
| Got it | A real copy reaches your collection | Automatic (already built) |
| Owned | It's in your collection | Automatic; placing it in a deck stays a Picklist job |

"Bought but not arrived" is **not** a state in this proposal (see Questions).

### How Reconcile's job maps over
- Every Reconcile row becomes a "Short in decks" row on the Wishlist, on the D-037 rule, so proxy-filled and never-owned cards now appear.
- Adding to the wishlist never changes your decks, proxies or copies (D-027 still holds: the shortage list is information only).
- A card can be both short and wanted. Example: Sol Ring short by 2, wishlist says 1 → row reads "Short 2 · 1 on wishlist · Add 1 more".

### What gets removed or renamed
- **Left menu:** "Reconcile" removed. Wishlist stays.
- **Reconcile page:** deleted. The old link `/reconcile` opens the Wishlist with "Short in decks" selected.
- **Leftover code:** the unused Reconcile side-menu component (from the deleted import screen) is deleted too.
- **Claude:** its buying list uses the same shortage rule as the page, so Claude and the app agree.

### Data
- **No new tables and no migration for Option A.** "Short in decks" is worked out on the fly from decks, cards and copies (as Reconcile does today). "Wanted" uses the existing wishlist tables.
- Code changes only: move the shortage calculation to the D-037 rule (parked task T-37), add it to the Wishlist screen, remove Reconcile.

## 4. Options

| | What you'd see | Trade-off |
|---|---|---|
| **A. One page, two parts (recommended)** | Wishlist shows "Short in decks" on top and your hand-kept list below; one tap moves a card across | Simple, no data change, you decide what you actually plan to buy. Two lists on one page to scan. |
| B. Shortages fill the wishlist by themselves | Every short card appears as a wishlist entry ("Added by your decks"); taking a card out of a deck takes it off | One list only. But it fills with cards you're happy to keep as proxies (last check: about 100 proxy cards, ~NZ$1,200 estimate), needs a data change (a new "added by decks" kind of entry) and syncing rules. |
| C. Keep both pages, just link them | Reconcile gets an "Add to wishlist" button; Wishlist links to shortages | Smallest change, but still two menu items and two places to look. |

## 5. Out of scope
Order tracking ("bought, in the post"), price alerts or max price, choosing printings, changing how decks show Unowned, auto-swapping a proxy for a newly arrived original (Picklist already handles placing), and switching shop prices on.

## 6. Risks
- **Changes locked decision D-037** ("the Reconcile page is the shortage view"). Needs your approval and a wording update by Gene: "the shortage view lives on the Wishlist page".
- **The D-037 rule makes the shortage list much longer** (proxy-filled and never-owned cards appear). That's why it's a separate part filtered by deck. A "hide cards I'm happy to proxy" choice may be wanted later.
- Option B only: a migration (a change to how data is stored) and a wishlist that churns as you brew.
- The deck heart matches by card name, so a general wish for Sol Ring hearts every deck's Sol Ring. Fine today; worth knowing.

## 7. Questions for Brad
1. **One page with two parts (A), or should short cards go onto the wishlist by themselves (B)?** Recommend A.
2. **Should proxy-filled slots count as "short"?** Example: Atraxa runs a proxy Mana Crypt and you own none. Recommend yes (that's D-037), with a filter to hide them.
3. **Keep the name "Wishlist"?** Alternatives: "To buy", "Cards to get". Recommend Wishlist.
4. **Do you want a "Bought, waiting to arrive" step?** Recommend no for now; "Got it" happens when you add the card.
