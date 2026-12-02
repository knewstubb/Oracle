# Deck rail: measured Figma spec (source of truth for the style pass)

Figma file YCoOUFO1BOsUUxAPbh52TZ, page Redesign, frame 344:1775 (Sliver Hivelord variant) plus 344:1488 (partners), 350:1562 (states sheet: A to H). Figma units are px at 1x. Fonts are Inter. Token names are the Figma variable names (map them to the app's existing design tokens; do not invent new colours).

## Rail shell
- Rail card: width 288 (column 320 including 16 outer padding), radius 12, 1px border border/subtle, fill bg/surface. Sections sit inside with 1px divider lines (border/subtle) between them. Section padding 16 on all sides; gap between items inside a section 12.

## Commander block (top, no padding on the block)
- Art 288 x 150 full width at the top. Header below: padding 16, gap 8.
- Deck name: 20 / Semi Bold / text/primary.
- Commander row: name 13 / Medium / text/primary, then colour pips 16x16 (round), gap 2, pips right-aligned in the row. Partner decks: one row per commander (gap 8 between rows). Background or Companion: a line with a small tag (11, uppercase, outlined) plus the card name 13 Regular.

## Cards section (padding 16, gap 12)
- Count row: count 28 / Medium (amber signal/warning when not 100, else text/primary); "/ 100 cards" 12 / Regular / text/secondary (gap 6, baseline-aligned); right side: price 13 / Medium / text/primary above "Est. value" 10 / Regular / text/secondary, right-aligned.
- Status chips row (gap 6): each chip is pill (radius 999), padding 5 top and bottom, 7 left, 9 right, gap 5, 1px border border/default, fill bg/surface-hover; icon 13x13; label 11 / Semi Bold / text/primary. Playable and Legal icons are green (signal/success); chip fill, border and text stay neutral. Assembling uses half-filled circle, Brewing a flask, Not legal an amber warning icon.
- Problem checklist (only when there is a problem): box padding 8, gap 8, radius 10, 1px border border/subtle, fill bg/canvas. Row: icon 16x16 (amber warning), text 12 / Medium / text/primary, optional right value 12 / Medium ("71 / 100"). One line only.

## Strategy and bracket (padding 16, gap 8)
- Label row: "STRATEGY & BRACKET" 10 / Medium / text/secondary, uppercase; "Edit" 10 / Medium / accent (right).
- Content row (gap 8): bracket box 40x40, padding 4, radius 6, 1px border, fill bg/canvas, number 24 / Semi Bold centred (dash when unset, secondary colour); summary text 12 / Regular / text/primary (prompt text is text/secondary).

## Deck health (padding 16, gap 12)
- Label row: "DECK HEALTH" 10 / Medium / secondary; "Edit" 10 / Medium / accent.
- Verdict row (gap 8): 16x16 icon (amber warning, or neutral tick when healthy) + sentence 12 / Medium / text/primary, wraps to two lines.
- Tiles: 2 columns, gap 8 (rows gap 8). Tile padding 8, gap 2, radius 8, 1px border. Neutral tile: fill bg/canvas, border border/subtle. Problem tile: fill signal/warning-bg, border amber at 45% opacity. Tile content: label 11 / Regular / text/secondary (single line, must not truncate; names are Ramp, Board Wipes, Card Advantage, Lands, Targeted Removal, Game Plan); number row baseline gap 4: count 20 / Semi Bold (amber when a problem, else text/primary), "/ 10-12" 11 / Regular / secondary, then a 14x14 arrow icon (amber) for problem tiles only. Game Plan tile: count plus "Total" 11 secondary. Fixed tile order: Ramp, Board Wipes, Card Advantage, Lands, Targeted Removal, Game Plan. No info lines under the tiles.

## Mana section (padding 16, gap 12)
- Curve header: "MANA CURVE" 10 / Medium / secondary uppercase; right "Avg CMC 2.9" 11 / Medium / text/primary.
- Bars: 7 columns of 24px width (no gap, bars fill column), bar radius 2, gap 4 between count and bar and label; count above 10 / Regular / secondary; mana value below 10 / Regular / secondary (selected: 10 / Semi Bold / primary). Bars one teal; selected bar lighter teal. Bar heights proportional (about 1.65 px per card).
- Breakdown panel: padding 10, gap 8, radius 8, 1px border border/subtle, fill bg/canvas. Title row: "Mana value 4" 11 / Medium / primary; right "14 cards" 11 / Regular / secondary. Colour bar: height 8, radius 2, segments gap 1, proportional. Legend: dot 8x8 + "2 White" 11 / Regular / secondary, gap 4 inside item, gap 12 between items, wraps. Multicolour is purple (status/brewing token).
- Divider, then MANA PRODUCTION header the same as the curve header, right "34 Lands" 11 / Medium / primary.
- Pips and Sources: rows gap 10; row = label 11 / Regular / secondary (52 wide) + bar height 6, radius 2, segments gap 1, mana colours, no legend, no percentage text (exact values on hover).
- Divider, then "Opening hand (7 cards)" 11 / Regular / secondary; three figure boxes (gap 8, equal width), padding 8 10, radius 8, 1px border border/subtle, no fill: percent 16 / Semi Bold (first amber when 20% or more), label 10 / Regular / secondary ("0-1 lands", "2-4 lands", "5+ lands"). Then three metric lines (gap 12 between, 11 / Regular / secondary left, value 11 / Medium right; amber under 60% for land drops): "3rd land drop on turn 3", "4th land drop on turn 4", "Flooded by turn 6 (7+ lands in 12 cards)".

## Deck settings modal (Deck health tab) (states sheet G and H)
- Width 720, padding 24, gap 24, radius 17, 1px border border/subtle, fill bg/surface. Header: title 20 / Semi Bold, deck name 12 secondary, close button 30x30 radius 10. Tabs 13 / Medium with 2px underline on the active tab. Choice cards: padding 16, radius 12, radio 16px, title 13 / Semi Bold, description 12 secondary; selected card has a neutral border and bg/surface-hover fill. Table: radius 12, rows padding 10 16, name 13 Regular, "N now" 12 secondary, range inputs 52x28 radius 8, 13 text. Claude proposal row: "Claude proposes 10-12" 12 secondary + Confirm and Decline buttons (12, radius 8, padding 6 12).
