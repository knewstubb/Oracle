# Card details modal redesign — owner spec (verbatim, 2026-11-20) and wireframe descriptions

Design canvas (not reachable by agents): https://claude.ai/artifact/5APyUXzvaj9ULB7X8Xv3F7 "Pass 2 — refined A, by context", 7 artboards. All data on the canvas is sample data; the layout and behaviour are the spec. The owner attached seven screenshots; they are described at the end of this file.

---

@Gene

Build the redesigned card details modal from the design canvas, "Pass 2 — refined A, by context":

https://claude.ai/artifact/5APyUXzvaj9ULB7X8Xv3F7 (7 artboards: Deck Overview/Printings/Copies, Collection Overview/Copies, Explore Overview, Rulings). All data on the canvas is sample data; the layout and behaviour are the spec.

## Goal

One card details modal used in three contexts (deck, collection, explore), replacing the current CardWindow and absorbing InstanceDetailPanel. Same shell everywhere; only the header actions, the rail summary and the Overview right-hand panel change per context.

## Current code (read first)

- src/components/CardWindow.tsx: CardWindowProvider, CardWindow, RolesSection, TypesSection. Category save via onSaveCategories; roles via /api/decks/[deckId]/cards/[cardId]/roles.
- src/lib/card-window-stored-roles.ts: ROLE_SLUG_LABELS, ROLE_SOURCE_LABELS, mergeWindowRoles, applyOwnerAction.
- src/components/collection/InstanceDetailPanel.tsx: per-copy rows (condition, storage via StorageLocationSelect, assigned deck), short decks, reassign, /api/allocation/replace-with-original, bulk selection via isInstanceSelected/onToggleInstance.
- src/components/CardWindow.test.tsx, CardPopover, CardGrid, CardGroupSection, CardsTab (current entry points).
- src/app/explore (CommanderBrowser, SuggestedCommanders): currently has no card modal.

Report anything in the codebase that contradicts this spec before building.

## Shell (all contexts)

- Dialog, desktop 1080×600 fixed. Content never grows the modal; each tab body scrolls internally (flex column, min-height:0, overflow:auto on the tab body only).
- Grid: 252px left rail | main.
- Rail: card image (212px wide, 5:7), status badge, a 3-row key/value list (context-specific, see below). On the Printings tab, hovering or focusing a printing row swaps the rail image to that printing (no fetch storm: debounce, reuse the CardImage cache).
- Main header: card name (20px/600) + mana cost as mana symbols; subline = full type line, rarity and, in deck context, the deck name. Context actions right-aligned, then the close button (aria-label "Close card details").
- Tabs (proper tablist/tab/tabpanel, arrow-key navigation): Overview | Printings (count) | Copies (count) | Rulings (count). Copies is hidden when the user owns 0 copies AND context is explore. Remember the last tab per context for the session.
- Below `sm`: full-screen sheet. Rail collapses to a header strip (64px thumbnail + badge + key/values in one line); tabs scroll horizontally; the Overview two-column layout stacks.
- Mana colour pips, swatches (solid = original, hatched = proxy, grey = in another deck, hollow outline = free/available) and status badge styles must match the deck side panel tokens already being built. Shared tokens, not copies.

## Overview tab

Left column (all contexts, read-only card facts in one place):

- Oracle text in a recessed box, mana symbols rendered inline.
- Stats row: Mana value, Colour identity (pips), P/T or loyalty when present, Subtypes. Hide empty ones. Supertypes and card types are already in the header subline; drop TypesSection's three chip groups.
- Oracle tags as chips, capped at 3 visible plus "+N more" to expand. Owner-added tags show a dot and can be removed; "+ Add tag" opens a combobox. See GATE 1 before building this.

Right column, by context:

- Deck: panel "In this deck": Category (select, existing primary_category save), Also in (additional_categories as chips, add/remove), "Why it's here" textarea (autosave on blur with a debounce, "Saved" / error + retry status, aria-live polite). If the slot is not sleeved, a hint linking to the Copies tab.
- Collection: panel "Where your copies are" (each copy: swatch, location = deck or storage, state + condition) and "Decks waiting for it" (decks with this card planned but not sleeved, from the existing short-decks data; action = Sleeve free copy when a free copy exists, else Add proxy).
- Explore: panel "Build with it": primary "Start a deck with <card> as commander" (only if it can be a commander), "Add to a deck that fits <identity>" listing decks whose colour identity covers the card (reuse /api/allocation/valid-decks), show 3 then "N more", and "Add to buying list" when owned = 0.

## Printings tab

- Table: radio | thumb | Set | No. | Rarity | Finish | You own | Price. Filters: All, You own, Foil. Sort: Newest, Cheapest.
- Deck context: the radio sets the slot's intended printing. It does NOT attach or detach a physical copy. If the slot is sleeved, the radios are disabled and a note says the printing follows the sleeved copy; to change it, swap the copy in Copies.
- Collection and explore: no radio; row action "Add a copy" (collection) or nothing (explore).

## Copies tab

Every physical copy of this card in any printing (match on oracle_id, not printing).

- Deck context: columns Where | Printing | Condition | State | action. Actions: "Sleeve here" (free copy), "Move here" (copy sleeved in another deck), "Swap in" (when this slot is already sleeved), none for proxies elsewhere. Moving a copy out of a deck that is Playable must warn inline that the deck drops to Assembling, before confirming. If the slot is unsleeved, show the info note at the top.
- Collection context: this replaces InstanceDetailPanel. Columns: checkbox | Printing | Condition (inline select) | Stored in (StorageLocationSelect) | Assigned to | Price | overflow menu (move to deck, unassign, delete). Proxies get "Replace with original". Keep bulk selection working through isInstanceSelected/onToggleInstance and the BulkActionBar. Condition and storage save on change.
- Condition is edited only here, per physical copy (NM, LP, MP, HP, DMG). It is not shown as editable in the deck Overview.

## Rulings tab

- Rulings per oracle card (Scryfall rulings endpoint, keyed by oracle_id), cached server-side. Date + text per row, max-width ~760px for readability, empty state "No rulings for this card." Same in every context and printing.

## GATE 1: Oracle tags (do not skip)

1. Confirm a data source for Scryfall Oracle tags per card, covering the whole card pool. Scryfall Tagger tags may only be reachable through `otag:` search, not bulk data. Report what's available, its rate limits and terms, before writing code.
2. Deck health (ramp/draw/removal/wipes) currently reads roles. Do not remove the roles pipeline. Propose a tag → health-group mapping (and how owner add/remove of tags affects health counts, matching today's owner role overrides) and wait for approval.
3. Until 1 and 2 are approved, ship the Overview with the existing roles rendered in the new chip style, labelled as tags are planned.

## GATE 2: "Why it's here" storage

There's no existing field. Propose the column (deck_cards level, nullable text, length cap), migration, RLS and API route. Wait for approval before migrating.

## Build order (stop for review after each)

1. Shell + deck context: Overview (with roles fallback), Printings, Copies, Rulings. Replace CardWindow at its current entry points.
2. Collection context: Overview + Copies, retire InstanceDetailPanel. Verify bulk selection and every existing allocation action still works.
3. Explore context: wire into CommanderBrowser/SuggestedCommanders.
4. Oracle tags, after GATE 1 approval.

## Acceptance

- Modal is 1080×600 on desktop in every context; no tab makes the modal taller.
- Changing a printing never changes which physical copy is attached.
- Every save shows a pending, saved or error state with retry; a failed save changes nothing.
- Keyboard: tabs, radios, selects and row actions all reachable; focus returns to the opening trigger on close.
- Contrast: text 4.5:1, swatches and pips 3:1 against the modal background.
- Update CardWindow.test.tsx and add tests for: printing change in deck context, move-copy warning, collection condition/storage save, explore with 0 owned (Copies tab hidden), rulings empty state.
- Playwright: one screenshot per context at desktop and mobile widths.

---

# Screenshots the owner attached (described by Gene; sample data)

All seven are dark-theme, a single modal on a dark backdrop, left rail with a "Card image" placeholder (portrait 5:7) and below it a status pill and a 3-row key/value list; main area with the card name and mana pips (grey number pip, coloured pips), a bold type line then "· Rare" and, in deck context, "· Rocco's Secret Sauce"; tabs underlined on the active one, counts in small grey text after the label; outlined buttons top right, then a square close button with an X.

1. Deck · Overview (Elvish Archdruid). Rail: pill "Not sleeved" (dashed outline); Printing "Set A · #045", Price "$2.10", Commander "Legal". Header action "Remove from deck". Tabs: Overview, Printings 14, Copies 3, Rulings 3. Left column: recessed box with oracle text in two paragraphs ("Other Elf creatures you control get +1/+1." and "{T}: Add {G} for each Elf you control."); stats row MANA VALUE 3, IDENTITY (green pip), P / T 2 / 2, SUBTYPES Elf, Druid; ORACLE TAGS chips "mana-dork", "anthem-creature-type", "• tribal-lord ×" (owner-added, with dot and remove x), link "+4 more", and a dashed chip "+ Add tag". Right column: bordered panel "IN THIS DECK": Category select "Ramp"; "Also in" chip "Lords" and a round "+" button; "Why it's here" textarea "Lord and mana engine in one. With a handful of elves it pays for Overwhelming Stampede."; under it "Saved" on the left and "Sleeve a copy in the Copies tab" on the right.

2. Deck · Printings tab. Rail image placeholder reads "Image of the hovered printing: Set B · #212 foil". Filter pills "All 14" (selected), "You own 3", "Foil"; "Sort" select "Newest" on the right. Table columns: radio, thumbnail, SET, NO., RARITY, FINISH, YOU OWN, PRICE. Rows: Set A · in this deck (selected radio, highlighted row with left accent bar) 045 Rare Nonfoil 1 $2.10; Set B 212 Rare Foil 1 $4.80; Set C 098 Common Nonfoil 1 $0.90; Set D 176 Rare Nonfoil – $1.40; Set E 301 Rare Etched – $6.20; Set F 067 Uncommon Nonfoil – $0.60. Footnote: "Picking a printing you own doesn't sleeve it. Do that from Copies."

3. Deck · Copies tab. Info bar with an (i) icon: "This slot has no copy yet. Sleeve a free one, or move one from another deck." Columns WHERE, PRINTING, CONDITION, STATE, action. Rows: hollow square swatch "Binder 2", "Set C · #098", LP, "Free", primary button "Sleeve here"; solid grey swatch "Auntie Ool", "Set B · #212 · foil", NM, "Sleeved · Playable deck", outlined button "Move here"; hatched swatch "The Fairmaker", "Set A · #045", –, "Proxy", no action. Footnote: "Moving a copy out of Auntie Ool leaves that slot unsleeved, so it drops from Playable to Assembling."

4. Collection · Overview. Rail pill "You own 3"; Collection value $7.80, Cheapest $0.60, Commander Legal. Header actions "Add to a deck" (outlined) and "Add a copy" (filled). Left column as in 1 (same tags). Right panel "WHERE YOUR COPIES ARE": solid swatch Auntie Ool "Sleeved · NM"; hollow swatch Binder 2 "Free · LP"; hatched swatch The Fairmaker "Proxy". Then "DECKS WAITING FOR IT": "Elfball with Partners / Planned, not sleeved" with button "Sleeve free copy"; "Rocco's Secret Sauce / Planned, not sleeved" with button "Add proxy".

5. Collection · Copies tab. Columns: select-all checkbox, PRINTING, CONDITION, STORED IN, ASSIGNED TO, PRICE, menu. Rows: "Set B · #212 · foil", select NM, select "Deck box", solid swatch "Auntie Ool", $4.80, kebab menu; "Set C · #098", select LP, select "Binder 2", hollow swatch "Unassigned", $0.90, kebab; "Set A · #045 · proxy", –, select "Deck box", hatched swatch "The Fairmaker", –, button "Replace with original". Footnote: "Condition and storage save as you change them. More actions: move to a deck, unassign, delete."

6. Explore · Overview (commander you don't own): Lathril, Blade of the Elves, pips 2 B G, "Legendary Creature — Elf Noble · Mythic". Header action "Start a deck" (filled). Tabs: Overview, Printings 4, Rulings 2 (no Copies tab). Rail pill "You don't own it" (dashed); Cheapest $1.20, Commander Legal, EDHREC decks [count]. Oracle text: "Menace", "Whenever Lathril ... create that many 1/1 green Elf Warrior creature tokens.", "{T}, Tap ten untapped Elves you control: Each opponent loses 10 life and you gain 10 life." Stats: MANA VALUE 4, IDENTITY B G pips, P / T 2 / 3, SUBTYPES Elf, Noble. ORACLE TAGS "token-generator", "evasion", "drain", "+3 more" (no add). Right panel "BUILD WITH IT": full-width filled button "Start a deck with Lathril as commander"; "Or add it to a deck that fits B G"; rows Elfball with Partners [Add], Murky Business [Add], World Breaker [Add]; link "2 more decks"; divider; "Not in your collection" with button "Add to buying list".

7. Any context · Rulings tab (Elvish Archdruid, deck context header). Rows: date on the left in grey ("1 Oct 2007", "1 Oct 2007", "1 Apr 2008"), ruling text on the right with a small grey "Sample ruling" under each. Footnote: "Rulings belong to the card, so they're the same in every printing and every view."
