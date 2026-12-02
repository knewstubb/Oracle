# Root Cause Analysis: Collection Qty Sort Endless Spinner

**Status:** ROOT CAUSE FOUND  
**Task:** Read-only investigation, no code changes  
**Repo:** main @ 15a9cb7  
**Date:** 2026-11-22

---

## Summary for the Owner (Plain Words)

### What You See
When you sort the Collection screen by Qty, the spinner shows for about 15–17 seconds. If your connection hiccups or the server is under load, that becomes an endless spinner (or used to — an earlier fix made failures show immediately instead of hiding behind a minute of retries).

### Why It Happens
The Collection list view has two ways of working:
- **Fast way (Name sort):** The database does the sorting and only sends the cards on the current page. Takes about 2 seconds.
- **Slow way (Qty, Price, Set, Rarity sorts):** The app asks for every copy you own (all 4,400+ of them), joins them with printing info, then sorts and picks the page. Takes 13–17 seconds.

The Qty sort is slower than the other slow sorts because it has an extra problem: the app first grabs 100 copies, then counts how many of each card-printing you own *within just that page*. So "Qty 3" only shows if three copies of the same printing happen to land on the same page — it doesn't actually find the cards you own the most of across your whole collection.

**Example:** You own 3 copies of Sol Ring from Commander Masters. Those 3 copies are copy rows #1234, #2456 and #3789 in the database. When sorting by Qty, the app slices out copies #1 through #100, groups them, then sorts that group by quantity. Copies #2456 and #3789 are probably not in that first batch. So on page 1, Sol Ring shows "Qty 1" and later pages might show "Qty 1" or "Qty 2" — never "Qty 3". The sort does not actually rank by total quantity.

### Options (Recommendation First)

1. **Recommended — Add quantity to the database view** (Medium, ~1 day coding + migration)
   - Add a pre-computed quantity column to the existing `connector_collection_copies` view (or a new one) that counts copies per printing.
   - The Qty sort then uses the same fast path as Name sort: the database filters, sorts, and pages in one query.
   - Expected time after the fix: 2–3 seconds (same as Name sort today).
   - Needs a migration (view change, owner approval before it goes to the hosted database).

2. **Alternative — Group before paginating, in-memory** (Small, ~half a day coding)
   - Keep fetching all copies, but group them into printing rows *before* paginating.
   - Expected time: still 13–17 seconds (the slow fetch doesn't change), but the results will now be correct — you'll actually see the cards you own the most of first.
   - No migration needed.

3. **Workaround — Add a timeout notice** (Tiny, ~1 hour)
   - Show a notice like "Sorting by Qty may take up to 20 seconds" while loading.
   - Does not speed anything up, but sets the owner's expectation so an endless spinner becomes a known long wait.

**Recommendation:** Option 1 (database view change). The Qty sort is unusable until it's fast, and the other slow sorts (Price, Set, Rarity) would also benefit from having the database do the work. A view change is a small migration and reversible.

---

## Evidence and Measurements

### Collection Size
- **4,413 physical copies** in the owner's collection (measured 2026-11-22)
- Approx. 3,000+ unique printings (each copy links to a Scryfall printing_id)

### Timing Measurements (Dev Server, localhost:3000)

| Sort        | Measured Time | Path  |
|-------------|--------------|-------|
| cardName    | 2.2 s        | Fast  |
| quantity    | 17.2 s       | Slow  |
| price       | 13.1 s       | Slow  |
| setCode     | 13.3 s       | Slow  |
| rarity      | 13.2 s       | Slow  |

All slow-path sorts take 13–17 seconds because they fetch all 4,413 copies plus printing info for 3,000+ unique scryfall_ids.

### Where the Time Goes (Slow Path)

[Confirmed: `src/app/api/collection/printings/route.ts` lines 299–473]

1. **Batch fetch all copies** (~5 round trips × ~1s each):
   ```
   while (hasMore) { ... .range(batchOffset, batchOffset + BATCH_SIZE - 1) ... }
   ```
   Fetches 1,000 rows at a time until exhausted.

2. **Batch fetch printing info** (~15+ round trips × ~0.5s each):
   ```
   for (let i = 0; i < printingIds.length; i += 200) { ... .in('scryfall_id', batch) ... }
   ```
   Fetches 200 printings at a time from `ref_printings`.

3. **In-memory sort and paginate** (fast, <100ms):
   ```ts
   enrichedCopies.sort(...)
   const pageCopies = enrichedCopies.slice(offset, offset + pageSize)
   ```
   For quantity sort, the initial sort falls back to name (line 457):
   ```ts
   case 'quantity':
     return dir * a.card_name.toLowerCase().localeCompare(b.card_name.toLowerCase())
   ```
   This is intentional because each copy row has quantity=1.

4. **Group into printing rows** (line 523):
   ```ts
   const rows = groupPhysicalCopiesToPrintingRows(rawCopies)
   ```
   Only called on the page slice, not the full dataset.

5. **Re-sort by quantity** (line 543):
   ```ts
   } else if (sort === 'quantity') {
     rows.sort((a, b) => dir * (a.quantity - b.quantity))
   }
   ```
   This sorts *within the page only*, after grouping. The result is incorrect: it doesn't rank by total quantity across the collection.

### Why cardName Sort is Fast

[Confirmed: `src/app/api/collection/printings/route.ts` lines 118–266]

The `connector_collection_copies` view (migration `20261116200000`) joins copies to cards and printings in one query. The fast path:
```ts
if (sort === 'cardName') {
  ...
  return asViewClient(supabase)
    .from('connector_collection_copies')
    .select(columns, withCount ? { count: 'exact' } : undefined)
    .eq('user_id', userId)
    ...
    .order('card_name', { ascending: sortDir === 'asc' })
    .range(offset, offset + pageSize - 1)
}
```
Only the requested page leaves the database.

### Why the View Cannot Sort by Quantity

[Confirmed: `supabase/migrations/20261116200000_connector_collection_copies_view.sql`]

The view has **one row per copy**, not one row per printing-group. It has no quantity column because every row is implicitly quantity=1. To sort by quantity in the database, the route would need:
- A view or materialized view that pre-groups by (card_name, printing_id, finish, is_proxy) and counts copies
- Or a CTE in the query that does the same

### Earlier Audit Finding

[Confirmed: `docs/oracle/reports/2026-11-22-developer-audit-cleanup.md` §Addendum]

The 2026-11-22 audit measured 13.2s for Qty sort on both main and the cleanup branch and recorded it as CLEAN-12 (not a regression). The audit added `retry: false` to the hook so a failure shows immediately instead of hiding behind 60s of retries. The slowness itself was not fixed.

### Spinner Behaviour

[Confirmed: `src/app/collection/page.tsx` lines 390–395]

```tsx
{hasActiveData && (isPrintingView ? printingIsFetching : isFetching) && (
  <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60" ...>
    <Loader2 className="size-8 animate-spin text-[var(--ring)]" aria-hidden="true" />
  </div>
)}
```

The spinner overlay shows whenever `isFetching` is true *and* there is prior data. For a sort change, prior data exists (from the previous sort), so the spinner shows during the new fetch. It clears when the fetch completes (success or error).

[Confirmed: `src/hooks/useCollectionPrintings.ts` line 104]

```ts
retry: false,
```

No retries — a failure shows the error state at once. The spinner only lasts as long as the single request (13–17s for Qty sort).

---

## Open Questions

1. **Should the other slow sorts (Price, Set, Rarity) also move to a database view?**  
   They all take 13s. If the view is extended to include price and rarity (from `ref_printings`), all five sorts could use the fast path. This is more migration work but would future-proof the Collection screen.

2. **Is "Qty" the right column to show, or should it be hidden until fast?**  
   The current implementation is broken (doesn't actually find the cards you own the most of). Hiding the Qty column until the fix ships would avoid confusing results.

3. **Is 4,413 copies a typical collection size or unusually large?**  
   The 13–17s slow path may be acceptable for a small collection (< 500 copies). If most users will have collections this size or larger, the slow path is a scalability issue.

---

## Files Referenced

| Path | Role |
|------|------|
| `src/app/collection/page.tsx` | Collection screen, spinner overlay, sort state |
| `src/hooks/useCollectionPrintings.ts` | React Query hook with retry: false |
| `src/app/api/collection/printings/route.ts` | API route with fast path and slow path |
| `src/lib/collection-printing-utils.ts` | `groupPhysicalCopiesToPrintingRows` and helpers |
| `supabase/migrations/20261116200000_connector_collection_copies_view.sql` | View used by fast path (no quantity column) |
| `docs/oracle/reports/2026-11-22-developer-audit-cleanup.md` | Earlier 13s measurement and CLEAN-12 backlog item |
| `docs/oracle/backlog-details.md` | CLEAN-12 task description |

---

## Conclusions

**Root cause:** The Qty sort cannot use the fast database path because the `connector_collection_copies` view has one row per copy (each quantity=1). The slow path fetches all 4,413 copies, enriches them with printing info, paginates by copy row (not by grouped printing), then groups and re-sorts *within the page only*. The 17-second wait is the multi-batch fetch; the incorrect results are the page-level grouping.

**Recommended fix:** Extend the database view to pre-group by printing and include a `quantity` column, or add a new view that does so. This lets the Qty sort use the same fast path as Name sort (~2s instead of ~17s) and returns correct results.

**Fix size:** Medium (view change, one migration, route change to use fast path for Qty, test updates).
