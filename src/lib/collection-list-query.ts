import { getPersistedViewMode, ROLLUP_KEY, VIEW_MODE_KEY, type ViewMode } from '@/components/collection/CollectionToolbar'
import { locationParamForKey } from '@/components/storage/binder-rail-items'
import type { TagMatch } from '@/lib/card-tags-read'
import type { ColorIdentityMode, PrintingSortField, SortDirection, StatusFilter } from '@/lib/collection-filters'
import type { CollectionPrintingsParams } from '@/hooks/useCollectionPrintings'
import type { CollectionRollupParams } from '@/hooks/useCollectionRollup'

/**
 * Which list the Collection screen loads, worked out in one place so the screen and any prefetch
 * (hovering a binder, warming the Collection tab) ask for exactly the same cache entries.
 */

export interface CollectionListState {
  /** Binder key from the address (?binder=…), or null for Full collection. */
  binderKey: string | null
  viewMode: ViewMode
  rollup: boolean
  includeProxies: boolean
  search: string
  colors: string[]
  colorMode: ColorIdentityMode
  basic: boolean
  hideBasic: boolean
  inDeck: boolean
  tags: string[]
  tagsMatch: TagMatch
  statuses: StatusFilter[]
  printingSort: PrintingSortField
  printingSortDir: SortDirection
}

/** What the screen shows when first opened: no search or filters, default sort. */
export const COLLECTION_LANDING_FILTERS: Omit<CollectionListState, 'binderKey' | 'viewMode' | 'rollup'> = {
  includeProxies: false,
  search: '',
  colors: [],
  colorMode: 'exact',
  basic: false,
  hideBasic: false,
  inDeck: false,
  tags: [],
  tagsMatch: 'all',
  statuses: [],
  printingSort: 'cardName',
  printingSortDir: 'asc',
}

/** The remembered List/Grid and Roll up choice (phones default to List). `search` is the page's own query string. */
export function readCollectionViewPreference(search: string = ''): { viewMode: ViewMode; rollup: boolean } {
  const isPhoneWidth = () => {
    try {
      return window.matchMedia('(max-width: 639px)').matches
    } catch {
      return false
    }
  }
  let viewMode: ViewMode
  let rollup = false
  try {
    rollup = localStorage.getItem(ROLLUP_KEY) === 'true'
    const raw = localStorage.getItem(VIEW_MODE_KEY)
    viewMode = raw === null ? (isPhoneWidth() ? 'list' : 'grid') : getPersistedViewMode(raw)
  } catch {
    // Storage access exception: log once and fall back to the viewport default.
    console.warn('Collection view preference unavailable; using viewport default.')
    viewMode = isPhoneWidth() ? 'list' : 'grid'
  }
  // The old Card Management address lands here with ?rollup=1: one row per card, in list view.
  if (new URLSearchParams(search).get('rollup') === '1') {
    rollup = true
    viewMode = 'list'
  }
  return { viewMode, rollup }
}

export function collectionListQuery(s: CollectionListState) {
  const location = locationParamForKey(s.binderKey)
  const inBinder = location !== null
  // Inside a binder both List and Grid use the binder's rows (the Full collection grid has no binder filter).
  const isPrintingView = inBinder || s.viewMode === 'list'
  const showTileGrid = inBinder && s.viewMode === 'grid'
  // Proxies always show inside a binder, so the list matches the binder's count in the rail.
  // Roll up always counts proxies, so the Proxy column and the Short rule are complete.
  const rolledUp = s.rollup && isPrintingView && !showTileGrid
  const effectiveIncludeProxies = inBinder || s.includeProxies || rolledUp

  const printing: Omit<CollectionPrintingsParams, 'enabled'> = {
    pageSize: 100,
    search: s.search,
    sort: s.printingSort,
    sortDir: s.printingSortDir,
    colors: s.colors,
    colorMode: s.colorMode,
    includeProxies: effectiveIncludeProxies,
    rollup: s.rollup,
    basic: s.basic,
    hideBasic: rolledUp && s.hideBasic,
    inDeck: rolledUp && s.inDeck,
    tags: s.tags,
    tagsMatch: s.tagsMatch,
    statuses: s.statuses,
    location,
  }
  const rollupList: Omit<CollectionRollupParams, 'enabled'> = {
    tab: 'collection',
    pageSize: 50,
    search: s.search,
    sort: 'cardName',
    sortDir: 'asc',
    colors: s.colors,
    colorMode: s.colorMode,
    basic: s.basic,
    tags: s.tags,
    tagsMatch: s.tagsMatch,
    statuses: s.statuses,
  }
  const summary: Omit<CollectionPrintingsParams, 'pageSize' | 'sort' | 'sortDir' | 'rollup' | 'enabled'> = {
    search: s.search,
    colors: s.colors,
    colorMode: s.colorMode,
    includeProxies: effectiveIncludeProxies,
    basic: s.basic,
    hideBasic: rolledUp && s.hideBasic,
    inDeck: rolledUp && s.inDeck,
    tags: s.tags,
    tagsMatch: s.tagsMatch,
    statuses: s.statuses,
    location,
  }
  return { location, inBinder, isPrintingView, showTileGrid, rolledUp, effectiveIncludeProxies, printing, rollupList, summary }
}
