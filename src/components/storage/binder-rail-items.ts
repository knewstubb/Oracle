/**
 * What the Collection side rail lists (Binders were merged into Collection). System binders (fixed at the top) are the built-in places;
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
  /** The `binder` value in the Collection address: a binder id, or 'unsorted' / 'in-hand' / 'missing'. */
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
    systemItems.push({ key: String(def.id), href: binderHref(String(def.id)), label: def.name, count: def.cardCount, color: def.color, kind: 'default' })
  }
  systemItems.push(
    { key: 'unsorted', href: binderHref('unsorted'), label: NO_LOCATION_LABEL, count: overview?.unsortedCount ?? null, color: null, kind: 'none' },
    { key: 'in-hand', href: binderHref('in-hand'), label: 'In your hand', count: system?.inHand.count ?? null, color: null, kind: 'hand' },
    { key: 'missing', href: binderHref('missing'), label: 'Missing', count: system?.missing.count ?? null, color: null, kind: 'missing' },
  )
  const custom = locations
    .filter((l) => !l.isDefault)
    .map((l) => ({ key: String(l.id), href: binderHref(String(l.id)), label: l.name, count: l.cardCount, color: l.color, kind: 'custom' as const }))
  return { system: systemItems, custom }
}

/** The Collection page showing one binder; null = Full collection. */
export function binderHref(key: string | null): string {
  return key ? `/collection?binder=${encodeURIComponent(key)}` : '/collection'
}

/** The printings API `location` filter for a rail key, or null when the key is not a place. */
export function locationParamForKey(key: string | null): string | null {
  if (!key) return null
  if (key === 'unsorted') return 'none'
  if (key === 'in-hand') return 'in_hand'
  if (key === 'missing') return 'missing'
  return /^\d+$/.test(key) && Number(key) > 0 ? key : null
}

/** Where an old Binders address (/storage/...) now lives on the Collection page. */
export function collectionHrefForStoragePath(segment: string | null): string {
  return binderHref(segment && locationParamForKey(segment) ? segment : null)
}
