# Proposal: merge Reconcile into the Wishlist

Status: **revised after owner feedback 2026-12-09** (brief/audit stage, nothing built).
Mockup: `docs/oracle/mockups/wishlist-merged-reconcile.html` (screenshots in `docs/oracle/mockups/screenshots/wishlist-merged-*.png`).

## Owner decisions (2026-12-09)
1. Two modes, switched in the Wishlist side rail, **not** two sections on one page.
2. Proxies are ignored when counting what you own: a slot holding a proxy counts as short (this is D-037).
3. Keep the name **Wishlist**.
4. No "bought, waiting to arrive" step.
5. Minimal text on screen; expandable list rows in both modes.
6. Short in decks only lists the decks that are short. Each one shows an icon instead of a text tag: **In use** (padlock: you own it, but the copy is in another deck), **Proxy** (printer) or **Unowned** (dashed card). Decks that hold your real copy aren't shown.
7. Every Short row ends with a heart button. Tapping it adds the card to Wanted (filled gold) or takes it off (outline).

## Today, in one line each
- **Reconcile**: worked out by the app; read-only; still on the old rule, so proxy-filled and never-owned cards are hidden. [Confirmed: src/lib/reconcile-overuse.ts]
- **Wishlist**: hand-kept by you and Claude, with prices, a total, and automatic "Got it" when a real copy arrives. [Confirmed: src/app/wishlist/page.tsx]
- **Problem:** two places answer "what should I buy?", they don't know about each other, and Reconcile is a dead end (nothing to tap).

## The design
**Wishlist side rail**
- Modes: **Short in decks** · **Wanted** (each with a count).
- Below: **Decks** (All, one entry per deck, and "No deck" in Wanted). The deck filter applies to whichever mode is open.
- On phone the rail becomes the existing chip row: the two mode chips first, then the deck chips.

**Short in decks** (worked out automatically, nothing stored)
- Collapsed row: card name · deck name (or "3 decks") · status icon(s) · "2 short" · heart button (filled = on Wanted).
- Expanded: est. price, then one line per short deck with its status icon. Each icon has a tooltip and a screen-reader label; the footer has a three-icon key. The heart adds the short count to Wanted, or removes it.

**Wanted** (today's wishlist, same data)
- Collapsed row: quantity × card name · deck name or "No deck" · price.
- Expanded: deck, price and shop, added by, note; quantity stepper, Edit note, Remove.

**A card you don't own moves through:** Short in decks (automatic) → Wanted (one tap, or added by hand/Claude) → Got it (automatic when a real copy is added) → Owned.

```mermaid
flowchart LR
  A[Card in a deck] --> B{Enough real copies?}
  B -- yes --> Z[Owned]
  B -- no --> C[Short in decks]
  C -- Add to Wanted --> D[Wanted]
  E[Added by hand or Claude] --> D
  D -- real copy added --> F[Got it] --> Z
```

## Long deck names
Tested with names like "Aunie, Ool, and the Chaos Engine — Budget Brew v3".
- **Side rail and phone chips:** one line, cut off with "…"; the full name shows on hover/long-press. Counts never get cut.
- **Collapsed row:** the deck is one line, cut off with "…". A card in two or more decks says "3 decks" instead of names. Short count and price always stay visible.
- **Expanded row:** full deck name, wrapping to at most two lines; the status icon stays on the right and never wraps.
- **Bar title** (desktop): mode and deck, cut off with "…".

## What goes
- "Reconcile" leaves the main menu; the page is deleted; old Reconcile links open Wishlist → Short in decks.
- The unused old Reconcile side-menu code is deleted. [Confirmed: no screen uses src/components/reconciliation/ReconciliationNav.tsx]
- Claude's buying list uses the same "short" rule, so Claude and the app agree.

## Data
**No new tables, no migration.** Short in decks is worked out from decks, cards and copies, as Reconcile is today, but on the D-037 rule (parked task T-37). Wanted uses the existing wishlist tables. Code changes only.

## Options considered
- **A. Two modes in one Wishlist (chosen).**
- B. Short cards fill the wishlist by themselves: rejected; it floods the list with cards you're happy to proxy (last check about 100 proxy cards) and needs a data change.
- C. Keep both pages and link them: rejected; still two places to look.

## Out of scope
Order tracking, price alerts, choosing printings, changing deck Unowned labels, swapping a proxy for a new original (Picklist does that), switching shop prices on.

## Risks
- **Changes locked decision D-037** ("the Reconcile page is the shortage view"). Gene updates the wording to "Wishlist → Short in decks" after your approval.
- Counting proxy slots makes Short in decks much longer than Reconcile is today. The deck filter helps; a "hide this card" option may be wanted later.
- The gold heart matches by card name, so one general wish for Sol Ring hearts it in every deck.

## Still to decide
1. Which mode opens first when you tap Wishlist? Recommend **Wanted** (your shopping list); Short in decks is one tap away.
2. Should "Add to Wanted" tie the wish to a deck? Recommend: if the card is short in one deck, use that deck; if in several, "No deck".
