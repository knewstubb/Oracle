# Figma text-to-line gap check (read-only)

## 1. In plain words (for the owner)

**Where the app differs from the design, worst first**

1. **"Strategy & bracket" and "Deck health" titles in the left rail.** In the design the title sits 16 px under the line above it, and the content starts 8 px (Strategy) or 12 px (Deck health) under the title. In the app the title sits 5 px lower than that, and the content starts 5 px further down. The cause is the small "Edit" link next to each title. It is a 25 px tall button, and it pushes the title down. These two are the clearest match for "the gap between the text and the line".
2. **The setting window opened from "Edit" on Deck health, tab names ("Strategy", "Deck health").** The design has the tab underline 8 px under the tab name. The app has 13 px, so the underline looks detached.
3. **The line above "Mana production" in the rail.** The design has 12 px of space above and 12 px below that line, and the line stops 16 px short of each rail edge. The app has 16 px above and about 17 px below, and the line runs edge to edge.
4. **Card group headings ("Commander (2)", "Creature (40)" and so on) and the first card under them.** The design gives the heading 12 px of space above and below, so the heading sits roughly centred between the card's top edge and the line under it. The app gives 8 px. The first card row under the line also starts about 5 px lower than in the design. The Figma frame for this is the older "Redesign / Deck" frame, so check that it is still the intended look.

**Already matches the design (difference under 2 px):** the rail commander block, the "Cards" count area and chips spacing, "Mana curve" title (0.8 px off), the line above "Opening hand" and the text under it (0 px), and the bottom spacing of every rail section (16 px).

**Not in the design, so nothing to match:** the page tab bar (Cards, Picklist, Workbench and so on) and its underline, and a legality box. The deck-page frames have no tab bar. Legality now appears as a chip ("Legal for Commander") in the Cards area, and its spacing matches.

**What you would see after matching:** the two rail titles move up 5 px and sit close to the line above, the content under them moves up 5 px, the Mana production line gets tighter and shorter, card group headings get a little more air, and the tab underline in the settings window moves up 5 px under the tab name.

**Question (which place did you mean?)**
- **Recommended: the rail titles (Strategy & bracket, Deck health).** They are the biggest and most visible gap, and the cause is simple.
- Option 2: the card group headings and the lines under them.
- Option 3: the tab underline, in the settings window. Note the page's own tab bar has no Figma drawing to match.

## 2. How this was checked

- **Figma source.** File `YCoOUFO1BOsUUxAPbh52TZ`, page "Redesign". Figma tools worked. The brief gave no URL, so I used the file key and frame ids recorded in `.agents/tasks/rail-figma-spec.md` and the reports: rail frame 344:1775, states sheet 350:1562 (modals G/H), page layout drawing 365:3032 (dimensions only), and the list frame 282:1010. Figma gaps are the distance between box edges read with `get_metadata` (positions and sizes) and `get_design_context` for group headers (padding values).
- **App.** `npm run dev -- -p 3002` (Turbopack worked). Deck `1127550923` (Elfball) at 1600x1100. Distances are `getBoundingClientRect` box edges in CSS px. The Edit dialog was opened and closed by reloading; nothing was saved. The dev server is stopped, no application code, database or git state changed (only files under `.agents/tasks/` were created).
- **Box edge versus visible ink.** Box gaps are used for the table. The app's rail title has a 15 px line box where the design has a 12 px one, so the visible letters sit about 1.5 px further from box edges in the app. This does not change the ranking, and it makes the Mana curve title (0.8 px by box) about 2 px by eye.

## 3. Table

Gap = space between box edges. "Diff" = app minus Figma. Shots are in `.agents/tasks/figma-gap-check/`.

| # | Location | Figma gap (px) | App gap (px) | Diff | Where it is set | Shot |
|---|---|---|---|---|---|---|
| 1 | Strategy & bracket: line above to title | 16 | 21 | +5 | `src/components/deck-rail/RailEditLink.tsx` (Button `py-1`, `border`, 15 px line = 25 px tall) inside the row in `src/components/deck-rail/RailSection.tsx` (`items-center`), also the Strategy section in `DeckRail.tsx` | 01-02 |
| 2 | Strategy & bracket: title to content | 8 | 13 | +5 | same | 01-02 |
| 3 | Deck health: line above to title | 16 | 21 | +5 | same | 01-02 |
| 4 | Deck health: title to content | 12 | 17 | +5 | same | 01-02 |
| 5 | Mana production: content above to line | 12 | 16 | +4 | `RailSection.tsx` `p-4` (bottom padding of the Mana curve section) | 03 |
| 6 | Mana production: line to title | 12 | 16.8 | +4.8 | `RailSection.tsx` `border-t ... p-4`, plus 16.5 px header row | 03 |
| 7 | Mana production line width | inset 16 each side (254 wide) | full width (286) | n/a | `RailSection.tsx` `border-t` on the section | 03 |
| 8 | Group heading: card edge to text | 12 | 8 | -4 (ink about -2.3) | `src/components/CardGroupSection.tsx:136` (`py-2`) | 04 |
| 9 | Group heading: text to line below | 12 | 8 | -4 (ink about -2.3) | same | 04 |
| 10 | Group line to first row text | 8 | 12.9 | +4.9 | `CardGroupSection.tsx` list `py-1` plus row `py-1.5`, row 36 px tall (design 31) | 04 |
| 11 | Settings window: tab name to underline | 8 | 13 | +5 | `src/components/deck-strategy/StrategyWindow.tsx:235` (`min-h-11 ... border-b-2`) | 05 |
| 12 | Mana curve: line above to title | 16 | 16.8 | +0.8 | `RailSection.tsx` (11 px "Avg CMC" makes the row 16.5 px) | none (under 2) |
| 13 | Mana curve: title to content | 12 | 12.7 | +0.7 | same | none |
| 14 | Opening hand: line above / line below to text | 12 / 12 | 12 / 12 | 0 | `RailProduction.tsx` hand-odds `border-t pt-3` | none |
| 15 | Commander block: last text to line | 16 | 16 | 0 | `DeckRail.tsx` `p-4` | none |
| 16 | Cards: line to count, chips, checklist | 16 / 12 / 12 | 16 / 12 / 12 | 0 | `RailCards.tsx` | none |
| 17 | Every rail section: content to line below | 16 | 16 | 0 | `RailSection.tsx` | none |
| 18 | Page tab bar: tab name to underline | not drawn | 7.5 | n/a | `src/components/ui/tabs.tsx` line variant (`after:bottom-[-5px]`), used in `src/app/decks/[id]/page.tsx:322` | none |
| 19 | Legality box | not drawn (replaced by a chip) | no box | n/a | `RailCards.tsx` | none |

Screenshots (rows with a difference of 2 px or more): `01-02-rail-strategy-and-deck-health.png`, `03-rail-mana-production-divider.png`, `04-card-group-headers.png`, `05-settings-modal-tabs.png`. `00-overview.png` is the whole page for orientation. Shots 03 and 04 are the same scrolled view.

## 4. Conclusions and recommended fixes (nothing implemented)

1. **Cause of rows 1-4:** the Edit link is taller than the 10 px title and centres the title in a 25 px row. The design row is 12 px high. Fix: make the Edit link's click area overlap without adding row height (negative margin such as `-my-[7px]` on the link, or an absolute-positioned hit area), and use a title line-height of 12 px so the row is 12 px. This also removes the 3 px title-height difference everywhere. Trade-off: the smaller Edit target was already accepted in `docs/oracle/reports/2026-11-21-developer-rail-figma-pass.md` (question 3), but the visible area stays small.
2. **Rows 5-7:** the design puts "Mana curve" and "Mana production" in one section with an inset divider and 12 px either side. The app uses two sections. Fix: render Mana production as part of the same section (or give it `border-t` inside padding with `pt-3` and drop the previous section's bottom padding).
3. **Rows 8-10:** change the group heading padding to `py-3` and use 11 px text with a 13 px line, and make rows 31 px tall (`py-2` with a 15 px line). Check with the owner first: the list frame 282:1010 predates the rail redesign, and the deck-page layout work (`2026-11-22-developer-deck-page-layout.md`) did not touch it.
4. **Row 11:** reduce the gap in `StrategyWindow.tsx` (remove `min-h-11`, use 8 px between text and underline). The 44 px minimum height is a touch-target rule, so decide whether to keep it.
5. **Out of scope but noted:** status chips are 28.5 px tall in the app against 25 px in the design, the Deck health tiles in the app are a list with a "See all" button where the latest Figma frame shows a 2-column tile grid, and the rail shows a "Mana by turn" section the design does not.

## 5. Challenges and open questions

- No locked decision is challenged.
- Which location the owner means is unknown (see section 1).
- Frame 282:1010 is older than the latest rail frame (344:1775). The design may have changed for the group headings since.
- No Figma frame shows the deck page tab bar, so "match the design" cannot be checked there.
