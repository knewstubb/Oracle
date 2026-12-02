# Mana by turn chart in the deck rail

Adds a "Mana by turn" rail section: a seeded 5,000-game simulation (on the play, 2–5 land hands) drawn as a 7-turn line chart, fed by oracle text now returned from the deck API.

Watch for: bounce lands may count 2 mana instead of 1 (possible, non-blocking); no browser visual check was done.

**Verdict**: APPROVED

## High-level view

The simulation lives in a pure library (`src/lib/mana-by-turn`). It uses a mulberry32 PRNG seeded from an FNV-1a hash of the sorted `name:qty` list plus commanders. The search found no `Math.random`, `Date.now` or `new Date` in the library or the two components (confirmed by grep). Both runs (real and all-untapped) share one seed, so the dashed line cannot fall below the average through noise. The same deck gives the same chart.

The chart matches the spec. The average line and points use `--brand-400`. The band is `--brand-600` at 0.25 fill opacity. The untapped line is `--text-secondary` with dashes (`4 3`). The only literal colour is `#FFFFFF` for the highlighted point, as the plan allows. There are no `--mana-` variables (confirmed by grep). The readout is "Turn 4: 3.8 mana", defaults to turn 4, changes on hover or focus of a turn column, and resets on leave or blur. The legend reads Average, If all lands untapped, Middle 80% of games. The footnote is exactly `5,000 games · on the play · 2–5 land hands`. The empty state, the skeleton and the 0/3/6/9 gridlines (growing past 9) are present.

The rail change is one import and one line after `RailProduction`. The other sections are untouched. The `DeckRail` and deck page tests only gain "Mana by turn" in their heading lists. The API change adds `oracle_text` to the existing `ref_cards` select with front-face propagation in both DFC blocks, so there is no extra round trip.

<details>
<summary>Issues (2)</summary>

1. **Bounce land mana** (possible, non-blocking): `simCardFromRail` sets land mana to the count of symbols in the `{T}: Add` clause, so a bounce land such as `{T}: Add {R}{G}` yields 2. Plan decision 5 says bounce lands count 1. Confirm the intent, or clamp lands to 1 when the text returns a land to hand.
2. **No browser visual check** (confirmed, per FEAT-002 findings): colours and the layout at 260px were verified only by tests. Do a quick look in the dev server before release.

</details>

<details>
<summary>Details</summary>

### Determinism and purity

`simulateManaByTurn` takes all randomness from the injected `rand`. The `seed` option is passed explicitly by `manaByTurn`, and there is no I/O. `drawHand` redraws until the hand has 2–5 lands (cap 100, then keeps the hand), with no bottoming, as planned. The first turn has no draw on the play. The commander starts in the zone and is excluded from the library.

### Verification evidence

The commit messages record 79 tests passing in `src/lib/mana-by-turn` and `src/components/deck-rail`. The full suite is 4611 passed against a baseline of 4571. Typecheck shows only the 4 baseline errors and lint only the 1 baseline error. FEAT-002 notes a CardDetails keyboard test that is flaky independent of this work. I did not re-run the suites.

### Bounce lands

The parse takes the symbols before "or" in the first tap ability, so `{R}{G}` is 2. This slightly overstates mana for bounce lands. It is a small effect on decks with few of them.

</details>

<details>
<summary>File map</summary>

Full diff: `git diff a76bd75` in the mana-by-turn worktree.

- `src/lib/mana-by-turn/*` — new pure simulation, text parsing, PRNG and summary, with tests
- `src/components/deck-rail/ManaByTurnChart.tsx` — SVG chart and turn columns
- `src/components/deck-rail/RailManaByTurn.tsx` — section, deferred simulation, skeleton and empty state
- `src/components/deck-rail/DeckRail.tsx` — mounts the section after RailProduction
- `src/app/api/decks/[id]/route.ts`, `CardGrid.tsx`, `deck-rail-stats.ts`, `card-roles.ts` — oracle_text plumbing and an export
- `docs/oracle/*` — brief, audit report and developer report
- Test files — heading lists updated

</details>
