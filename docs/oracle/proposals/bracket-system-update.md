# Proposal: Commander Brackets update of 14 December 2026

Status: APPROVED 2026-12-15 by the owner ("I agree with all these proposals"). Steps A, B, C built; Steps D and E not built (see report 2026-12-15-developer-bracket-update).
Date: 2026-12-15
Author: Gene (research and proposal)

## In one paragraph

On 14 December 2026 Wizards and the Commander Format Panel changed the bracket system. Brackets were renamed, the old Brackets 4 and 5 were merged into a new Bracket 5 "Unlimited", and a new Bracket 4 "High-Power" now sits between the old 3 and the merged 5. The Game Changers list changed (10 cards in, 4 out, now about 59 cards in five categories), and Griselbrand and Sylvan Primordial are no longer banned. Oracle shows the old names today, and the numbers you saved on decks may now mean something different. Recommended: update the names and help text first (small, safe), then ask you to re-confirm each deck's bracket, and only then build the "cards imply at least Bracket N" check using the new rules.

---

## 1. What changed (research)

### Sources

| Source | Date | Type |
|---|---|---|
| Wizards, "Commander Brackets Beta Update – December 14, 2026" (magic.wizards.com/en/news/announcements/commander-brackets-beta-update-december-14-2026) | 2026-12-14 | Official |
| Wizards, "Commander Banned and Restricted Announcement – December 14, 2026" (magic.wizards.com/en/news/announcements/commander-banned-and-restricted-december-14-2026) | 2026-12-14 | Official |
| ScryCheck blog, "Updated for the December 2026 Commander Brackets Update" (scrycheck.com/blog/december-2026-commander-brackets-update) | 2026-12-14 | Third-party tool, secondary |
| Cardsrealm, "Commander revamps Brackets, unbans cards and expands Game Changers list" | 2026-12-14 | News, secondary |

### Confirmed (from the official articles)

**New bracket names and rules.** "Unless players agree otherwise", each bracket expects:

| # | New name (old name) | Turns before losing | Game Changers | Two-card combos | Extra turns | Mass land denial |
|---|---|---|---|---|---|---|
| 1 | Exhibition (unchanged) | about 9 | none | none | no intent to take more than one | none |
| 2 | Battlecruiser (was Core) | about 8 | none | none | no intent to take more than one | none |
| 3 | Clash (was Upgraded) | about 7 | up to 3, **none from Permanent Fast Mana** | **none** (the "before turn six" exception is gone) | no intent to take more than one | none |
| 4 | High-Power (**new**; was the top end of old 3) | about 5 | up to 6, of which up to 3 may be Permanent Fast Mana | allowed | allowed | none |
| 5 | Unlimited (**old 4 Optimized and old 5 cEDH merged**) | any | no limit | allowed | allowed | allowed |

Plain-words example: a deck you saved as "4 Optimized" with eight Game Changers is now a Bracket 5 deck, even though it is not cEDH. A deck you saved as "3 Upgraded" that runs Ancient Tomb or one two-card combo now belongs in Bracket 4.

**Extra turns rule.** The question is now "Do you intend to take more than one additional turn?" Rule of thumb: at most one extra-turn card per deck, and not in a deck built to recast it.

**Game Changers list.**
- Added (10): Griselbrand, Sylvan Primordial (both just unbanned), Entomb, Demonic Consultation, Tainted Pact, Displacer Kitten, Mana Drain, Mox Opal, Mox Amber, Gemstone Caverns.
- Removed (4): Biorhythm, Coalition Victory, Consecrated Sphinx, Panoptic Mirror.
- Every Game Changer now sits in one of five categories: Disruption, Tutors, Resource Advantage, Permanent Fast Mana, Combo Pieces. Only Permanent Fast Mana has a rule attached (none in Bracket 3, up to three in Bracket 4).
- Sol Ring stays legal everywhere and is not a Game Changer.

**Banned list.** Griselbrand and Sylvan Primordial are unbanned in Commander, effective 2026-12-14.

**Future check-in dates** (when the next changes may land): 8 March, 21 June, 4 October and 13 December 2027.

### Unclear or not yet confirmed

- **Which card is in which category.** The official page shows the categories through an interactive widget that could not be read. ScryCheck reports 59 cards: Permanent Fast Mana 12, Tutors 15, Disruption 17, Resource Advantage 11, Combo Pieces 4 [secondary source, not verified against Wizards]. The full per-category list must be taken from the official page or a trusted data source before building anything that counts Permanent Fast Mana.
- **Whether Scryfall has updated its Game Changer marker yet.** Scryfall marks Game Changers on each card [Approximate: based on Scryfall's public card data, not checked against today's data]. It has no category field that we know of.
- **How Commander Spellbook's combo "bracket tags" map to the new brackets.** Oracle already saves those tags for combos [Confirmed: src/lib/combo-mapper.ts]. Spellbook may change them after this update; not checked.
- **Mass land denial in Bracket 4.** The official article lists "No mass land denial" for Bracket 4. ScryCheck agrees. Confirmed in the article text, but noted here because it is a change from old Bracket 4.
- The brackets are still officially "beta" and Wizards says the Commander format page "may not be current". Expect further changes on the dates above.

---

## 2. How Oracle handles brackets today (audit)

| What | Today | Tag |
|---|---|---|
| Bracket names | 1 Exhibition, 2 Core, 3 Upgraded, 4 Optimized, 5 cEDH, chosen by you on 2026-11-19 and kept in one shared list | [Confirmed: src/lib/deck-bracket.ts] |
| Where a deck's bracket is saved | Your target bracket is saved per deck (1 to 5) through the Strategy window; an older bracket field on the deck itself is used as a fallback | [Confirmed: src/lib/connector/tools/bracket.ts] |
| Strategy window | Five bracket buttons, number first, name on hover | [Confirmed: src/components/deck-strategy/StrategyWindow.tsx, StrategyBlock.tsx] |
| New Deck window | Optional bracket dropdown with the same five labels | [Confirmed: src/components/NewDeckModal.tsx] |
| Bracket 5 does not save | Known open issue. The stored-data rule still stops at 4; the change that allows 5 (S3) is written but sitting in the drafts folder, not confirmed as applied. Picking 5 shows "Bracket 5 can't be saved yet". Claude's own bracket setting also stops at 4 | [Confirmed: src/lib/deck-strategy-window-server.ts; supabase/migrations/20261117200100_cc15b_deck_create_setup.sql; supabase/drafts/20261119100000_s3_strategy_window_fields.draft.sql] |
| Claude's help text | Tells Claude to ask you for a bracket using the old five names | [Confirmed: src/lib/connector/tools/bracket.ts] |
| Game Changers | Not stored and not counted anywhere. The "cards imply at least Bracket N" warning is built but always empty | [Confirmed: src/lib/deck-strategy-window-server.ts] |
| Bracket check (RQ-14) | Proposed in the backlog, not started; written against the old rules (for example "two-card combos" as a Bracket 4 marker) | [Confirmed: docs/oracle/backlog-details.md] |
| Banned cards | Comes from Scryfall card data and is refreshed by the card-data refresh; the deck rail shows "banned card" problems | [Confirmed: src/lib/card-data-sync.ts, src/lib/deck-rail-stats.ts] |
| Locked decisions | D-063: nothing in the app blocks or filters suggestions because of bracket. No decision names the bracket labels | [Confirmed: docs/oracle/decisions.md] |

What this means for you right now:
- The app shows names that no longer exist (Core, Upgraded, Optimized, cEDH).
- A deck saved as "4" meant "Optimized" when you saved it; today "4" means "High-Power", which is a different, lower level. Oracle cannot tell which meaning you had in mind.
- Bracket 5 matters more now: most old "4 Optimized" decks belong in 5, and 5 still cannot be saved.
- Griselbrand and Sylvan Primordial will show as banned in your decks until the card data refreshes.

---

## 3. Proposed solution

### Step A — Names and help text (small, no stored-data change)

- Change the five labels to: 1 Exhibition, 2 Battlecruiser, 3 Clash, 4 High-Power, 5 Unlimited. They live in one shared list, so the Strategy window, New Deck window, deck rail box and Claude's help text all update together.
- Add a one-line description under each bracket in the Strategy window, for example "3 Clash: up to 3 Game Changers, no fast mana, no two-card combos". This helps you pick under the new rules.
- Update Claude's instruction text to the new names and rules.

### Step B — Make Bracket 5 saveable (needs a stored-data change)

- Apply the already-written S3 change so the stored data accepts 1 to 5, and allow Claude to set 5 as well. This is the fix for the New Deck bracket 5 issue and is now more urgent.
- Needs your approval as a migration (a change to how data is stored); it is applied alone, as with earlier changes.

### Step C — Re-confirm each deck's bracket (no automatic conversion)

Because the meaning of 3 and 4 changed, Oracle should not silently convert numbers. Proposed:
- Every deck with a bracket saved before 14 December 2026 is marked "set under the old rules". The deck rail bracket box shows a small "check" marker with words, for example "Set before the Dec 2026 change, please confirm".
- In the Strategy window the old meaning is shown next to the number ("You picked 4 Optimized under the old rules. Optimized is now part of 5 Unlimited.") with the new choices.
- Choosing any bracket (even the same number) clears the marker.
- Optional helper (once Step D exists): suggest a bracket from the cards, never applied without you.

This likely needs one small stored-data addition (remembering which rules a bracket was saved under, or simply when it was last set; the "last changed" date may already be enough). To be confirmed by the Architect.

### Step D — Game Changers and the bracket check (RQ-14, rewritten for the new rules)

- Keep a Game Changers list in Oracle with each card's category, taken from the official list. Two ways to keep it current:
  - Recommended: Oracle keeps its own small list (name, category, date), updated by hand on each Wizards check-in date. Reason: Scryfall does not, as far as we know, give categories, and the Permanent Fast Mana rule needs them.
  - Alternative: read Scryfall's Game Changer marker for "is it a Game Changer", and keep only the Permanent Fast Mana list in Oracle.
- The check counts, per deck: Game Changers, Permanent Fast Mana Game Changers, extra-turn cards, mass land denial cards, and known two-card combos (from the combos work). It shows "Cards imply at least Bracket N" only when that is higher than your target, as already designed. It never blocks anything (D-063).
- New rules the check uses (cards can only prove a minimum):
  - 1 to 3 Game Changers, none fast mana: at least 3.
  - 4 to 6 Game Changers, or 1 to 3 fast mana: at least 4.
  - 7 or more Game Changers, or 4 or more fast mana: 5.
  - A two-card combo, or two or more extra-turn cards: at least 4.
  - Mass land denial: 5.
- Show each counted card with its category so you can see why, for example "Ancient Tomb (Permanent Fast Mana)".

### Step E — Banned list

- Run the existing card-data refresh so Griselbrand and Sylvan Primordial stop showing as banned. No new work expected; to be confirmed with a quick check after the refresh.

### Existing decks

- Nothing is changed automatically. Your saved numbers stay as they are until you confirm them (Step C).
- The suggested bracket from the cards (Step D) is advice only.

### Stored-data changes (proposed only, none applied)

| Change | Why | Risk |
|---|---|---|
| Apply drafted S3 (allow bracket 5 and Claude bracket 5) | Fix bracket 5 save | Already written with a rollback; rollback refuses once a deck has 5 saved |
| Possibly: note which rules a saved bracket used | Step C marker | Small; may not be needed if the "last changed" date is enough |
| New small table: Game Changers with category and date | Step D | None to existing data; needs updating on each Wizards check-in |

### Risks

- Silent misreading: if names change but numbers are not re-confirmed, old "4 Optimized" decks will read as "4 High-Power". Step C exists for this.
- Category list accuracy: the per-category list is not yet confirmed from the official source. Building Step D on a secondary list could misclassify fast mana.
- More change coming: the system is still beta, with four check-ins in 2027. The Game Changers list must be easy to update.
- Claude advice: Claude's suggestions may assume old rules until its help text is updated (Step A).

### Recommended order

1. Step A (names and help text) together with Step B (bracket 5 saves). Small and visible.
2. Step E (card-data refresh for the unbans). Quick check.
3. Step C (re-confirm each deck's bracket).
4. Step D (Game Changers list and bracket check), after the official per-category list is confirmed and the combos work can supply two-card combos.

---

## 4. Decisions for the owner

1. **Names:** use the official new names (Exhibition, Battlecruiser, Clash, High-Power, Unlimited)? Recommended: yes.
2. **Existing decks:** ask you to re-confirm each deck's bracket (recommended), or let Oracle move old "4 Optimized" decks to 5 automatically and leave the rest? Example: Korvold saved as 4 would show "please confirm" (recommended) or become 5 by itself.
3. **Bracket 5 fix:** approve applying the stored-data change that lets bracket 5 save (needed for either option above).
4. **Game Changers list:** keep Oracle's own list, updated on Wizards' check-in dates (recommended), or rely on Scryfall's marker and only keep the fast-mana list ourselves?
5. **Priority:** should this jump ahead of the current next item, or only Steps A and B now and the rest later? Recommended: A and B now, rest later.
