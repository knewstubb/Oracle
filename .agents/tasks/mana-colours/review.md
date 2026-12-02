# Review: mana-colours
Verdict: APPROVED. No blockers.

Evidence
- tokens.css holds the Figma values: white #F5F0C1, blue #6BA5C4, red #D4836A, green #7BC4A0, colourless #CBC2BF, multicolour #8F51D5. The old --mana-fill-w/u/r/g/c/multi copies are removed. A grep of src found no remaining references to them.
- The rail (RailCurve, RailProduction, ManaSymbol) reads the shared --mana-* vars through ui-tokens.ts. The fills are solid backgrounds with no opacity, so the computed colour equals the token. The report states these values come from reading the code, not from a browser.
- Black is unchanged: --mana-black #9E9E9E, --mana-fill-b #8E7F9E, #150B00 in the status card, identity dots and brew cards. The deck-tile Black moved from hex #9E9E9E to var(--mana-black), which resolves to the same value.
- Non-mana colours are untouched. The #D3202A severity red in AnalysisTab was restored in commit 5b4cfcb and lines 605 and 772 still use it.
- The remaining hex copies are the MANA_FILL_HEX table in ui-tokens.ts and the settings page defaults. contrast.test.ts checks the table against tokens.css, so drift fails the test. #8F51D5 in DeckTile, deck-status-label and CreateFolderModal is a separate Figma status/folder colour, not a mana colour.
- Every var() substitution feeds a backgroundColor, background, gradient or colour. No hex-alpha string concatenation was found.
- Recorded checks in the commit messages: npm test 4570/4571 pass, with one known flaky unrelated failure on the first run and a clean rerun. tsc shows the 4 baseline errors and lint shows 1 baseline error. No new failures against baseline.
- Contrast tests: all six pass the 3:1 rule, and the report lists these as owner questions with nothing altered to pass. The questions are Black, card-row symbols, the multicolour contrast of 3.7:1, and colour-vision labels.
- The report exists in AGENTS.md format with a before/after table that includes the green bars (#3DAA6D to #7BC4A0).

Non-blocking notes
- Card-row mana symbols still use the icon library's own colours. The report raises this as an open owner question. The task wording says "mana symbols in card rows", so the owner should answer it.
- The settings colour editor can override --mana-* at runtime, so the rail now follows those overrides. This is consistent with "one shared token set".
