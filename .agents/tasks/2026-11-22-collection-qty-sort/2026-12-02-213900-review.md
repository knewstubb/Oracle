# Collection Qty sort fast path via database view

Adds a new read-only view `connector_collection_printing_rows` that pre-aggregates copies by printing, then routes Qty sort through this view so the database handles filtering, sorting, and pagination in one query. The view uses `security_invoker = true` and existing RLS policies; only the authenticated user's rows are visible. The migration is drafted in `supabase/drafts/` with a rollback script and a rehearsal that passes offline. When the view is not yet applied, the route returns HTTP 503 with error code `qty_view_not_applied` so the UI can show a helpful notice.

Watch for: the fallback detection relies on Postgres error code `42P01` or the string "does not exist" (confirmed); the grouping key matches the existing Collection display but collapses foil and etched into one "foil" row (confirmed intentional per AGENTS.md); the slow path still sorts by quantity within the page only (unchanged, pre-existing issue).

**Verdict**: APPROVED

## High-level view

The fix adds a new view rather than changing `connector_collection_copies` because the existing view is shared by the Claude connector, collection rollup, and search — those rely on one-row-per-copy. The new view groups by `(user_id, card_name, printing_id, finish_is_foil, is_proxy)` and counts copies.

The fallback detection queries the view with `SELECT user_id LIMIT 0` and checks for Postgres error code `42P01` or the message "does not exist". If either matches, the route returns 503 with a machine-readable error code.

Foil and etched finishes collapse into one "foil" row (`finish IN ('foil', 'etched') AS finish_is_foil`), matching the existing Collection display.

Price, Set, and Rarity sorts remain on the slow path — only Qty was flagged as urgent in the root-cause report.



<details>
<summary>Details</summary>

## Database view design

The view `connector_collection_printing_rows` groups from `connector_collection_copies`:

```sql
SELECT
  c.user_id, c.card_id, c.oracle_id, c.card_name, c.printing_id,
  c.finish IN ('foil', 'etched') AS finish_is_foil,
  c.is_proxy,
  count(*)::integer AS quantity,
  min(c.copy_id) AS sample_copy_id,
  -- colour and type columns forwarded for filtering
FROM public.connector_collection_copies c
GROUP BY user_id, card_id, oracle_id, card_name, printing_id, is_proxy, finish_is_foil
```

The `sample_copy_id` (`min(c.copy_id)`) is used to look up deck usage and `created_at` for the page — stable within a request but not across requests.

## Fallback detection

```ts
const viewCheck = await supabase
  .from('connector_collection_printing_rows')
  .select('user_id', { count: 'exact', head: true })
  .limit(0)
if (viewCheck.error?.code === '42P01' || viewCheck.error?.message?.includes('does not exist')) {
  return Response.json({ error: 'qty_view_not_applied', ... }, { status: 503 })
}
```

Tested in `quantity-sort.test.ts` with mock error code `42P01`.

## Sort ordering and tie-breaking

```ts
.order('quantity', { ascending: sortDir === 'asc' })
.order('card_name', { ascending: true })
.order('sample_copy_id', { ascending: true })
```

Deterministic across pages.

## Test coverage

`quantity-sort.test.ts`:
- View missing: returns 503 with `qty_view_not_applied`
- Sorts descending (highest first) by default, ascending when requested
- Foil and etched grouped as one row
- Excludes proxies by default, includes when `includeProxies=true`
- Applies search filter

Rehearsal script (offline Postgres):
1. Apply creates view
2. Grouping and quantities correct
3. User isolation
4. Sort by quantity
5. Permissions (authenticated yes, anon no)
6. Rollback removes view

</details>

<details>
<summary>File map</summary>

| File | Change |
|------|--------|
| `supabase/drafts/20261202100000_collection_printing_rows_view.sql` | New view (draft, not applied) |
| `supabase/drafts/20261202100000_collection_printing_rows_view.rollback.sql` | Undo script |
| `supabase/drafts/20261202100000_collection_printing_rows_view.rehearsal.sql` | Offline rehearsal |
| `src/app/api/collection/printings/route.ts` | Qty sort fast path using new view |
| `src/app/api/collection/printings/quantity-sort.test.ts` | 10 new tests for Qty sort |
| `src/lib/collection-colour-filter.ts` | `colourGroupedOrExpression` helper, view client type widened |
| `docs/oracle/backlog-details.md` | CLEAN-12 updated to BUILT |
| `docs/oracle/backlog.md` | CLEAN-12 status updated |
| `docs/oracle/reports/2026-11-22-developer-collection-qty-sort.md` | Developer completion report |

Full diff: `git diff 15a9cb7...cfdfb81`

</details>
