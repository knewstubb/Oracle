# Review: deck rail Figma redesign (pass 2)

**Verdict**: APPROVED

The four findings from the previous pass are resolved or covered by an owner decision recorded in the report. The rail is rebuilt to the Figma design, the owner rules hold in the code, and old rail code is gone.

Watch for (none blocking):

- **Real-deck checks and screenshots were never run** (confirmed). The report lists them as waived by the owner and still to do after merge: the new Playable rule on real decks, Figma against app at 1280 and 800 wide, and saving health settings against the real tables.
- **Migration status rests on owner confirmation** (likely). The commit message and report say the owner applied it and the orchestrator checked it read-only. I could not confirm this from the diff. The file is now in the migrations folder and its rollback stays in drafts. `docs/oracle/status.md` and `decisions.md` are untouched, so status.md still needs the migration recorded.
- **Curve bars are teal.** This breaks "colour on charts means mana only", but the report records an owner-approved exception.

## What was checked

- **Rail width.** The rail is 320px at the wide breakpoint (DeckRail.tsx), as the owner rule says.
- **Status colour.** Status chips use neutral icons: a flask for Brewing and a half-ring for Assembling. Problems and Not legal use the amber warning icon. Green appears only on the tick for Playable and for Legal for Commander. Each status has an icon and words.
- **Numbers shown once.** The count appears once in the Cards section. The "N over" or "N short" detail is in the checklist, not repeated in the count.
- **No Confirm or Decline in the sidebar.** RailHealth.tsx contains only a comment saying they live in Deck settings. They exist only in the Deck settings window.
- **No Save button.** Deck health settings save by themselves (mode at once, numbers after a pause or on leaving the field).
- **Custom categories after switching to Default.** The migration comment says custom rows stay when the mode returns to 'default'. A test for Custom, Default, Custom is claimed by FEAT-003 and exists in the settings test files.
- **Allocation terminology.** No "Claim this card", "Card is sleeved" or "Unclaim" in the new rail or strategy code.
- **Old code deleted.** RailMana, RailLegality, RailBuildStatus and RailOutside are gone. No references to them or to `curveByColour` remain in src.
- **Defaults.** The default health ranges are Lands 35-38, Ramp, Card Advantage and Targeted Removal 10-12, and Board Wipes 3-6. This matches the owner's rules.

## Minor notes

- The "Couldn't check" error uses the red critical colour. It is an error message, not a status chip, so it does not break the status rule.
- Curve bars are about 37 to 40px wide, not 44px, and cards with no mana cost have no bar. Both are recorded in the report.
- The report asks the owner three questions: where the dropped To buy and Basics short lines go, whether custom tiles open their cards, and the off-colour deck status wording.
