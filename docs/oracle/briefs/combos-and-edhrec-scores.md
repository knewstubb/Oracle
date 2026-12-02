# Brief: Combos and EDHREC card scores
Gate 1. Drafted 2026-11-22 by Gene. **Status: Gate 1 APPROVED 2026-11-22 (owner answered all seven questions, below).** Nothing is built.
Audit (Gate 2): `docs/oracle/reports/2026-11-22-gene-combos-and-edhrec-scores-audit.md`

## What this is
Two pieces of card data that matter for deck advice, available to you in the app and to Claude through the connector:

1. **Combos** from Commander Spellbook: which combos a deck already has, and which are one card away.
2. **EDHREC card scores** for your own commanders: how many decks play each card (inclusion) and how much more often it shows up with this commander than with others (synergy).

## How it works (decided 2026-11-22)
- Oracle asks the source only when someone asks, then **saves a copy**. It does not download Spellbook's whole list (the July trial did that, about 106,000 combos, and it was removed). Claude does not browse the websites itself.
- Combos are checked **per deck**, using the deck's own cards.
- EDHREC scores are loaded **only for your own commanders** (about 24 decks).
- Every page view reads the saved copy. The sources are never called just because a page opened.

## Scenarios

**1. You open the Combos tab on a deck that has never been checked.**
You have a deck (for example Prosper) and no saved result. The tab shows a loading state, checks the deck, then shows two sections. **In your deck**: every combo whose cards are all in the deck, with its cards and what it does in plain words (for example "Infinite mana"). **One card away**: each combo missing one card, naming the card and saying whether you own it. If you own it, an Add to deck button appears.

**2. You open the Combos tab again later.**
The saved list shows at once, with "Checked 20 Nov". A **Check again** button re-runs it. If the deck's cards changed since the last check, the list updates by itself (scenario 4).

**3. You ask Claude: "What combos are already in Prosper and which are one card away?"**
Claude gets the same two lists you see in the app. For each one-card-away combo it knows the missing card and whether you own it, and whether that copy is free or already in another deck (for example "you own it, it is in Korvold"). Claude tells you when the result was checked.

**4. A deck changes.**
You add or remove a card, by hand or through Claude. The next time the Combos tab opens, or Claude asks, the deck is checked again. For example: you add Dockside Extortionist, and a "One card away" combo moves to "In your deck". Whether you own a card is always read fresh, so it is never out of date even when the combo list was saved last week.

**5. You ask Claude which of EDHREC's top cards for Korvold you are missing.**
Claude gets Korvold's top cards with their scores, and for each card: do you own it, and is it already in the deck. For example: "Sol Ring: in 92% of Korvold decks, you own it, it is in the deck. Mana Vault: 61%, you own it, it is not in the deck. Teferi's Protection: 40%, you do not own it."

**6. A source is down or slow.**
- Combos tab: it shows the last saved list with the **Out of date** label, one short message, and a **Try again** button. If nothing was ever saved, it says "Couldn't check combos" with Try again. Loading never runs on forever; it ends in a result or a message.
- Claude: told that the source could not be reached and, if a saved copy exists, gets it with its date, marked out of date.
- A failed check is never shown as "no combos".

**7. A commander has no EDHREC page** (for example a brand-new commander). Claude is told "EDHREC has no scores for this commander yet", not an empty list.

## What must never happen
- Old data shown as if it were fresh. Anything saved shows its date, and anything we could not refresh says Out of date.
- A loading state that never ends (D-030). Every wait ends in a result or a clear message with a retry.
- Another user's decks, collection or saved results shown to you. Saved combo results belong to one user. Saved EDHREC scores are public data, so they are shared, and "do you own it" is always worked out from your own collection.
- This feature changing your collection. Checking combos and loading scores only read your cards. Cards only get added to a deck when you press Add to deck, or Claude does it under the existing undo and approval rules.
- Calling Commander Spellbook or EDHREC on every page view, or in bulk. Calls happen only for a first check, Check again, a changed deck, a scheduled or requested score refresh, or a Claude request.
- A failed lookup turned into "no combos" or "you do not own it".
- Treating a combo as "in your deck" when a card is only on the Maybeboard (maybeboard cards are ignored, as for other checks).

## New words
- **Combo check**: the saved result of comparing one deck's cards with Commander Spellbook. Shows "Checked <date>".
- **In your deck** (combo): every card of the combo is in the deck's main list.
- **One card away** (combo): exactly one card of the combo is missing from the deck.
- **Card score** (EDHREC): two numbers per card for one commander. **Inclusion** is the share of that commander's decks that play the card. **Synergy** is how much more often it appears with this commander than with others.
- Existing words reused: **Out of date**, **Checking**, **Couldn't check**, **Try again** (vocabulary), and the card states Original, Proxy and Unowned. For a card you own that is in another deck, the label is **Claimed by <deck>** and the action is **Sleeve**, not "claim" or "pull".
- Credit: the Combos tab says "Combos from Commander Spellbook" with a link, as Spellbook asks.

## Questions for you (my recommendation first)

**Q1. Do EDHREC scores show anywhere in the app, or only to Claude at first?**
Recommend: Claude only at first. You would see no new screen for scores; Claude's answers would use them. Alternative: show a small "in 92% of decks" note on suggestions or card rows. That needs a design first and is a second piece of work. Trade-off: Claude-only ships sooner and keeps the card rows uncluttered.

**Q2. How long does a saved combo check stay fresh?**
Recommend: it never expires by time, because a combo check only changes when the deck changes (the list updates by itself then). It shows "Checked <date>" and you can press Check again. Alternative: re-check automatically after 30 days, to pick up combos Spellbook added. Trade-off: new combos from Spellbook would not appear until you press Check again or change the deck. (EDHREC scores are different: they drift weekly, so I suggest they count as fresh for 14 days, the same as Deck health.)

**Q3. Is the Add to deck button in the first version?**
Recommend: yes, but only for a card you own. It adds the card to the deck's list as a planned card, and you sleeve it later as usual. If the card is claimed by another deck, the row says "Claimed by Korvold" and offers no button in the first version. Alternative: no button at first, names only. Trade-off: the button saves a trip to the deck's card search, but it is the first place this feature changes a deck, so it needs its own undo check.

**Q4. Which commanders count as "yours" for EDHREC scores?**
Recommend: every deck that has a commander. Oracle has no Active or Inactive switch for decks, so there is no "active" list to use (about 24 decks today). Alternative: a hand-picked list of commanders, which you would have to maintain. Trade-off: all decks costs about 24 requests to EDHREC per refresh, which is small.

**Q5. What order: combos first, scores second, or both together?**
Recommend: combos first, then scores. Combos fix a visible tab that has no working combo list today. Scores follow as a separate slice, because loading them is a write to the hosted database that needs your approval (the combos change to how results are saved needs it too, but it is smaller). Alternative: both together, which delays the Combos tab until the scores are ready.

**Q6 (new, from the audit). Is it OK for Claude to trigger a fresh combo check or score refresh through the connector?**
Recommend: yes. Claude may ask for a check; Oracle fetches and saves the copy, and nothing in your collection or decks changes. Alternative: Claude can only read what the app already saved, and you press Check again in the app first. Trade-off: with the alternative, Claude sometimes answers "not checked yet, open the Combos tab first".

**Q7 (new, from the audit). EDHREC's terms.** EDHREC's terms say personal, non-commercial use and no automated requests, and it has no official public interface. Oracle already uses it this way for Deck health. Recommend: keep requests few and slow (about 24 commanders, at most once per two weeks each, one at a time), and ask EDHREC for permission before any public, multi-user version. Alternative: drop EDHREC scores until that is answered. Do you want me to hold the scores slice until EDHREC replies, or go ahead for your own use?

## Owner answers (2026-11-22) — Gate 1 APPROVED
All seven recommendations were accepted, with these details.
- **Q1. Claude only at first.** No new screen for scores. A small in-app note ("in 92% of decks") is a LATER item and needs a design first.
- **Q2. Combo checks never expire by time.** They re-check only when the deck's cards change or the owner presses Check again. EDHREC scores count as fresh for 14 days.
- **Q3. Add to deck is in the first version, only for a card the owner owns.** It adds a planned card; sleeve later as usual. A card claimed by another deck shows "Claimed by <deck>" with no button. The button needs its own undo check.
- **Q4. EDHREC scores for every deck that has a commander** (about 24).
- **Q5. Order: combos first, then scores as a separate slice.**
- **Q6. Claude may trigger a fresh combo check or score refresh through the connector.** Nothing in the collection or decks changes.
- **Q7. Go ahead for the owner's own use.** Keep EDHREC requests few and slow: about 24 commanders, at most once per two weeks each, one at a time, with identifiable and polite request headers if supported. **EDHREC permission must be asked before any public multi-user version.** (Also noted in the report.)
Still needed before any build: Gate 3 design (Combos tab, Add to deck), owner approval for each hosted database change, and a throwaway rehearsal first.
