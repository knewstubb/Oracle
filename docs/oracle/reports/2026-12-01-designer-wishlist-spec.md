# Report: wishlist-spec
Role: Designer
Status: DONE
Task as received: Produce a DESIGN/SPEC only for a wishlist feature (brief: wishlist-brief.md; confirmed decisions: deck-tied and general entries; entry = card, quantity, optional deck, note; printing/finish unspecified by default; entry points deck menu, search, import, Buying List, Claude, paste; deck heart icon beside status; Claude removes only its own; soft delete; auto-remove on arrival; prices from mtgsingles.co.nz cached with scheduled refresh, Auckland first via hand-made store list; check relation to Buying List). Deliver spec, HTML mockup, plain-English open questions. No UI, no migration, no push.

## Summary for the owner
There is now a written spec and a clickable mockup of the Wishlist page and the deck heart icon. Nothing was built or changed in the app or database. A few questions for you are below; the biggest is whether the price store allows automatic price checking.

## Changed files
- docs/oracle/specs/wishlist.md — the spec
- docs/oracle/mockups/wishlist.html — mockup (page, deck heart, price states switch)
- docs/oracle/briefs/wishlist.md — brief copied into the briefs folder (process needs one)
- docs/oracle/reports/2026-12-01-designer-wishlist-spec.md — this report

## New decisions made (need owner confirmation)
- New decision needed: wishlist prices come from mtgsingles.co.nz in NZD (D-035/D-040 say Scryfall only). Buying List stays on Scryfall.
- Claude does not see mtgsingles prices in v1.
- Same card for two decks = two entries.
- Partial arrival lowers the quantity rather than removing the entry.

## Assumptions
- Language dropped from v1 (not in the confirmed list).
- The inert tick box no longer exists on main (`WishlistCheckbox.tsx` is absent; old importer removed on `audit-cleanup`, unmerged), so "replace" means adding per-line "Add to wishlist instead" in the new import.
- Price endpoint speed untested: only the home page was timed (about 0.1 s). The endpoint itself was not touched.

## Challenges to locked decisions
- D-040 / D-035 — they say prices come from Scryfall only — wishlist needs a second, NZD source — add a decision scoped to the wishlist.

## Open questions (plain English, for Brad)
1. If no Auckland shop has a card, show the cheapest elsewhere (recommended), or show "not in Auckland"?
2. Is a daily price update enough, with a Refresh button for anything sooner?
3. Who keeps the Auckland shop list up to date? Suggest you, from a small list on the page.
4. You want 3 and an import brings 1: should the wishlist drop to 2 (recommended) or remove the whole entry?
5. The shop's site blocks Claude-named crawlers and says "no AI training"; it doesn't say if automatic checking is allowed. Are you happy to email the shop to ask first (recommended), and should Claude see prices (recommended not for now)?
6. Do you need language (e.g. Japanese) on entries? Left out for now.
7. A pasted deck list with a "Wishlist" section currently goes to the maybeboard. Keep that, or send it to the wishlist?

## Verification
- curl robots.txt and home page of mtgsingles.co.nz — 200, ~0.1 s; robots allows all, names ClaudeBot/anthropic-ai/Claude-Web as disallowed, no AI-input signal.
- Mockup opened in the browser canvas; screenshot timed out, so visual check not done.

## Update 2026-12-01: owner answers applied
All seven questions answered: cheapest elsewhere shown; daily refresh plus button; shop list fills itself from store names seen and Brad marks Auckland ones; partial arrival lowers quantity; Brad emails the shop before price work; Claude sees no prices in v1; no language; pasted 'Wishlist' section stays maybeboard. NZD wishlist price source treated as approved.
