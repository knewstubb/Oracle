# Proposal: make pages load faster

Status: **investigation only, nothing built** (2026-12-09). Measured on the live site and on a local copy of the live build, desktop and phone.

## The short answer
Pages are slow mainly because of **distance, not caching**. The app's server runs in Washington DC, but your data lives in Singapore. Every time a page needs data, the server asks Singapore 4–6 times in a row, and each question crosses the Pacific (about a quarter of a second each). One fix is a settings change, not new code.

## What it's like today (live site, from NZ)
| Page | Until the main content is on screen | Until everything has loaded |
|---|---|---|
| Decks | 2.5–6 s | 5–15 s |
| A deck (100 cards) | 3–6 s | 7–14 s |
| Cards / Collection grid | 4–5 s | **20–32 s** (the collection value total at the top) |
| A binder | 6–9 s | about 23 s (same value total) |
| Wishlist | 2.5–5 s | 3–5 s |
| Card details panel | 0.1 s (already fast) | — |

Phone and desktop are about the same; phone is not the problem. Even an answer that holds nothing (for example "you have 0 Claude changes waiting") takes 1–2.5 s.

## Recommended first batch (in this order)

**1. Move the app's server next to the data (Singapore).**
- What you'd see: every page roughly 3–5× faster (estimate). For example, a deck should open in about 1–1.5 s instead of 3–6 s.
- Cost: a one-line settings change, plus a check after deploy.
- Risk: very low. Data stays exactly as fresh as today. The nightly price refresh also moves to Singapore, which is fine.

**2. Stop checking who you are several times per request.**
- Today each request asks Singapore "is this really Brad?" two or three times before it fetches anything. Your sign-in can be checked on the server itself in a split second, with no trip to Singapore.
- What you'd see: every request about 0.5 s faster (more on pages that load lots of small pieces, like a deck).
- Cost: small, one shared change.
- Risk: low. One trade-off: if you sign out on one device, another device may stay signed in for up to an hour. That doesn't matter while you're the only user, and it can be tightened before a public version.

**3. Fix the collection value total (the 20–30 s request).**
- It looks up prices 100 cards at a time, one batch after another: about 50 trips for your 4,500 copies. It should be one request.
- What you'd see: the value at the top of Cards appears in about 1 s, not 20–30 s.
- Cost: small to medium. The cleanest fix needs a small database change (Architect), which makes it a fraction of a second. A no-database version (run the batches side by side) gets it to a few seconds.
- Risk: low. It also fixes a hidden bug: the copies are read in pages with no fixed order, so the total can occasionally count a card twice or miss one.

**4. On a deck, load everything at once.**
- Today the deck loads first, and only then do the 11 side pieces start (health, legality, combos, pick list, wishlist marks…). That adds about 2–4 s.
- What you'd see: the deck's side panels fill in 2–4 s sooner.
- Cost: small to medium.
- Risk: low; same data, same freshness.

Expected result of the whole batch: most pages fully loaded in **1–2 s**, Collection included.

## Second batch (worth doing after, if it still feels slow)

**5. Remember the last data on the phone between launches.**
- Today the home-screen app forgets everything when the phone closes it, so each launch starts from blank skeletons. The app could keep a copy and show it instantly, then quietly update it.
- What you'd see: decks and collection appear instantly on launch; numbers may change a moment later.
- Risk: medium. For a second or two you could see an old price or count (for example a card you moved on the computer still shows in its old deck until the update lands). Editing would wait for fresh data. **Your decision needed** (see below).

**6. Start loading a deck when you hover or press on its tile.**
- What you'd see: decks often open with everything already there.
- Cost: small. Risk: low (a little extra data use).

**7. Small clean-ups.**
- The mana and set-symbol icon fonts come from an outside site using "latest version", which can change without warning. Keep our own copy. Small speed gain, removes a surprise risk.
- On desktop a deck downloads all 93 large hover-preview pictures (13 MB) as soon as it opens. They are only downloaded once, then kept, so this mostly affects the first visit.
- Cards grid uses pictures about twice as big as shown. Small gain.

## What I don't recommend now
- **Server-side caching of your own data** (keeping a saved copy of pages on the server). After fixes 1–4 the gain is small, and the risk is exactly the one you care about: seeing an old price, owned count or deck after an edit. Card reference data that never changes per user (rules text, legality) can be cached later if needed.
- **Moving the database to Sydney.** It would be a bit closer to NZ, but it means moving all your data. Fix 1 gets most of the gain for none of the risk.
- **Database tuning.** Your database answers in a few thousandths of a second; it is not the bottleneck. The database's own advice list only has minor items.

## Decision needed from you
1. **OK to move the app's server to Singapore?** (Recommended. Nothing changes in how the app behaves.)
2. **For fix 5 (later): on launch, is it OK to see the last-known data for a second or two before it updates?** For example: you moved a Sol Ring on the computer, then open the phone; it briefly still shows in the old deck, then corrects itself.
