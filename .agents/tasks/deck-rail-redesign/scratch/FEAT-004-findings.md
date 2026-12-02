# FEAT-004 findings (read-only; no tracked file changed)
Scripts: scratch/feat004.ts, scratch/feat004b.ts. Raw output: scratch/feat004-output.txt. Selects only (service key from .env.local; env SUPABASE_DEFAULT_USER_ID is empty so no user filter; the project has one user: 23 decks, 2017 deck_cards rows).

## Gate A: cause for the four Elfball cards (deck 1127550923)
Cause (b): the four cards are NOT in ref_cards at all. Not a name-format or joiner mismatch.
- Khalni Ambush // Khalni Territory: exact none, ilike 'Khalni Ambush%' none, front face "Khalni Ambush" none (%Khalni% matches only other cards).
- Find // Finality: exact none, front face "Find" none; prefix 'Find%' only returns "Find the Path" (a different card). %Finality% returns other cards only.
- Revitalizing Repast // Old-Growth Grove: exact, prefix, front face none; %Revitalizing% returns nothing; %Old-Growth% only other cards.
- Bridgeworks Battle // Tanglespan Bridgeworks: exact, prefix, front face none; %Bridgeworks% nothing; %Tanglespan% only Tanglespan Lookout.
Not (a): ref_cards stores other DFC/split cards under the full "A // B" name (189 of 32,633 rows contain " // "), same joiner as deck_cards, so the route's .in('name', fullName) works for them.
Not (c): commander_legal is null for 0 of the 1,253 distinct deck card names that were found.
Mechanism: legality route `.in('name', batch)` returns no row, legalityMap has no entry, `evaluateCommanderLegality` does `if (!cardData) continue`, so the card is silently skipped (never flagged, never "unverified").
Count across all decks: 4 distinct names, 4 deck_cards rows, 1 deck (Elfball with Partners). 1,249 of 1,253 distinct names resolve by exact name. A front-face or prefix fallback would resolve none of the four (front-face lookup found nothing), so it is not the fix.
Smallest fix (not applied): load the four missing printings into ref_cards through the normal card-data sync (a data write, outside this FEAT and needs owner/other job), and in Gate A make the route return the names it could not look up so the rail can show "Unverified" instead of silently passing. A name-matching code change alone will not help.

## Gate B: impact list (proposed Playable = every counted card sleeved AND legality Legal or Unverified)
Result: NO deck changes status. Today's computeDeckReadiness already requires the count to equal 100 for Commander (exact), so decks with the wrong size are never Playable today.
- Murky Business (789659812): 101/100, 101 sleeved: Assembling today, Assembling proposed. Expectation of a change is refuted: size already blocks Playable.
- Yedora the Explorer (793088939): 102/100, 102 sleeved: Assembling both.
- Other off-size decks, all Assembling both ways: Tidus 98/100 (98 sleeved), World Breaker 97/100 (97), All gas, no brakes 98/100 (98), Arti-facts 84/100 (84).
- Brewing both ways (nothing sleeved): Isshin 2/100, Test C 61, TEST A 61, E2E Read-only Snapshot Fixture 13, Elfball with Partners 100/100 (0 sleeved; 4 unverified rows).
- Decks with a banned, colour-identity or over-limit issue today: none (0 issues in all 23 decks).
- Playable today and Playable under the proposed rule (12, unchanged): Sliver me timbers, Drake Expectations, Big Zurgs, Ureni the Heartbreaker, Stax on Stax, Veloci-ramp-tor, Auntie Ool, A rot to process, Felothar, Rocco's Secret Sauce, Merfolk, The Fairmaker.
- Only legality outcome that could ever change a status under the proposed rule: a counted card that is found illegal. None exist today. Unverified (the 4 Elfball cards) is allowed by the rule, so Elfball would not be held back.
Caveat: the script counted rows (as computeDeckReadiness does), not quantities. Legality "over_limit" uses quantity.
