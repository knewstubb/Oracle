# Deck rail redesign — owner spec (verbatim, 2026-11-20), owner overrides, and screenshot description

Design canvas (not reachable by agents): https://claude.ai/artifact/9v8VxLRMRV1WstDARh4tQg . The owner attached one screenshot of the five artboards; it is described at the end. Where the canvas and the spec disagree, the spec wins. Where the spec and the OWNER OVERRIDES below disagree, the overrides win.

## OWNER OVERRIDES (2026-11-20, answers to Gene's conflict check; binding)

1. Deck health: KEEP the Command Zone template (locked decision D-061 in docs/oracle/decisions.md), not EDHREC averages as targets. Rows and ranges: Lands 35 to 38, Ramp 10 to 12, Card Advantage 10 to 12, Targeted Removal 10 to 12, Board Wipes / Mass Disruption 3 to 6, and Game Plan & Win Conditions as a plain total with no range and no verdict (all six always show). Apply the spec's LOOK to these: verdict line, shortfalls first, meters (6px track, fill), amber delta '−N' only when below the minimum, no Short/Met/Ok/Heavy words or icons, neutral fill when in range, over-range stays neutral. The meter must show the range (minimum and maximum), not a single target tick; propose the exact marking in the design step. EDHREC average appears only in the footnote as a reference figure ('EDHREC average for reference · N decks', with the amber 'small sample, treat as rough' when N < 1,000). The spec's 'Targets: EDHREC average · N decks' footnote wording is replaced accordingly. Claude-proposed ranges (D-061, later slice HC-05) are not in this job, but the row design must allow a 'proposed, not confirmed' state later.
2. Wording follows the allocation terminology convention and docs/oracle/specs/vocabulary.md: a free owned copy waiting in storage is 'Open' (the spec's 'Available' is renamed 'Open'); an empty slot in a deck under 100 is 'Empty slot' (the spec's 'Open slot' / legend group 'Open' is renamed; propose the legend group wording, for example 'Sleeved / Not sleeved / Empty'); copies held by other decks are 'In other decks'. The card details window already uses 'Open' in this sense; keep both consistent.
3. Commander art: follow the NEW spec (full-width header clipped to the card's top radius; partners side by side). This replaces the earlier 'equal radius on all four corners' request for the rail art.
4. 'No green as a status colour' applies to the rail and the deck page (and the Cards tab list after GATE C). Do NOT change the deck tiles on the deck list (Playable shown in green) or the import screen's green 'Original' choice in this job.
5. Strategy block: follow the spec (a 'Strategy' label with one Edit link that opens the Strategy window, plus the '+ Set bracket' dashed chip link); the whole-block button from the earlier design goes.

## Owner spec (verbatim)

@Gene

Redesign the deck rail (left side panel on the deck page) end to end.

Design reference: https://claude.ai/artifact/9v8VxLRMRV1WstDARh4tQg

Artboards: Rocco (3 colours, shortfalls), Sliver (5 colours, healthy, bracket/summary unset), Arti-facts (84/100, not legal), Example (every card state, mono-colour), Elfball with Partners (partners, 0 sleeved, unverifiable cards). Panels 4 and 5 contain invented data; layout and behaviour are the spec. Where the canvas and this prompt disagree, this prompt wins (the canvas predates the planned-vs-sleeved model and the card container).

## Read first, report contradictions before building

- src/components/deck-rail/: DeckRail, RailCommander, RailCards, RailHealth, RailCurve, RailColourNeeds, DeckMenu, railBreakpoint + tests.
- src/components/deck-strategy/: StrategyBlock, StrategyWindow.
- src/lib/: deck-legality.ts (evaluateCommanderLegality, GET /api/decks/[id]/legality), deck-status-label.ts, deck-status.ts, card-status.ts, deck-health.ts, deck-health-server.ts, mana-analysis.ts (parseManaCost, analyzeColorRequirements, countLandSources), deck-colour-identity.ts, command-zone (isCommanderRow, isCompanion), move-here.ts.
- The category group card component used in the Cards tab list (CardGroupSection or equivalent) and its surface/border/radius tokens.
- salt_score is already on the deck object and passed to RailCommander.

## Principles

1. Colour means mana. W U B R G and colourless are the only hues in the rail. Status uses neutral for OK and amber for problems. No green as a status colour.
2. Exceptions, not confirmations. Fine rows go quiet; only problems get colour, a delta and a verdict line.
3. No number shown twice. Remove "100 in deck", the duplicated colour identity text ("White, Red, Green"), and the five ownership rows that repeat the bar.
4. Status is never colour-only: every state has an icon and text.

## Container

- Render the rail inside the same card component as the category group cards: same surface, border, radius. No extra elevation, no lighter fill; it joins the set of cards, it doesn't outrank them.
- Align the card's top edge with the top of the tab row; inset it by the same gutter the group cards use from their column edge.
- Commander art is the card's full-width header (two images side by side for partners), clipped to the card's top radius.
- Column stays sticky to the viewport with its own overflow-y scroll (as now).
- Re-check every contrast value against the card surface token, not a hard-coded hex.

## Tokens (define once, shared with the card details modal work)

- Mana fills on the card surface: W #F0E6B8, U #4C9BE8, B #8E7F9E, R #E5604D, G #3DAA6D, C #9AA0A6. Each must reach ≥3:1 against the card surface (WCAG 1.4.11); adjust lightness, not hue, if one fails (black is the likely failure).
- Mana symbols: one shared coloured mana-symbol component for cost and identity. Use whatever symbol set the list already uses if it can render in colour; otherwise report options before adding a dependency.
- Card-state swatches, distinct by pattern as well as tone: Original solid #C9CFCB; Proxy 45° hatch; Available (owned, unsleeved) hollow outline; Basics (generic planned) dotted; In other decks #6E7571; Unowned amber; Open slot empty track.
- Warning amber #F2B84B. Muted text must pass 4.5:1 at 11–12px on the card surface.
- Section labels: 11px, 600, uppercase, letter-spaced, muted. Sections divided by a hairline, 20px padding.

## Sections, in order

### 1. Header
- Art, deck name.
- Command zone: one row per commander with its own mana symbols. With 2+ commanders: a role chip from command_zone_role (Partners, Partner with, Background, Friends forever, Doctor's companion) and a "Combined identity" row. Companion is not in the command zone (see Cards → Outside the 100).

### 2. Strategy (replaces the bracket/summary box)
- "Strategy" label + one Edit link (opens StrategyWindow).
- Chips: "Bracket 3" and "Salt 0.6". Salt moves here from the commander row and shows whether or not a bracket is set.
- Unset bracket: dashed "+ Set bracket" chip (link to StrategyWindow). Never an amber warning.
- Summary line below; unset = muted italic link "Add a one-line summary of how this deck plays".

### 3. Cards
- Headline: "100 / 100 Planned" (planned list size vs 100; count commanders; exclude companion, maybeboard, sideboard) with "Est. value $484.18" right-aligned, full precision.
- Segmented bar, one segment per card state, filled = sleeved, the rest not yet. Legend grouped "Sleeved / Not sleeved / Open"; hide zero-count categories.
- "Basics short: Forest, Swamp" in amber when planned generic basics exceed what's owned (same data as today, new wording).
- "To buy: N unowned cards · $X" when unowned > 0 (reuse buying-list maths).
- "Outside the 100" chips when present: Companion (name, and whether sleeved), Maybeboard count, Tokens count.
- Status ladder under the bar, after a hairline:
  a) Legality, three states:
     - Legal: neutral check, "Legal for Commander", subline listing what was checked: "100 cards · singleton · colour identity · no banned cards" (+ "partner pair valid" when 2+ commanders).
     - Not legal: bordered amber banner, ✕ icon, "Not legal yet", bullets for every issue: "16 cards short of 100", "2 cards over 100", "1 banned card: <name>", "<name> is outside the colour identity", "<name>: more than one copy".
     - Unverified: amber dot, "Legal so far", subline "N cards couldn't be checked: <name>, <name> + N more. Nothing found illegal." Used when card data is missing for any card and no known issue exists.
  b) Build status, the existing automatic Brewing / Assembling / Playable: discrete icon + word + exact count, e.g. "Assembling · 62 of 100 sleeved". Icons: empty ring = Brewing, half ring = Assembling, check circle = Playable. Not a proportional ring. Count always shown.
  c) If legality is Not legal: "Playable needs a legal list first." under the status.

### 4. Deck health  (SEE OWNER OVERRIDE 1: Command Zone ranges, not EDHREC targets)
- Verdict line: amber dot + headline when anything is short ("Light on ramp and removal"); neutral check + "Well covered" otherwise.
- Rows, shortfalls first. Each: label | meter (6px track, fill, 2px tick at the target) | "have / target" | amber delta only when short ("−8"). Fill neutral when met, amber when short. Remove the "Short"/"Met"/"Ok"/"Heavy" words and icons.
- Over-target rows ("Heavy") stay neutral; only add a muted "+N" if you have evidence over-target is a problem for that group (report, don't invent).
- Footnote "Targets: EDHREC average · N decks"; when N < 1,000 append amber "small sample, treat as rough".

### 5. Mana (merges curve and colour needs)
- Verdict line: "<Colour> is under-supplied" / "Balanced across N colours" / mono-colour "Mono-colour: nothing to balance".
- Curve: "Avg MV ≈ X" right-aligned; bars stacked by card colour (multicolour split evenly across its colours, colourless grey); drop the empty 0 column; lands excluded, caption says so.
- Colour balance, one row per identity colour: mana symbol, then two thin bars on one % scale: solid = share of coloured pips (demand), outlined = share of coloured sources (supply), each labelled. Amber chip "−N pts" when supply trails demand by ≥5 points. Mono-colour shows a single line instead.
- Footnote: "Lands counted: basics and well-known duals only. Rocks and utility lands aren't included." Report whether countLandSources can include rocks and utility lands cheaply; until it does, the under-supply chip is the strongest warning this section may show.

## Card list consistency (Cards tab, same PR series)
- Rows use green checks for sleeved and monochrome mana symbols. Propose and, after approval, move the list to the rail's status language: neutral check for sleeved, the existing distinct icons for proxy/unowned (keep the blue shield or map it to the proxy swatch), and the shared coloured mana-symbol component. One status language and one symbol set per page.

## Gates (stop and wait for approval)

GATE A, legality (lib/deck-legality.ts + route):
- Add deck size: under 100 and over 100 (count commanders; exclude companion, maybeboard, sideboard).
- Add the unverified state for cards with missing card data / legality "unknown". Elfball has four: Khalni Ambush // Khalni Territory, Find // Finality, Revitalizing Repast // Old-Growth Grove, Bridgeworks Battle // Tanglespan Bridgeworks. They look like split/double-faced name matching failures; find and report the cause in the card-data lookup.
- Add partner-pair validity if missing.

GATE B, Playable rule:
- Today: full list, every card sleeved. Proposed: every planned card sleeved AND legality is Legal or Unverified (a known issue blocks Playable). List every deck whose status would change (Murky Business at 101 and Yedora at 102 are expected) before switching.

GATE C, card list consistency changes above.

## Build order (stop for review after each)
1. Container + tokens + principles 1–4 applied to the existing rail components (no section restructure yet).
2. Header, Strategy, Cards with the ladder (current legality rules).
3. Deck health and Mana.
4. GATE A, then GATE B.
5. GATE C (card list).

## Acceptance
- Rail matches the five canvas states inside the card container.
- No green status colour anywhere in the rail (and in the list after GATE C).
- No duplicated numbers per principle 3.
- Text 4.5:1, fills/symbols/swatches 3:1 against the card surface.
- Works at every railBreakpoint width; nothing clips at the narrowest.
- Tests (update DeckRail.test.tsx, add as needed): legality three states; size short/over; Playable gating; salt in Strategy with and without bracket; partner command zone and combined identity; companion in Outside the 100; zero-count legend hiding; small-sample footnote; colour under-supply threshold; mono-colour balance line.
- Playwright screenshots: Rocco, Sliver, Arti-facts, Elfball, desktop and the narrowest rail width.

Check with me for any conflicts before beginning

---

# Screenshot description (one image, five narrow dark artboards side by side; sample data in 4 and 5)

Common shape: a narrow dark card with a grey 'Commander art' header block (two blocks 'Commander art' and 'Partner art' side by side on Elfball), deck name in bold, commander name with coloured mana pips at the right, then sections separated by hairlines with small uppercase muted labels: STRATEGY (with 'Edit' at the right), CARDS, DECK HEALTH, MANA.

1. Rocco's Secret Sauce (Rocco, Cabaretti Caterer; pips W R G). STRATEGY chips 'BRACKET 3' and 'SALT 0.6', then the line 'Norin the Wary is the real commander. Rocco fetches him, and his ETB/LTB pings everyone.' CARDS '100 / 100 Planned' left and '$484.18 Est. value' right; a segmented bar mostly light grey with a hatched end; legend '94 Original', '6 Proxy'. Ladder: check 'Legal for Commander' with subline '100 cards · singleton · colour identity · no banned cards'; check-circle 'Playable · 100 of 100 sleeved'. DECK HEALTH verdict amber dot 'Light on ramp and removal'; rows Ramp (amber fill) '14 / 22' amber '−8', Removal '2 / 5' amber '−3', Draw '11 / 7', Wipes '2 / 1', Lands '36 / 35', each with a meter and a tick; footnote 'Targets: EDHREC average · 10,995 decks'. MANA verdict amber dot 'Green is under-supplied'; Curve with 'Avg MV ≈ 2.9', bars for 1 to 7+ stacked in W, R, G and grey with counts above (13, 14, 20, ...); caption 'Stacked by card colour · lands excluded'; Colour balance legend 'Pips (demand)' solid and 'Lands (supply)' outlined; rows W '39% pips / 44% lands', R '25% pips / 25% lands', G '36% pips / 31% lands' with an amber chip '−5 pts'; footnote 'Lands counted: basics and well-known duals only. Rocks and utility lands aren't included.'

2. Sliver me timbers (The First Sliver; pips W U B R G). STRATEGY dashed chip '+ Set bracket' and 'SALT 1.7'; italic link 'Add a one-line summary of how this deck plays'. CARDS '100 / 100 Planned', '$730.98'; legend '61 Original', '39 Proxy'. 'Legal for Commander' with the same subline; 'Playable · 100 of 100 sleeved'. DECK HEALTH check 'Well covered'; rows Ramp 13/14, Removal 7/8, Draw 5/4, Wipes 2/1, Lands 37/37 all neutral; footnote 'Targets: EDHREC average · 20,274 decks'. MANA check 'Balanced across five colours'; curve 'Avg MV ≈ 3.3' with five-colour stacks; colour balance rows for W U B R G with pips and lands percentages and no chips.

3. Arti-facts (Mendicant Core, Guidelight; pips W U). STRATEGY '+ Set bracket', 'SALT 0.5', summary link. CARDS '84 / 100 Planned', '$266.43'; legend '83 Original', '1 Proxy', '16 open slots'. Amber bordered banner with ✕ 'Not legal yet' and bullet '16 cards short of 100'. Half ring 'Assembling · 84 sleeved, 16 slots open', then 'Playable needs a legal list first.' DECK HEALTH amber dot 'Light on ramp'; Ramp 8/16 amber '−8', Removal 2/3, Draw 14/13, Wipes 1/1, Lands 34/34; footnote 'Targets: EDHREC average · 17,739 decks'. MANA amber dot 'White is under-supplied, Blue slightly'; curve 'Avg MV ≈ 2.9'; colour balance W '44% pips / 28% lands' amber '−16 pts', U '56% pips / 47% lands' amber '−9 pts'.

4. Example deck — every card state ([Commander name]; pip G). STRATEGY 'BRACKET 2', 'SALT 0.8', summary link. CARDS '95 / 100 Planned', '$212.40'; bar with every pattern; legend grouped: SLEEVED '44 Original', '9 Proxy'; NOT SLEEVED '10 Available' (hollow), '6 Basics' (dotted), '22 In other decks' (grey), '5 Unowned' (amber); OPEN '5 slots'; line 'To buy: 5 unowned cards · $41.10'. Amber banner 'Not legal yet' with bullets '5 cards short of 100' and '1 banned card: [Card name]'. Half ring 'Assembling · 52 of 95 sleeved', 'Playable needs a legal list first.' DECK HEALTH 'Light on removal'; Removal 3/6 amber '−3', Ramp 15/14, Draw 8/7, Wipes 1/1, Lands 35/36; footnote 'Targets: EDHREC average'. MANA check 'Mono-colour: nothing to balance'; curve 'Avg MV ≈ 3.1' all green; Colour balance single line with G pip 'Every pip is green, so there's no split to check.'

5. Elfball with Partners (art and partner art side by side). COMMAND ZONE label with chip 'Partners'; rows 'Miara, Thorn of the Glade' (B pip? shown purple-ish) and 'Numa, Joraga Chieftain' (G pip); 'Combined identity' with pips B G. STRATEGY '+ Set bracket', 'SALT 0.6', summary link. CARDS '100 / 100 Planned', '$193.86'; legend NOT SLEEVED '19 Available', '14 Basics', '20 In other decks', '47 Unowned'; amber line 'Basics short: Forest, Swamp'. Amber dot 'Legal so far' with subline '4 cards couldn't be checked: Khalni Ambush, Find // Finality + 2 more. Nothing found illegal.' Empty ring 'Brewing · 0 of 100 sleeved'. OUTSIDE THE 100 · EXAMPLE chips 'COMPANION [Card name]', 'MAYBEBOARD 12', 'TOKENS 5'. DECK HEALTH 'Light on ramp and lands'; Ramp 12/18 '−6', Lands 32/34 '−2', Draw 10/11, Removal 9/7, Wipes 2/0; footnote 'Targets: EDHREC average · 300 decks · small sample, treat as rough' (the last part amber).
