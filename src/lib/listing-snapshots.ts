/**
 * Short-lived server memory of a collection listing, so loading batch 2, 3, 4… of a list does not read the
 * whole collection again for every batch.
 *
 * Batch 1 always reads fresh and gets a snapshot id; later batches send that id back and are cut from the same
 * listing. When the list is refreshed (after an edit), batch 1 reads fresh again and the later batches follow
 * its new snapshot, so they never show older data than batch 1. A missing or expired snapshot (another
 * server, a restart, older than the time limit, a different user or filter) is simply read fresh again.
 */

interface Snapshot<T> {
  owner: string
  key: string
  at: number
  value: Promise<T>
}

export interface ListingSnapshots<T> {
  /** The listing for a batch: the snapshot `id` when it is still there and matches, otherwise a fresh read. */
  get(owner: string, key: string, id: string | null, load: () => Promise<T>): { id: string; value: Promise<T> }
}

export function createListingSnapshots<T>({
  ttlMs = 2 * 60 * 1000,
  max = 12,
  now = () => Date.now(),
}: { ttlMs?: number; max?: number; now?: () => number } = {}): ListingSnapshots<T> {
  const snapshots = new Map<string, Snapshot<T>>()
  let counter = 0

  return {
    get(owner, key, id, load) {
      const t = now()
      for (const [k, s] of snapshots) if (t - s.at > ttlMs) snapshots.delete(k)
      const hit = id ? snapshots.get(id) : undefined
      if (id && hit && hit.owner === owner && hit.key === key) return { id, value: hit.value }

      const newId = `${t.toString(36)}-${(++counter).toString(36)}`
      const value = load()
      snapshots.set(newId, { owner, key, at: t, value })
      value.catch(() => snapshots.delete(newId))
      while (snapshots.size > max) snapshots.delete(snapshots.keys().next().value as string)
      return { id: newId, value }
    },
  }
}
