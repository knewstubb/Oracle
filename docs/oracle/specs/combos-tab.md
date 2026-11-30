# Spec: Combos tab (deck page)
Role: Designer. Gate 3 design for `docs/oracle/briefs/combos-and-edhrec-scores.md` (Gate 1 approved 2026-11-22). Audit: `docs/oracle/reports/2026-11-22-gene-combos-and-edhrec-scores-audit.md`.
Mockup: `docs/oracle/mockups/combos-tab.html` (open in a browser; state buttons across the top, Laptop/Phone switch, and a switch that makes Add to deck succeed or fail).
Inputs: `specs/vocabulary.md` (sections 3, 5), D-012, D-013, D-014, D-015, D-025, D-030, the allocation terminology convention, and the existing `CombosPanel`.
Scope: the Combos tab and Add to deck only. EDHREC scores have no screen (owner decision Q1). Nothing here is built.
Updated 2026-11-22 with the owner's answers to the six questions (section 12). Answers are now decisions in section 13.

## 1. The problem
The Combos tab is a dead end today. It shows "No combos documented yet. Ask Kiro…" (the chat it points to is gone), or a list with a fixed "Out of date" label that is not tied to any date. The owner brews decks and wants two answers: which combos does this deck already have, and which are one card away and what would that card take (do I own it, is it free)? A wrong answer is worse than none, so a failed check must never look like "no combos", and a wait must never run on forever (D-030).

## 2. Principle
- **Visibility of system status (Nielsen #1) and D-030.** Checking, Updating, Out of date and Couldn't check are states in their own right. A saved list stays on screen while anything refreshes.
- **Quiet default, loud exception (D-014).** Every card shows a status chip, so no sentence is needed to explain a card's state. The quiet chips (Original, Planned) are grey outlines. Colour is spent only on Proxy, Claimed and Unowned, and the decision sits on the one missing card in each "One card away" combo.
- **Object-action mapping (D-015).** Add to deck sits on the missing card's own row, inside the combo it completes. Check again and Try again sit in the tab's own top bar.
- **Colour plus word plus icon (D-012).** Every status chip has an icon and a word.

## 3. What the owner sees
Top of the tab: title "Combos", the date ("Checked 20 Nov"), a **Check again** button, and the line "Combos from Commander Spellbook" (link, as Spellbook asks). Below it, two sections, each with a count:

1. **In your deck.** Every card of the combo is in the deck's main list. Each combo is a card with the result in plain words as its title (for example "Infinite colorless mana") and its cards as rows. **Every card row has a status chip**: **Original** (a real copy is in the deck), **Proxy** (a proxy is in the deck) or **Planned** (on the list, no physical copy in it yet). A Planned card counts as part of the combo, because the card is in the deck. There is no written note about Planned (owner decision Q1). Maybeboard cards never count as in the deck.
2. **One card away.** Same combo card. The cards the deck has are rows with the same Original / Proxy / Planned chips. The missing card is a highlighted row marked "Missing", with its status chip and, only when it can be added, an **Add to deck** button. If the missing card is on this deck's Maybeboard, the row also shows an **On your Maybeboard** chip, and Add to deck moves it to the main list as Planned.

Missing-card row by situation:

| Situation | Chip | Extra words | Button |
|---|---|---|---|
| You own a free original | Open (ring icon) | "You own it, a free copy is in storage" | Add to deck |
| You own only a free proxy | Proxy (mask icon) | "You own a proxy, it is free" | Add to deck |
| All your copies are in other decks | Claimed by Korvold (lock icon) | none | **None** |
| You own none | Unowned (minus icon) | none | None |
| Ownership could not be read | "Couldn't check ownership" (error icon) | none | None, plus Try again for the tab |

Chip words for every card in a combo (one word per fact, outline badge with icon and word, D-012; no new colours):

| Chip | Where | Meaning | Icon | Colour |
|---|---|---|---|---|
| Original | Cards in the deck | A real copy is in this deck | check | Grey (secondary text) |
| Proxy | Cards in the deck, and the missing card | A proxy is in the deck / you own a free proxy | mask | Teal |
| Planned | Cards in the deck | On the list, no copy in it yet. Counts as in the deck | dashed ring | Grey, dashed outline |
| Open | Missing card | You own it and a free copy is in storage | ring | Grey (primary text) |
| Claimed by Korvold | Missing card | All your copies are in other decks | lock | Amber |
| Unowned | Missing card | You own none | minus | Pink |
| On your Maybeboard | Missing card, together with its ownership chip | The card is on this deck's Maybeboard | list | Grey |

Wording reconciliation with `specs/vocabulary.md` (not edited, needs owner approval, D-043): "Original" and "Proxy" match the vocabulary's copy-type words. "Planned" matches its placement word, and "In deck" is not written on any chip here because the section heading "In your deck" already says it (the vocabulary shows In deck as a filled badge shape plus the copy type, which is what Original and Proxy are). "Open" follows the allocation terminology convention and the owner's "one word" answer (Q5), where the vocabulary says "Available". "Claimed by <deck>" follows the convention and the brief, where the vocabulary says "Unavailable" plus "In <deck>". "On your Maybeboard" is new.

Sorting: the most-played combos first (Spellbook popularity, highest first), in both sections. "One card away" is one list in that order (owner decision Q2).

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
| Success | The combo moves from "One card away" to "In your deck", with the new card showing a **Planned** chip (like every other card, no extra note). A message appears: "Added Dockside Extortionist to Prosper as Planned. Sleeve it when you are ready." with **Undo** and a dismiss button. The tab then re-checks in the background (state 4 look, quiet) so the list matches Spellbook's answer |
| Undo | Removes the planned card and returns the combo to "One card away". Message: "Removed Dockside Extortionist from Prosper." |
| Undo fails | "Couldn't undo. Dockside Extortionist is still Planned in Prosper." with Try again |
| Maybeboard Add | The missing card is on this deck's Maybeboard. Add to deck moves it to the main list as Planned. The combo moves to "In your deck" with a Planned chip. Message: "Moved Mana Crypt to Prosper as Planned." with **Undo** |
| Maybeboard Undo | Moves the card back to the Maybeboard and the combo returns to "One card away". Message: "Moved Mana Crypt back to the Maybeboard." |
| Maybeboard Undo fails | "Couldn't undo. Mana Crypt is still Planned in Prosper." with Try again |
| Maybeboard Add fails | "Couldn't move Mana Crypt. Nothing was changed." with **Try again**. The row stays as it was |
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
| `ComboCardRow` | `name` (front), `backName?`, `thumb`, `status` (`original`, `planned`, `proxy`; always shown as a chip) | Existing card thumbnail and name styles |
| `MissingCardRow` | `name`, `backName?`, `ownership` (`open`, `proxy`, `claimed`, `unowned`, `unknown`), `claimedBy?`, `onMaybeboard` (shows the On your Maybeboard chip), `onAdd` | Existing outline status badge from the vocabulary, `Button` |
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
- `inDeck[]`: `result` (plain words, from Spellbook's produced features), `cards[]` each `{ name, backName?, oracleId, status: original | planned | proxy }`, `popularity`
- `oneAway[]`: `result`, `have[]` (as above), `missing` `{ name, backName?, oracleId, ownership: open|proxy|claimed|unowned|unknown, claimedByDeckName?, onMaybeboard }`, `popularity`
- `ownership` is read fresh from the collection on every load, never from the saved copy (brief).
- The Add to deck action reuses the existing "add a card to the deck's list as Planned" action and its undo. For a Maybeboard card it reuses the existing move between Maybeboard and main list, and Undo moves it back. If either undo cannot be reached from the tab, that is a gap for the Architect.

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
| Chips, cards in the deck | Original / Proxy / Planned |
| Chips, missing card | Open / Proxy / Claimed by Korvold / Unowned / Couldn't check ownership, plus On your Maybeboard when it applies |
| Side words | "You own it, a free copy is in storage" / "You own a proxy, it is free" |
| Add button | Add to deck |
| Adding | Adding… |
| Add success | Added Dockside Extortionist to Prosper as Planned. Sleeve it when you are ready. [Undo] |
| Undo done | Removed Dockside Extortionist from Prosper. |
| Maybeboard add success | Moved Mana Crypt to Prosper as Planned. [Undo] |
| Maybeboard undo done | Moved Mana Crypt back to the Maybeboard. |
| Maybeboard add failed | Couldn't move Mana Crypt. Nothing was changed. [Try again] |
| Maybeboard undo failed | Couldn't undo. Mana Crypt is still Planned in Prosper. [Try again] |
| Add failed | Couldn't add Dockside Extortionist. Nothing was changed. [Try again] |
| Undo failed | Couldn't undo. Dockside Extortionist is still Planned in Prosper. [Try again] |
| Empty | No combos found for this deck. / Commander Spellbook knows no combo that uses these cards, and none that is one card away. |
| Down, saved | Out of date · Checked 20 Nov. / Couldn't reach Commander Spellbook, so this is the list from 20 Nov. / Your deck and your cards are unchanged. [Try again] |
| Down, nothing saved | Couldn't check combos / Commander Spellbook didn't answer. Nothing has changed in your deck. [Try again] |
| Show more | Show 12 more (screen reader: "Show 12 more One card away combos") |

Words kept from the allocation convention: **Claimed** is the status ("Claimed by Korvold"), **Sleeve** is the action, and "Add to deck" is the one new action word (it makes a **Planned** card). We never write "claim this card", "pull" or "Unclaim".

## 9. Accessibility
- No new colour pairs. Chips use existing tokens: Original, Planned, Open and On your Maybeboard grey (secondary text), Proxy teal, Claimed amber, Unowned pink, all as 1 px outlines with icon and word on the dark surface, which the vocabulary mockup already passes (AA, 4.5:1 for text; text itself stays primary or secondary text colour, only the border and icon take the status colour). D-013: none of these are WUBRG hues.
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

## 12. Questions for the owner: answered 2026-11-22
All six are answered and recorded as decisions in section 13.
- **Q1 (changed).** A Planned card counts as part of a combo if it is in the deck. The "Sleeve the card to be able to play it" note is dropped as redundant. Every card in every combo shows a status chip instead.
- **Q2 (approved).** "One card away" is ordered most-played first, one list.
- **Q3 (approved).** The Combos tab stays hidden on very narrow screens for now. The phone layout stays designed but not enabled.
- **Q4 (approved).** A missing card on the Maybeboard shows "On your Maybeboard". Add to deck moves it to the main list as Planned. Undo puts it back.
- **Q5 ("stick with one word").** Open is used for a free copy everywhere in this feature. The Cards tab word "Available" is aligned to Open in a later task (backlog item, the Cards tab is not changed now).
- **Q6 (approved).** A free proxy counts as owned: Proxy chip, and the Add to deck button shows.

## 13. Decisions (owner confirmed 2026-11-22 unless marked)
- Planned cards count as "In your deck" for combos (Q1). Every card in every combo has a status chip; no written Planned note.
- Most-played first, one list in each section (Q2).
- The tab stays hidden on very narrow screens (Q3).
- A Maybeboard card shows "On your Maybeboard"; Add to deck moves it to the main list as Planned; Undo moves it back (Q4). Owned rule: the button shows only when the card is owned (Open or Proxy); a Maybeboard card Claimed by another deck or Unowned shows its chips and no button.
- Open is the word for a free copy in this feature (Q5).
- A free proxy counts as owned (Q6).
- No time expiry for combo checks: re-check when the deck's cards change or Check again is pressed. "Checked <date>" and "Check again" wording stands.
- Add to deck only for an owned card. A card Claimed by another deck shows its chip and no button.
- Not yet confirmed: sections show 10 combos then "Show N more"; hard stop on the first check at 20 seconds; "Add to deck" as the action word with a message offering Undo and a quiet re-check.

## 14. Challenges to locked decisions
None. Note for Gene: `vocabulary.md` retires "Claimed" as a status (use Unavailable plus "In Korvold"), while the brief and the allocation terminology convention use "Claimed by <deck>". This spec follows the brief (owner decision 2026-11-22). If approved, the vocabulary and the Cards tab should be aligned in a later task.
