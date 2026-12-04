/**
 * Reading more rows than one database request returns (1000), without waiting for each batch in turn.
 *
 * Reading Brad's ~4,500 copies one batch after another took 3-5 s, and the 18 printing lookups after it
 * another ~9 s, on every collection request. Running the batches side by side takes about a second.
 */

type RangeResult<T> = { data: T[] | null; error: unknown; count?: number | null }

/** Runs `tasks` with at most `limit` running at once; results keep the task order. */
export async function runLimited<R>(tasks: Array<() => PromiseLike<R>>, limit = 6): Promise<R[]> {
  const results = new Array<R>(tasks.length)
  let next = 0
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++
      results[i] = await tasks[i]()
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker))
  return results
}

/**
 * Every row of a query, read `batchSize` rows at a time. The first batch also asks for the total count, so the
 * other batches can run side by side. The query must have a stable order (for example `.order('id')`), or
 * rows can repeat or go missing between batches.
 */
export async function readAllRanges<T>(
  fetchRange: (from: number, to: number, withCount: boolean) => PromiseLike<RangeResult<T>>,
  { batchSize = 1000, concurrency = 6 }: { batchSize?: number; concurrency?: number } = {},
): Promise<T[]> {
  const first = await fetchRange(0, batchSize - 1, true)
  if (first.error) throw first.error
  const rows: T[] = [...(first.data ?? [])]
  if (rows.length < batchSize) return rows

  const total = first.count ?? 0
  const batches = Math.max(0, Math.ceil(total / batchSize) - 1)
  const rest = await runLimited(
    Array.from({ length: batches }, (_, i) => () => fetchRange((i + 1) * batchSize, (i + 2) * batchSize - 1, false)),
    concurrency,
  )
  let lastLength = rows.length
  for (const r of rest) {
    if (r.error) throw r.error
    const got = r.data ?? []
    rows.push(...got)
    lastLength = got.length
  }
  // Rows added since the count (or no count at all): carry on one batch at a time until a short batch.
  for (let from = (batches + 1) * batchSize; lastLength === batchSize; from += batchSize) {
    const r = await fetchRange(from, from + batchSize - 1, false)
    if (r.error) throw r.error
    const got = r.data ?? []
    rows.push(...got)
    lastLength = got.length
  }
  return rows
}

/** Calls `fn` on `items` in chunks of `size` (for `.in()` lookups), several chunks at once; results keep the order. */
export async function mapInChunks<I, R>(
  items: I[],
  size: number,
  fn: (chunk: I[]) => PromiseLike<R[]>,
  concurrency = 6,
): Promise<R[]> {
  const chunks: I[][] = []
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size))
  return (await runLimited(chunks.map((c) => () => fn(c)), concurrency)).flat()
}
