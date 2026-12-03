/**
 * What the Binders rail lists. System binders (fixed at the top) are the built-in places;
 * custom binders are the storage binders the user made.
 */

export const NO_LOCATION_LABEL = 'No location'

export interface OverviewLocation {
  id: number
  name: string
  color: string | null
  isDefault?: boolean
  cardCount: number
}

export interface StorageOverview {
  locations: OverviewLocation[]
  unsortedCount: number
}

export interface SystemCounts {
  inHand: { count: number }
  missing: { count: number }
}

export type RailKind = 'default' | 'none' | 'hand' | 'missing' | 'custom'

export interface RailItem {
  /** URL segment under /storage: a binder id, or 'unsorted' / 'in-hand' / 'missing'. */
  key: string
  href: string
  label: string
  count: number | null
  color: string | null
  kind: RailKind
}

export function buildRailItems(
  overview: StorageOverview | undefined,
  system: SystemCounts | undefined,
): { system: RailItem[]; custom: RailItem[] } {
  const locations = overview?.locations ?? []
  const def = locations.find((l) => l.isDefault)
  const systemItems: RailItem[] = []
  if (def) {
    systemItems.push({ key: String(def.id), href: `/storage/${def.id}`, label: def.name, count: def.cardCount, color: def.color, kind: 'default' })
  }
  systemItems.push(
    { key: 'unsorted', href: '/storage/unsorted', label: NO_LOCATION_LABEL, count: overview?.unsortedCount ?? null, color: null, kind: 'none' },
    { key: 'in-hand', href: '/storage/in-hand', label: 'In your hand', count: system?.inHand.count ?? null, color: null, kind: 'hand' },
    { key: 'missing', href: '/storage/missing', label: 'Missing', count: system?.missing.count ?? null, color: null, kind: 'missing' },
  )
  const custom = locations
    .filter((l) => !l.isDefault)
    .map((l) => ({ key: String(l.id), href: `/storage/${l.id}`, label: l.name, count: l.cardCount, color: l.color, kind: 'custom' as const }))
  return { system: systemItems, custom }
}

/** Where /storage opens: the default Unsorted binder, or cards with no location when there is none. */
export function defaultBinderHref(overview: StorageOverview): string {
  const def = overview.locations.find((l) => l.isDefault)
  return def ? `/storage/${def.id}` : '/storage/unsorted'
}
