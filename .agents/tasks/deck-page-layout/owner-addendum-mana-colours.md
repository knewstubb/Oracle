# Owner addendum (request 7): mana colours must be correct everywhere on the deck page

The owner says: "ensure all mana icons/components use the correct mana colours. The green in particular looks wrong in the bars."

Do this in the same pass as requests 1 to 6:
- Find every place the deck page and rail draw a mana colour (rail colour pips on the commander rows, the curve breakdown bar and legend dots, the Pips and Sources bars, mana symbols in card rows, any chip or dot) and make each one use ONE shared set of mana colour tokens, not hard-coded or duplicated values.
- Figma mana colour values (source of truth for the rail): white #F5F0C1, blue #6BA5C4, black #6C6C6C (the app currently uses #8E7F9E app-wide for Black; a previous review flagged changing it app-wide as out of scope, so do NOT change the app-wide Black token; instead list the Figma value versus the app value as an owner question), red #D4836A, green #7BC4A0, colourless #CBC2BF, multicolour (purple) #8F51D5.
- Green specifically: the owner says the green in the bars looks wrong. Measure what the bars actually render (computed colour, including any opacity, blend mode or filter) versus #7BC4A0, find the cause, and fix it for the rail bars and legend dots. Report before and after values.
- White, Blue, Red, Colourless, Multicolour in the rail must equal the Figma values above (or the existing app token if it already equals them; report any difference).
- Do not change card-row mana symbols elsewhere in the app unless they share the same token and are clearly wrong; list anything you leave as an owner question.
