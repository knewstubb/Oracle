/** Joins loaded batches into one response. Rows already seen (a batch shifted after an edit) are dropped. */
export function mergePages<R, P extends { rows: R[]; totalCount: number; page: number }>(
  pages: P[],
  keyOf: (row: R) => string,
): P & { rows: R[] } {
  const seen = new Set<string>()
  const rows: R[] = []
  for (const page of pages) {
    for (const row of page.rows) {
      const k = keyOf(row)
      if (!seen.has(k)) { seen.add(k); rows.push(row) }
    }
  }
  const last = pages[pages.length - 1]
  return { ...last, rows }
}

/**
 * `isFetching` on an infinite query is also true while the next batch loads. The screens use it for a
 * full "Updating results" overlay, which must only cover a real refresh, so hide the next-batch case.
 */
export function withBackgroundOnly<Q extends { isFetching: boolean; isFetchingNextPage: boolean }>(q: Q): Q {
  return { ...q, isFetching: q.isFetching && !q.isFetchingNextPage }
}
