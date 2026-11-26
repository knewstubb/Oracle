# Spec: Combos tab (deck page)
Role: Designer. Gate 3 design for `docs/oracle/briefs/combos-and-edhrec-scores.md` (Gate 1 approved 2026-11-22). Audit: `docs/oracle/reports/2026-11-22-gene-combos-and-edhrec-scores-audit.md`.
Mockup: `docs/oracle/mockups/combos-tab.html` (open in a browser; state buttons across the top, Laptop/Phone switch, and a switch that makes Add to deck succeed or fail).
Inputs: `specs/vocabulary.md` (sections 3, 5), D-012, D-013, D-014, D-015, D-025, D-030, the allocation terminology convention, and the existing `CombosPanel`.
Scope: the Combos tab and Add to deck only. EDHREC scores have no screen (owner decision Q1). Nothing here is built.

## 1. The problem
The Combos tab is a dead end today. It shows "No combos documented yet. Ask Kiro…" (the chat it points to is gone), or a list with a fixed "Out of date" label that is not tied to any date. The owner brews decks and wants two answers: which combos does this deck already have, and which are one card away and what would that card take (do I own it, is it free)? A wrong answer is worse than none, so a failed check must never look like "no combos", and a wait must never run on forever (D-030).

## 2. Principle
- **Visibility of system status (Nielsen #1) and D-030.** Checking, Updating, Out of date and Couldn't check are states in their own right. A saved list stays on screen while anything refreshes.
- **Quiet default, loud exception (D-014).** Cards already in the deck are plain text. Colour is spent only on the one missing card in each "One card away" combo, because that is the decision.
- **Object-action mapping (D-015).** Add to deck sits on the missing card's own row, inside the combo it completes. Check again and Try again sit in the tab's own top bar.
- **Colour plus word plus icon (D-012).** Every status chip has an icon and a word.

## 3. What the owner sees
Top of the tab: title "Combos", the date ("Checked 20 Nov"), a **Check again** button, and the line "Combos from Commander Spellbook" (link, as Spellbook asks). Below it, two sections, each with a count:

1. **In your deck.** Every card of the combo is in the deck's main list. Each combo is a card with the result in plain words as its title (for example "Infinite colorless mana") and its cards as plain rows. If a card is on the list but **Planned** (no physical copy in it yet), that row shows an outline **Planned** chip and the combo notes "Part of this combo is Planned. Sleeve the card to be able to play it." Maybeboard cards never count.
2. **One card away.** Same combo card. The cards the deck has are plain rows. The missing card is a highlighted row marked "Missing", with its status chip and, only when it can be added, an **Add to deck** button.

Missing-card row by situation:

| Situation | Chip | Extra words | Button |
|---|---|---|---|
| You own a free original | Open (ring icon) | "You own it, a free copy is in storage" | Add to deck |
| You own only a free proxy | Proxy (mask icon) | "You own a proxy, it is free" | Add to deck |
| All your copies are in other decks | Claimed by Korvold (lock icon) | none | **None** |
| You own none | Unowned (minus icon) | none | None |
| Ownership could not be read | "Couldn't check ownership" (error icon) | none | None, plus Try again for the tab |

Sorting: the most-played combos first (Spellbook popularity, highest first). Within "One card away", combos whose missing card you can add come before the rest only if the owner wants it (question 2); the first version keeps one popularity order.

Two-faced cards: both names show, front name in normal text, then "// back name" in grey. Names wrap onto a second line on a phone and are never cut off. Ownership and Add to deck act on the card as a whole (one card, two faces).

Combos that need a card of a colour the commander does not have are not shown (Spellbook's "almost included" list already stays inside the deck's colours).

## 4. States

| # | State | What shows | Ends how |
|---|---|---|---|
| 1 | First open, nothing saved | Title, "Checking…" in the top bar (Check again button disabled with spinner), a list-shaped skeleton, and "Checking this deck…" announced politely | State 2, 6 or 8. Hard stop at 20 seconds, then state 8 |
| 2 | First result | Two sections, "Checked just now" | Stays |
| 3 | Later open | Saved list at once, "Checked 20 Nov", Check again. No spinner, no flash | Stays |
| 4 | Deck changed since the check | The saved list stays, a little dimmed, buttons inert, "Updating… Last checked 20 Nov" in the top bar. Not announced as an error | Replaces itself with state 2. If it fails: state 7 |
| 5 | Check again pressed | The button shows a spinner and "Checking…" and is disabled. The list stays and stays usable | State 2. If it fails: state 7 |
| 6 | No combos found (check worked) | "No combos found for this deck" and "Commander Spellbook knows no combo that uses these cards, and none that is one card away." No button needed; Check again stays in the top bar | Stays |
| 7 | Spellbook down, saved list exists | "Out of date · Checked 20 Nov" (the existing label and history icon), the message "Couldn't reach Commander Spellbook, so this is the list from 20 Nov." with "Your deck and your cards are unchanged.", and the top-bar button reads **Try again**. The saved list is shown below and Add to deck still works (ownership is read fresh from your collection) | Try again runs state 5. Success clears the message |
| 8 | Spellbook down, nothing saved | Error block: "Couldn't check combos", "Commander Spellbook didn't answer. Nothing has changed in your deck.", **Try again**. Never "No combos" | Try again runs state 1 |
| 9 | Long lists | Each section shows 10 combos, then **Show 12 more** (expands the rest in place, no new page). The tab itself scrolls | Stays |
| 10 | Two faces | As in section 3 | |

Edge states for the Add to deck row:

| State | What shows |
|---|---|
| Default | **Add to deck** (outline button, plus icon, 44 px high) |
| Hover / focus | Border lifts to the secondary text colour; 2 px white focus ring |
| Adding | That button only: spinner and "Adding…", disabled. The rest of the tab stays usable |
| Success | The combo moves from "One card away" to "In your deck", with the new card showing a **Planned** chip. A message appears: "Added Dockside Extortionist to Prosper as Planned. Sleeve it when you are ready." with **Undo** and a dismiss button. The tab then re-checks in the background (state 4 look, quiet) so the list matches Spellbook's answer |
| Undo | Removes the planned card and returns the combo to "One card away". Message: "Removed Dockside Extortionist from Prosper." |
| Undo fails | "Couldn't undo. Dockside Extortionist is still Planned in Prosper." with Try again |
| Add fails | Message with error icon: "Couldn't add Dockside Extortionist. Nothing was changed." with **Try again**. The row stays as it was |
| Card was changed elsewhere (the free copy was just sleeved by another deck) | Add still works, because Add to deck adds a Planned card, which does not reserve a copy (D-025). The row then reads Claimed by <deck> after the next ownership read |

The message stays 10 seconds for success (long enough to reach Undo; it does not auto-dismiss while it has keyboard focus) and until dismissed for failures.

## 5. Component inventory

| Component | Props | Built on |
|---|---|---|
| `CombosPanel` (rewrite of the existing one) | `deckId` | Existing tab content area, `Tabs` |
| `CombosTopBar` | `checkedAt`, `status` (`idle`, `checking`, `updating`, `outOfDate`), `onCheckAgain`, `onTryAgain` | `Button`, existing "Out of date" label with the `history` icon |
| `ComboSection` | `title`, `count`, `combos`, `limit = 10` | Native section with a heading, `Button` for Show more |
| `ComboCard` | `result` (plain-words string), `cards`, `variant` (`inDeck`, `oneAway`) | The bordered card style used on the current panel |
| `ComboCardRow` | `name` (front), `backName?`, `thumb`, `plannedChip?` | Existing card thumbnail and name styles |
| `MissingCardRow` | `name`, `backName?`, `ownership` (`open`, `proxy`, `claimed`, `unowned`, `unknown`), `claimedBy?`, `onAdd` | Existing outline status badge from the vocabulary, `Button` |
| `CombosSkeleton` | none | Existing `Skeleton`, shaped like three combo cards |
| `CombosErrorBlock` | `kind` (`noneSaved`, `empty`), `onTryAgain` | Existing error and empty block styles (vocabulary 5.4) |
| Undo message | `message`, `onUndo`, `onDismiss` | The existing pop-up message that offers Undo for sleeves |

## 6. Interactions
Pointer: Check again, Try again, Add to deck, Undo, Show more, and the Spellbook link are all buttons or links. Nothing else is clickable; rows are not buttons.
Keyboard: Tab goes top bar (Check again) → section 1 combos (no stops, text only) → section 1 Show more → section 2 Add to deck buttons in reading order → Show more. Enter or Space activates. After Add succeeds, focus moves to the message's Undo button; when the message goes, focus returns to the next Add to deck button, or the section heading if none is left. After Show more, focus moves to the first newly shown combo's heading (the combo cards are labelled). After Try again or Check again, focus stays on the same button (it is disabled while running, so it keeps a visible focus ring via `aria-disabled` rather than `disabled`).
Open the tab: if a saved list exists, show it and compare the saved deck fingerprint with the deck now. If different, run state 4. Otherwise do nothing. Never call Spellbook just because the tab opened with an unchanged, saved deck.
Narrow screens: the Combos tab is hidden below the small breakpoint today. Layout when shown is one column, buttons below the name when the row is too narrow (question 3).

## 7. Data binding
The saved shape is not yet in a contract; the Architect writes `docs/oracle/contracts/combos-tab.md` next. The tab needs these fields, and if any is missing the build is BLOCKED:
- `checkedAt` (date, drives "Checked <date>" and Out of date)
- `status`: `fresh` | `stale` (a refresh failed) | `none`
- `inDeck[]`: `result` (plain words, from Spellbook's produced features), `cards[]` each `{ name, backName?, oracleId, plannedOnly }`, `popularity`
- `oneAway[]`: `result`, `have[]` (as above), `missing` `{ name, backName?, oracleId, ownership: open|proxy|claimed|unowned|unknown, claimedByDeckName? }`, `popularity`
- `ownership` is read fresh from the collection on every load, never from the saved copy (brief).
- The Add to deck action reuses the existing "add a card to the deck's list as Planned" action and its undo. If that undo cannot be reached from the tab, that is a gap for the Architect.

## 8. Copy (exact)
| Where | Words |
|---|---|
| Tab title | Combos |
| Credit | Combos from Commander Spellbook (link) |
| Date | Checked 20 Nov / Checked just now |
| Button | Check again |
| Loading (first open) | Checking this deck… |
| Updating | Updating… Last checked 20 Nov |
| Section 1 | In your deck. Sub-line: "Every card of the combo is in this deck's main list." |
| Section 2 | One card away. Sub-line: "One card is missing. The deck keeps all its colours." |
| Section empty lines | "No complete combo in this deck yet." / "No combo is exactly one card away." |
| Missing label | Missing |
| Chips | Open / Proxy / Claimed by Korvold / Unowned |
| Side words | "You own it, a free copy is in storage" / "You own a proxy, it is free" |
| Planned note | Part of this combo is Planned. Sleeve the card to be able to play it. |
| Add button | Add to deck |
| Adding | Adding… |
| Add success | Added Dockside Extortionist to Prosper as Planned. Sleeve it when you are ready. [Undo] |
| Undo done | Removed Dockside Extortionist from Prosper. |
| Add failed | Couldn't add Dockside Extortionist. Nothing was changed. [Try again] |
| Undo failed | Couldn't undo. Dockside Extortionist is still Planned in Prosper. [Try again] |
| Empty | No combos found for this deck. / Commander Spellbook knows no combo that uses these cards, and none that is one card away. |
| Down, saved | Out of date · Checked 20 Nov. / Couldn't reach Commander Spellbook, so this is the list from 20 Nov. / Your deck and your cards are unchanged. [Try again] |
| Down, nothing saved | Couldn't check combos / Commander Spellbook didn't answer. Nothing has changed in your deck. [Try again] |
| Show more | Show 12 more (screen reader: "Show 12 more One card away combos") |

Words kept from the allocation convention: **Claimed** is the status ("Claimed by Korvold"), **Sleeve** is the action, and "Add to deck" is the one new action word (it makes a **Planned** card). We never write "claim this card", "pull" or "Unclaim".

## 9. Accessibility
- No new colour pairs. Chips use existing tokens: Open grey (secondary text), Proxy teal, Claimed amber, Unowned pink, all as 1 px outlines with icon and word on the dark surface, which the vocabulary mockup already passes (AA, 4.5:1 for text; text itself stays primary or secondary text colour, only the border and icon take the status colour). D-013: none of these are WUBRG hues.
- D-012: every status has a word and an icon; the mockup reads correctly in greyscale.
- Combo cards are labelled: "Infinite colorless mana, one card away". The missing row's button says "Add Dockside Extortionist to deck, for the combo Infinite mana and infinite creature tokens".
- Status messages: Checking and Updating use a polite status region. Add success is a polite status. Add failed, Couldn't check combos and Out of date use an alert once, when they appear.
- The list has `aria-busy` while updating. Motion: spinners and the skeleton shimmer stop under reduced motion.
- Touch targets 44 px. Two-faced names are one string for screen readers: "Bala Ged Recovery, back face Bala Ged Sanctuary".

## 10. Errors, in one place (D-030)
| What fails | Owner sees | Saved list | Nothing changed |
|---|---|---|---|
| Spellbook slow past 20 s, down, or rate-limited | State 7 or 8 | Kept if it exists | Yes |
| Our own save of the result fails | The new list is still shown with "Checked just now" and, quietly, nothing else; the next open checks again | n/a | Yes |
| Ownership read fails | Missing row shows "Couldn't check ownership", no Add button | Kept | Yes |
| Add to deck fails | Add failed message | n/a | Yes, the deck is untouched |
A failed check is never shown as "No combos found", and a failed ownership read is never shown as Unowned.

## 11. Testing notes (for the Tester)
Every state in section 4 can be tested with Spellbook mocked: slow, down, empty, rate-limited, and with a deck that changes. Add to deck and Undo need the separate test account. The two-faced and long-list rows need seeded combos. Do not use the owner's live data.

## 12. Questions for the owner (behaviour only)
**Q1. A combo that is "In your deck" but one card is only Planned.** For example: Prosper has Dockside Extortionist as a Planned card, so the combo "Dockside + Temur Sabertooth" is complete on paper but you cannot play it yet.
Recommend: show it under "In your deck" with a **Planned** chip on that card and the note "Sleeve the card to be able to play it". You would see it right after pressing Add to deck, which feels like progress.
Alternative: keep it under "One card away" until the card is sleeved. Trade-off: less misleading for game night, but the combo does not move when you press Add to deck, which looks like the button did nothing.

**Q2. Order inside "One card away".**
Recommend: most-played combos first, one list. Simple and matches Spellbook.
Alternative: combos you can finish today (the missing card is Open or Proxy) first, then the rest. Trade-off: handy for action, but the list jumps around after each Add to deck.

**Q3. The Combos tab on a phone.** Today the tab is hidden on very narrow screens.
Recommend: keep it hidden for the first version (no change to the tab bar) and design the phone layout (shown in the mockup) with the build, when you decide to show it.
Alternative: show it on phones now. Trade-off: the phone layout works, but the tab bar would need to scroll sideways with five tabs.

**Q4. What if the missing card is on your Maybeboard?** For example: Mana Crypt is on Prosper's Maybeboard.
Recommend: show a note "On your Maybeboard" and let Add to deck move it to the main list as Planned (undo puts it back).
Alternative: show the note with no button. Trade-off: the button saves a trip, but this is the second kind of change to a deck from this tab, so it needs the same undo check.

**Q5. Wording for a free copy.** The allocation words say **Open**, the older approved vocabulary says **Available**. The mockup uses Open, as in this task.
Recommend: Open. Alternative: Available (matches the Cards tab today). Trade-off: one of the two screens will use a different word until the other is updated.

**Q6. A free proxy.** For example: you own Mana Crypt only as a proxy.
Recommend: counts as owned: chip "Proxy" and the Add to deck button shows. Alternative: treat proxies as Unowned for this tab. Trade-off: showing it matches how Claude and the Cards tab already treat proxies.

## 13. New decisions made (need owner confirmation)
- Planned cards count as "In your deck" for combos, with a Planned chip (Q1).
- Sections show 10 combos then "Show N more".
- Hard stop on the first check at 20 seconds, then "Couldn't check combos".
- "Add to deck" is the action word; Add success message offers Undo and a quiet re-check.
- The "Missing" label and status chips are reused from the vocabulary; no new colour.

## 14. Challenges to locked decisions
None. Note for Gene: `vocabulary.md` retires "Claimed" as a status (use Unavailable plus "In Korvold"), while the brief and the allocation terminology convention use "Claimed by <deck>". This spec follows the brief (owner decision 2026-11-22). If approved, the vocabulary and the Cards tab should be aligned in a later task.
