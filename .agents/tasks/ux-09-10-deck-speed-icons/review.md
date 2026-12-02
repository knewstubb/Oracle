# Parallel deck route, self-hosted icon font, and unused Picklist request removal

This change makes opening a deck faster and stops icon names from showing as text. The deck route now reads in two parallel rounds, the Cards tab no longer fetches the unused Picklist, and the Material Symbols font is served from `/fonts` as a 334 KB subset with a preload and a hide-until-ready rule. The diff matches the approved scope. It does not touch Deck health loading, auth, migrations or writes.

Watch for: (1) if the font request fails, icons stay hidden for the rest of the page's life (confirmed, deliberate and disclosed); (2) the font subset has to be rebuilt by hand when new icon names are added, and the guard test only catches names written literally (likely).

**Verdict**: APPROVED

## High-level view

The deck route used to run about nine sequential queries. It now reads deck, cards and brew session together, then card data, printings, commander, synergy and copies together. The two printings queries are merged into one that feeds price, rarity and edition. The merge is safe because both queries filtered on the same ids and the loops write to different maps. Batches of 200 keep their order when results are applied. The coder reports a byte-identical payload (cmp, 96,441 bytes) and a route time of about 1.4–1.7 s down to about 0.6–0.76 s.

The Picklist request in the Cards tab had no reader. Its data was never used in the component, and 8a6fb2f had already removed a sibling stub query on the same grounds, so this is consistent with it. Other code that uses the same query key only invalidates it or loads its own copy.

The icon font is declared in `globals.css` with `font-display: block`. Icons are `visibility: hidden` until a small inline script marks `<html>` as ready. The Google stylesheet link is gone and the class definition is copied verbatim. The middleware skips `.woff2`, so the font loads without a login redirect. The font is cached for a year.

The subset was checked independently. I scanned all non-test source for icon names in `name=`, `icon:`, ternary expressions and span children, and none is missing from the font's name list. The decision to ship a subset instead of the full font is supported.

<details>
<summary>Issues (3)</summary>

1. **Icons stay hidden if the font fails** (confirmed, non-blocking) — the ready script swallows a load failure and never sets the marker. This is disclosed in the report as a decision for the owner. Consider a fallback timeout later if the owner dislikes blank icons.
2. **Subset needs manual rebuild** (likely, non-blocking) — a new icon name that is only built at run time, or held in a non-matching pattern, would render blank with no test failure. The README documents the rebuild. Keep the test patterns broad.
3. **Wasted reads on 404/foreign deck** (confirmed, non-blocking) — the first round also fetches cards and brew session before ownership is known. Nothing is returned, so there is no leak. The cost is two cheap queries on a rare path.

</details>

<details>
<summary>Details</summary>

### Result equivalence in the parallelised deck route

Maps are filled in the same batch order as before, and the DFC front-face propagation loop is unchanged and still runs after all maps are filled. The synergy lookup and commander lookup are lazy builders that start inside `Promise.all`, so they run concurrently with the batched reads. The user filter on `user_copies` is kept. Error handling is unchanged: deck and cards errors still return 500 and 404 first. Commander, brew, printing, metadata and copy errors were ignored before and still are. The removed `allocationMap` was assigned but unused. New tests cover data, the foreign-user copy, the single printings read, parallelism, 450-card batch order and 404/400.

### Icon font readiness and hiding

`<html>` has `suppressHydrationWarning`, so the script's attribute does not cause a hydration warning. There is no CSP in the repo, so the inline script is allowed. The preload uses `crossOrigin="anonymous"`, which matches how fonts are fetched, so it will not be fetched twice. The throttled test showed zero frames with icon text. The retry loop covers the case where the font is not declared yet.

### Failure behaviour when the font cannot load

On a network error `document.fonts.load` rejects and the catch does nothing. Icons then remain invisible. This is the stated trade-off (blank instead of words). There are no stored-data effects.

### Unrequested items

An unused `allocationMap` was removed from the route. This is tiny and disclosed. Status rows for UX-09 and UX-10 are updated, and the report follows the AGENTS.md format with a click-through list. Test results are recorded in the commit message (4682 pass, one known flaky property test, tsc 0 errors, one pre-existing lint error). I did not re-run them.

</details>

<details>
<summary>File map</summary>

- `src/app/api/decks/[id]/route.ts` — two parallel rounds, merged printings read
- `src/app/api/decks/[id]/route.get.test.ts` — new route tests
- `src/components/CardsTab.tsx` — Picklist query removed
- `src/app/layout.tsx` — Google link removed, preload and ready script added
- `src/app/globals.css` — font-face, icon class, hide-until-ready rule
- `src/middleware.ts` — woff2 excluded from auth matcher
- `next.config.ts` — one-year font cache header
- `public/fonts/*` — subset font, name list, README
- `src/lib/icon-font-subset.test.ts` — guard test for missing icon names
- `docs/oracle/status.md`, `docs/oracle/reports/2026-11-22-developer-deck-open-speed-and-icon-font.md` — status rows and report

Full diff: `git diff 0b471b1...HEAD` in the worktree.

</details>
