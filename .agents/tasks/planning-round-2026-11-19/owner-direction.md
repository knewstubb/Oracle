# Owner direction, 2026-11-19 (verbatim from the owner's message to Gene)

@Gene

Planning round only. Do not build, apply any migration, or make any hosted write this round. The owner decisions below are dated 2026-11-19, came from a design review, and simplify and partly supersede CC-26 (card-roles-and-deck-jobs). Follow docs/oracle/process.md gates throughout. Owner-facing messages follow AGENTS.md (short, plain, Status line first).

READ FIRST

AGENTS.md; docs/oracle/process.md; docs/oracle/status.md sections "Deck maths and bracket checks" (RQ-13, RQ-14), "Deck page redesign and Claude-first direction" (DV-01 to DV-04), RQ-12, RQ-10, CC-26; briefs/specs/contracts card-roles-and-deck-jobs; contracts/card-tagging-pipeline.md; docs/category-taxonomy.md; specs/vocabulary.md; decisions.md; src/lib/scryfall-category-mapping.ts; src/lib/scryfall-tags-data.ts.

1. DIRECTION

- Claude outside the app, through the connector, is the advisor. The in-app AI chat is PAUSED, not removed: hide its entry points behind a switch (OracleChat, DeckChatTab, the Oracle side tab, any "chat about this" or "Ask Claude fills the chat" link), keep all code, and stop calls to the paid AI service. The owner may bring it back. Architect: read-only check of dependencies first (DV-03).

- Nothing in the app may block, filter or refuse suggestions because of bracket. Never.

2. DECK PAGE: LEFT RAIL (DV-01)

Sticky left panel, 304px, scrolls independently of the workspace; stacks above the workspace and collapses on a phone. Order top to bottom: commander card art; deck name; commander (and partner/Background/Companion slot, shown only when the commander allows one); strategy block (section 3); card count as "n / 100" with an amber "n over" when above 100 plus the ownership split (original, proxy, in other decks, unowned) and estimated value; Deck health (existing groups, existing target sources); mana curve; colour needs against sources. The panel replaces the deck header, the slot-usage bar and the Deck health footer. Export, History and Delete move behind a "..." menu with Delete last. The panel is read-only except the strategy block. Consider with the existing backlog items for header, sidebar, Deck health and the Workbench/Analysis audit; do not redesign them separately. Mockups exist on Claude's canvas, not in the repo (boards A2 and A3); the description here is authoritative; the owner will attach screenshots.

3. STRATEGY BLOCK AND MODAL (DV-02)

- The block in the panel holds the target bracket chip and the one-line summary; the whole block is one button (aria-haspopup="dialog") that opens one modal. Empty state (all 21 decks today): dashed outline, "Target bracket: Not set", prompt "Add a one-line summary of how this deck plays".

- Modal fields: Target bracket (1 Exhibition, 2 Core, 3 Upgraded, 4 Optimized, 5 cEDH); one-line summary (max 120 characters, shown on the deck page); Strategy (free text: how it wins, what the commander does, cards never to cut); Playgroup (optional). Footer: "Last changed by <you|Claude> · <date> · See in History", Cancel, Save.

- Bracket set by the owner is the TARGET. Below the picker, when the cards imply a higher bracket than the target, show a warning (amber, icon plus text, never colour alone): "Cards in this deck imply at least Bracket N. Your target is Bracket M." Show nothing when the calculated bracket is lower or equal. Cards can only prove a minimum bracket. The same warning appears in the panel block. This depends on RQ-14 (Game Changers, mass land denial, extra-turn cards, two-card combos are countable; tutor density and intent are not). No explanatory line that implies suggestions are restricted.

- This replaces the CC-26 three-layer Strategy tab. DROP: jobs taxonomy and the Card jobs layer, strategy points and their editor, the proposals bar and batch Accept/Undo-all logic, Ask Claude / Propose buttons, the Group by Job switch, D-060 Claude-set health targets and the broad health roll-up. Health keeps today's groups and today's target sources (commander average, estimate, general guide); RC-01 stays separate.

- KEEP IN PLACE, do not move into the new modal: the EDHREC build picker, its guide and the category manager (CC-26 slice 4 would have moved them into a Build layer; they stay in the existing Commander guide section for now). Architect: decide and recommend where they live long term.

- Architect audit: what the deck record stores today for bracket, playgroup, win condition, strategy notes (including the dated earlier-notes list), budget; propose a mapping onto the new modal with a recommendation first; no data is migrated or deleted without owner approval; old notes history is preserved.

- Claude reads the strategy and bracket through the existing get_deck / set_deck_setup connector path; keep the deck brief to Claude in this order: deck, strategy, health, cards.

4. CARD TAGS (RQ-12; folds in RQ-01, RQ-10; RQ-03 stays later)

- Rename "role" to "Tag" in all new specs and UI. Three words, each in one place: Tag (what a card does in any deck; global; read-only), Category (the owner's own grouping in a deck list; exists today), Why (this card's reason in this deck). Record all three in vocabulary.md; retire "role", "job" and "strategy point" in new documents.

- Tags are keyed by oracle_id, global, read-only: no Set by you / Proposed by Claude, no accept or dismiss, no per-deck tags.

- Two layers: (a) broad tags: ramp, fixing, card draw, card selection, tutor, targeted removal, board wipe, counterspell, protection, recursion, graveyard hate, stax/tax, hand disruption; (b) mechanic tags such as sacrifice outlet, token generator, Treasure generator. Owner example: Sol Ring = ramp; Warren Soultrader = sacrifice outlet, token generator, ramp. Curated allow-list (estimate 30 to 60), mapped from Scryfall oracle tags; do not mirror all of Scryfall's tags. Reuse scryfall-category-mapping.ts and contracts/card-tagging-pipeline.md as the starting point.

- Source order: Scryfall Tagger tags through the mapping, then an AI fallback limited to the owner's collection and EDHREC candidate cards, with spot checks by the owner. Known coverage from the 2026-11 trial: 93.1% of cards carry any tag; a draft functional map matched 58.3%; the trial's 15-label allow-list reached 13.7% (2,540 of 18,561). Plan for gaps.

- Uses: read-only chips on card details (maximum five shown, rest searchable); a tag filter in the collection search and in the connector search_collection tool (extends CC-14); inputs to Deck health counts only where they improve on the current classifier.

- Needs a shared reference table (the CC-26 DB-1 equivalent). Draft the stored-data change for owner approval and rehearse on a throwaway copy first; nothing applied.

5. DECK SLOT (card in a deck)

Per-slot fields: category (existing), Why (one line, optional, free text), Keep (optional flag that protects a pet card or combo piece). Rule: Claude may fill an empty Why; a change to a Why the owner wrote goes through History with Undo, with no accept/dismiss flow. Architect: check whether Why and Keep already exist as columns on the deck-card record; if new, add to the stored-data draft.

6. HISTORY AND REASON (DV-04)

Use the existing "recent changes by Claude" list, Undo and ai_change_log; do not build a second history. Add a one-line reason stored with every Claude write and show it beside "Changed by Claude" in recent changes and History. The existing reason column holds approval-hold reasons only (over_ten, recent_total, busy, card_move); do not reuse it. Stored-data change: owner approval, throwaway rehearsal first. Architect: confirm whether the deck page's History button opens the same screen as recent changes.

7. LATER, NOT THIS ROUND'S DESIGN

RQ-13 mana base maths (land count including MDFCs, colour symbols against sources, too-few/too-many/about-right land odds, computed in code); RQ-14 bracket check; RQ-07 fill in strategy and brackets for all decks. Do not use EDHPowerLevel.com (score is popularity-based, formula unpublished, no API or reuse terms).

8. WHAT TO PRODUCE THIS ROUND

a) Architect, read-only audit report covering: deck fields (section 3), deck-card Why/Keep columns, History versus recent changes, in-app chat dependencies and entry points, whether Scryfall data exposes Game Changers, current tag coverage on the owner's collection (2,832 cards).

b) Conflict list: every locked decision or approved answer in decisions.md and specs/card-roles-and-deck-jobs.md that this contradicts (at minimum D-060, D-a to D-d, Q1 to Q10 parts that assume jobs, strategy points, proposals-apply-at-once, health roll-up). For each: what changes, recommendation first, trade-off. Do not edit decisions.md; owner approves amendments.

c) Gate 1 briefs: one for DV-01 plus DV-02 (deck page and strategy modal), one for RQ-12 (tags) including the deck-slot Why/Keep, one for DV-04. DV-03 is a small task; scope it in the audit.

d) Designer, Gate 3 proposals for owner approval: left rail, strategy block and modal (empty, set, bracket-exceeded, loading, failed, offline states), card details with tags, category, Why and Keep; phone layout; accessibility (modal focus trap and Escape to close, visible focus, targets at least 44px, warning not by colour alone, contrast at least 4.5:1).

e) Proposed slice order with dependencies: 1 strategy modal plus Claude reading it, 2 card tags, 3 left rail, 4 DV-04 reason; DV-03 in parallel. Recommend, with reasons.

f) Update status.md and backlog-simple.md for IDs and statuses; mark CC-26 as partly superseded only after the owner approves.

OUT OF SCOPE

Any build; any migration or hosted write; deleting the in-app chat code; Claude-set health targets; blocking or filtering suggestions by bracket; moving the EDHREC build picker or category manager.

---

# Wireframes the owner attached (described by Gene; the owner will attach the images to the repo)

Image 1, deck page (deck Yedora the Explorer). Left rail on a dark theme: dashed placeholder "Commander card art"; deck name "Yedora the Explorer", subtitle "Yedora, Grave Gardener" with a green G colour badge and the word Commander; a dashed box "Partner, Background or Companion slot: only shown when the commander allows one"; a STRATEGY heading with a dashed-outline block holding an amber chip "Target bracket: Not set", an "Edit >" link, and the italic prompt "Add a one-line summary of how this deck plays"; CARDS "102 / 100 . 2 over" in amber with a full green bar, then "102 original, 0 proxy, 0 in other decks, 0 unowned" and "Estimated value $131.98"; DECK HEALTH rows with ticks: Ramp 18/15, Draw 6/6, Removal 6/4, Wipes 0/0, Lands 37/36; MANA CURVE (sample shape) bar chart 0 to 7+. Main area: top nav (The Oracle, Decks, Collection, Tools, card search); tabs Cards, Picklist, Workbench, Analysis, Combos, Upgrade, Strategy; buttons Export, History, "..." at the right; a search box "Search this deck...", "Group: Category", "Sort: Name", green "Add card"; cards shown in category columns (Commander 1, Artifact 8, Creature 35, Enchantment 8) with mana cost and price per row.

Image 2, strategy modal over the same page. Title "Strategy", subtitle "Yedora the Explorer. Claude reads this when it advises you." Close button. Target bracket row of five buttons: 1 Exhibition, 2 Core, 3 Upgraded (selected, green outline), 4 Optimized, 5 cEDH. Amber warning with icon: "Cards in this deck imply at least Bracket 4 (sample: 4 Game Changers). Your target is Bracket 3." One-line summary field with text "Cards that flip back face up for mana, with value that keeps coming back." and counter "72 / 120", helper "Shown on the deck page." Strategy multi-line field with placeholder "[How the deck wins, what your commander does for it, and any cards Claude should never suggest cutting. Plain sentences are fine.]" Playgroup (optional) field "Who you usually play against". Footer: "Last changed by Claude . 19 Nov . See in History", Cancel, green Save. The left-rail strategy block behind the modal shows the set state: chip "Target bracket 3 . Upgraded", Edit link, the summary text, and an amber warning line "Cards imply at least Bracket 4".
