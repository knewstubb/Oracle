# Owner direction, categories drive deck health (verbatim, two messages to Gene)

## Message 1

@Gene Planning round only. Do not build anything and do not change code, data or docs other than a proposed status.md section. This is a Gate 1 brief plus a Gate 2 audit. Stop at your Gate 2 summary and wait for me.

GOAL

Make deck health driven by the deck's own categories, with a per-deck target for each category, instead of the current rules-text classifier compared with an EDHREC average. The owner works with Claude through the MCP connector, so Claude assigns categories and proposes targets. The owner confirms the targets.

REQUIREMENTS TO AUDIT AND SCOPE

1. Default categories. Every deck starts with generic categories: Ramp, Card Advantage, Targeted Disruption, Mass Disruption, Lands. These follow the Command Zone deck template. I am recalling the exact template names from memory, so verify the names and the suggested counts against the source before using them, and tell me what you found.

2. Strategy categories. After the owner agrees the build direction, Claude proposes extra categories that serve the strategy (examples: Payoffs, Engines, Multipliers, Protection for a blink and ping deck; Sacrifice Outlets for an aristocrats deck). Custom categories appear in the deck page side panel alongside the generic ones (see DV-01, DV-02 in docs/oracle/status.md).

3. Targets. Each category can have a target range: minimum, optional maximum. Rules:

 - A category with no target shows its count only, with no verdict state.

 - Verdict states when a target exists: below minimum = light, above maximum = heavy, within range = ok.

 - Target status is "confirmed" or "proposed". An owner-set target is confirmed immediately. A Claude-set target is stored as "proposed" and shows as a count with no verdict until the owner confirms it. Claude must not be able to confirm its own targets.

 - The five generic categories keep the EDHREC average as their default suggested target when no target is set. Custom categories have no default.

4. Health reads from categories, not from rules text.

 - Currently the Oracle tools state roles are derived live from rules text "by the same rules Deck health uses". Audit exactly how health computes ramp, draw, removal, wipes and lands today.

 - Seed category membership for existing cards from that classifier, so no card drops out of a count on day one. Cards the classifier cannot place stay uncategorised, and health must show an "uncategorised" count so nothing is silently lost.

 - The five generic categories must be identified by a stable kind, not by display name. Renaming "Ramp" to "Mana" must not break health.

5. Multiple categories per card. The deck data returns categories as an array, and set_card_category exists. Verify the actual rule: how many categories a card can hold, whether the first one determines the group it appears under in the list, and whether anything else depends on order. Health counts a card once in every category it belongs to. Confirm this does not double-count anything in the total card count.

6. Lands. Lands get a target like any other category. Show "mana sources" (lands plus ramp pieces) next to the land count. Land count must be MDFC-aware as already specified in RQ-13.

7. Odds read-out. For each category with a count, show the chance of holding at least one by a given turn, computed in code (hypergeometric, no replacement). Example: protection, 2 cards in 100, 12 cards seen by turn 5, about 23%. Reuse the RQ-13 maths and do not build a second implementation. Define the assumptions (cards seen by turn N on the play and on the draw, mulligans ignored) and display them as an estimate.

8. MCP surface. Claude must be able to: list a deck's categories and targets, assign cards to categories (already possible via set_card_category), create or rename a category, propose a target, and read health. Every Claude change goes through the existing ai_change_log path with a required one-line reason, shown in History (DV-04), undoable for 7 days. Confirming a target is an owner-only action.

OUT OF SCOPE

 - The per-card "why" field and the Keep flag. That comes later, once categories are driving health.

 - In-app AI chat (paused, see DV-03).

 - Changing the owner-set Target bracket or bracket warnings (RQ-14).

DELIVERABLES AT GATE 2

 - What health computes today and where (files and functions).

 - The stored-data change needed (new tables or columns for category definitions, targets, and target status), written as a proposal for approval. Do not apply any migration.

 - Whether categories are per-deck or shared, and what happens to existing custom category names.

 - Your answers to requirement 5 (multiple categories) and requirement 1 (template names).

 - Risks and a slice plan for Gate 4, smallest useful slice first.

 - Any requirement above you think is wrong or too heavy. Say so and propose the smaller alternative.

Use plain language for the owner-facing summary. Technical precision is fine in the audit itself.

## Message 2 (correction; supersedes requirement 1 and the default-target rule of requirement 3)

@Gene Correction to the categories brief. The template names and ranges are confirmed by the owner (Command Zone template). Do not verify them from elsewhere. Replace requirement 1 and the default-target rule as follows.

1. Default categories, with default target ranges:

 - Lands: 35 to 38

 - Ramp: 10 to 12

 - Card Advantage: 10 to 12

 - Targeted Removal: 10 to 12

 - Board Wipes / Mass Disruption: 3 to 6

 - Game Plan & Win Conditions: about 25 to 30

These are the generic categories every deck starts with. Their default ranges are system defaults, not Claude proposals, so they show a verdict immediately. The owner can override any range per deck. The EDHREC average is no longer the default target. Keep it only as a secondary reference figure if it is cheap to show.

Additional rules:

 - Strategy categories (Payoffs, Engines, Multipliers, Protection, Sacrifice Outlets, and so on) are not children of Game Plan. A card normally sits in Game Plan & Win Conditions and also in its strategy category, using multiple category membership. No hierarchy is needed. Confirm in the audit that this works with the existing category model.

 - Check that the six defaults sum sensibly against a 99-card deck plus commander, and that overlap from multiple membership does not distort the total card count.

 - Seeding from today's classifier covers Lands, Ramp, Card Advantage (draw), Targeted Removal and Board Wipes. Game Plan & Win Conditions has no equivalent classifier. State how you propose to seed it, for example every nonland card with no other generic category. Do not invent a classifier.

 - Add this to your Gate 2 deliverables: how the defaults show for an existing deck with no targets set, and what the owner sees for Game Plan & Win Conditions on day one.

All other requirements in the earlier brief stand.
