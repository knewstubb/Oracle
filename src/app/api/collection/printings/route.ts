import { InvalidLocationFilter, loadLocationCopyIds, parseLocationFilter, type LocationFilter } from '@/lib/storage/location-filter'
import { createAdminClient } from '@/lib/supabase'
import { getLastRefreshTimestamp, isPriceDataStale } from '@/lib/price-store'
import { requireAuth } from '@/lib/auth'
import { fetchActiveDemand, fetchActiveDemandForNames } from '@/lib/allocation-rollup'
import {
  groupPhysicalCopiesToPrintingRows,
  computeAllocationState,
  rollUpPrintingRows,
  pageCopiesByRow,
  sortPrintingRows,
  plainSortValue,
  comparePlain,
  PLAIN_SORT_KEYS,
  shortfallOf,
  type SortInputs,
  type RawPhysicalCopy,
  type PrintingRowResponse,
} from '@/lib/collection-printing-utils'
import {
  asViewClient,
  colourOrExpression,
  matchesColourFilter,
  matchingFactlessCopyIds,
  parseColourFilter,
} from '@/lib/collection-colour-filter'
import { hasSupertype, parseTypeLine } from '@/lib/type-line'
import { InvalidTagFilter, loadTagFilterOracleIds, parseTagFilter } from '@/lib/collection-tag-filter'
import { InvalidStatusFilter, loadCardIdsWithStatus, parseStatusFilter } from '@/lib/collection-status-filter'
import { mapInChunks, readAllRanges } from '@/lib/batched-reads'
import { createListingSnapshots } from '@/lib/listing-snapshots'
import { NextRequest } from 'next/server'

/**
 * GET /api/collection/printings
 *
 * Server-side paginated printing-level collection view.
 *
 * Query params:
 *   - page: 1-indexed page number (default: 1)
 *   - pageSize: rows per page (default: 100, max: 200)
 *   - search: card name search string (case-insensitive ilike)
 *   - sort: 'cardName' | 'quantity' | 'setCode' | 'price' | 'rarity' (default: 'cardName')
 *   - sortDir: 'asc' | 'desc' (default: 'asc')
 *   - colors: comma-separated color identity filter (e.g. 'B,G')
 *   - colorMode: 'exact' | 'includes' (default: 'includes')
 *   - includeProxies: 'true' | 'false' (default: 'false')
 *   - basic: 'true' = only Basic cards; hideBasic: 'true' = no Basic cards
 *   - inDeck: 'true' = only cards with at least one copy (original or proxy) placed in a deck
 *   - location: binder id | 'none' | 'in_hand' | 'missing' = only copies in that place (Collection side rail)
 *   - tags: comma-separated Tag keys; tagsMatch: 'all' (default) | 'any'
 *   - status: comma-separated card statuses (any of); a copy is listed when its card's status, worked out from the
 *     card's originals, is one of them (see collection-status-filter.ts)
 *
 * Response: { rows, totalCount, page, pageSize, lastPriceRefresh, isPriceStale }
 *
 * Schema notes (post-migration):
 *   - collection table holds all physical copies (was: physical_copies)
 *   - finish: 'nonfoil' | 'foil' | 'etched' (was: is_foil boolean)
 *   - card_id references cards table (was: card_definition_id → card_definitions)
 *   - printing_id references ref_printings
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface CollectionPrintingsResponse {
  rows: PrintingRowResponse[]
  totalCount: number
  page: number
  pageSize: number
  lastPriceRefresh: string | null
  isPriceStale: boolean
  /** Send back as `snapshot` with the next batch so it is cut from the same listing (see listing-snapshots.ts). */
  snapshot?: string
}

/** One matching copy in the name-sorted listing (identity columns only). */
type ListedCopy = {
  copy_id: number
  card_id: number
  oracle_id: string | null
  printing_id: string | null
  finish: string | null
  is_proxy: boolean
  card_name: string | null
}

/** A user_copies row joined to its owning user_cards row (card_name). */
interface UserCopyWithCardName {
  id: number
  card_id: number
  printing_id: string | null
  finish: string | null
  is_proxy: boolean
  created_at: string | null
  language: string | null
  condition: string | null
  purchase_price: number | null
  user_cards: { card_name: string; oracle_id?: string | null } | null
}

/** Subset of ref_printings used to enrich copies. */
interface ScryfallPrintingRow {
  scryfall_id: string
  set_code: string
  set_name: string
  rarity: string
  collector_number: string
  type_line: string | null
  color_identity: string[] | null
  mana_cost: string | null
  price_usd: number | null
  price_usd_foil: number | null
  price_eur: number | null
  price_eur_foil: number | null
  released_at: string | null
  cmc: number | null
}

/** A deck_cards row joined to its deck. */
interface DeckUsageRow {
  copy_id: number | null
  deck_id: number
  card_name: string
  ownership_status: string | null
  decks: { name: string } | null
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Rarity ordering for server-side sort */
const PRINTING_COLUMNS = 'scryfall_id, set_code, set_name, rarity, collector_number, type_line, color_identity, mana_cost, price_usd, price_usd_foil, price_eur, price_eur_foil, released_at, cmc'

/** Listings kept briefly so later batches of the same list do not read the whole collection again. */
const fastListings = createListingSnapshots<ListedCopy[]>()
const fullListings = createListingSnapshots<EnrichedCopy[]>()

const RARITY_ORDER: Record<string, number> = {
  mythic: 4,
  rare: 3,
  uncommon: 2,
  common: 1,
}

// ---------------------------------------------------------------------------
// Route handler
// ---------------------------------------------------------------------------

export async function GET(request: NextRequest) {
  const authResult = await requireAuth()
  if (authResult instanceof Response) return authResult

  const supabase = createAdminClient()
  const userId = authResult.id

  // Parse query params
  const searchParams = request.nextUrl.searchParams
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10))
  const pageSize = Math.min(200, Math.max(1, parseInt(searchParams.get('pageSize') || '100', 10)))
  const search = searchParams.get('search') || ''
  const sort = searchParams.get('sort') || 'cardName'
  const sortDir = searchParams.get('sortDir') === 'desc' ? 'desc' : 'asc'
  const colors = searchParams.get('colors')?.split(',').filter(Boolean) || []
  const colorMode = searchParams.get('colorMode') || 'includes'
  const basicOnly = searchParams.get('basic') === 'true'
  const includeProxies = searchParams.get('includeProxies') === 'true'
  const rollup = searchParams.get('rollup') === 'true'
  const inDeck = searchParams.get('inDeck') === 'true'
  const hideBasic = searchParams.get('hideBasic') === 'true'
  // Batch 1 always reads fresh; later batches may reuse batch 1's listing.
  const snapshotParam = page > 1 ? searchParams.get('snapshot') : null
  // Everything that changes which copies are listed (not the page, the batch size, the sort or the snapshot).
  const listingKey = JSON.stringify(
    [...searchParams.entries()]
      .filter(([k]) => !['page', 'pageSize', 'snapshot', 'sort', 'sortDir', 'summaryOnly', 'rollup'].includes(k))
      .sort(([a], [b]) => a.localeCompare(b))
  )
  let tagFilter: ReturnType<typeof parseTagFilter>
  try {
    tagFilter = parseTagFilter(searchParams.get('tags'), searchParams.get('tagsMatch'))
  } catch (e) {
    if (e instanceof InvalidTagFilter) return Response.json({ error: e.message }, { status: 400 })
    throw e
  }
  let locationFilter: LocationFilter | null
  try {
    locationFilter = parseLocationFilter(searchParams.get('location'))
  } catch (e) {
    if (e instanceof InvalidLocationFilter) return Response.json({ error: e.message }, { status: 400 })
    throw e
  }
  let statusFilter: ReturnType<typeof parseStatusFilter>
  try {
    statusFilter = parseStatusFilter(searchParams.get('status'))
  } catch (e) {
    if (e instanceof InvalidStatusFilter) return Response.json({ error: e.message }, { status: 400 })
    throw e
  }

  const withStats = sort === 'power' || sort === 'toughness'
  const enrichedKey = withStats ? `${listingKey}|stats` : listingKey

  // Totals for the footer: how many cards and what they are worth under the same filters (the whole set, not the loaded rows).
  if (searchParams.get('summaryOnly') === 'true') {
    try {
      const copies = await fullListings.get(userId, enrichedKey, null, () =>
        loadEnrichedCopies(supabase, userId, { search, includeProxies, colors, colorMode, basicOnly, hideBasic, inDeck, tagFilter, statusFilter, locationFilter, withStats })
      ).value
      let value = 0
      for (const c of copies) value += c.price ?? 0
      return Response.json({ cardCount: copies.length, totalValue: Math.round(value * 100) / 100 })
    } catch (error) {
      console.error('Failed to load collection summary:', error)
      return Response.json({ error: 'Failed to load collection summary' }, { status: 500 })
    }
  }

  try {
    const offset = (page - 1) * pageSize
    // ══════════════════════════════════════════════════════════════════════════
    // FAST PATH: cardName sort (the default), with or without search, colour filter and proxies.
    // The database filters and orders the copies (identity columns only); rows are grouped and paged here. Colour comes from
    // the connector_collection_copies view (colourless = no colours, see collection-colour-filter.ts).
    // ══════════════════════════════════════════════════════════════════════════
    // Roll up needs every matching copy to combine a card before paging, so it always takes the fallback path.
    if (sort === 'cardName' && !rollup && !inDeck && !hideBasic) {
      const colourFilter = parseColourFilter(colors, colorMode)
      // The freshness read does not depend on the page, so it starts now and runs alongside the rest.
      const refreshPromise = getLastRefreshTimestamp()
      const extraCopyIds = colourFilter ? await matchingFactlessCopyIds(supabase, userId, colourFilter) : []
      const filteredView = (columns: string, withCount: boolean) => {
        let q = asViewClient(supabase)
          .from('connector_collection_copies')
          .select(columns, withCount ? { count: 'exact' } : undefined)
          .eq('user_id', userId)
        if (!includeProxies) q = q.eq('is_proxy', false)
        if (search) q = q.ilike('card_name', `%${escapeLike(search)}%`)
        if (colourFilter) q = q.or(colourOrExpression(colourFilter, extraCopyIds))
        // Basic is the only word of its kind in a type line, so the text prefilter is what pages the result (an exact check cannot run on a single page).
        if (basicOnly) q = q.ilike('type_line', '%basic%')
        return q
          .order('card_name', { ascending: sortDir === 'asc' })
          .order('copy_id', { ascending: true })
      }
      // A row is one card printing in one finish (and proxy status), however many copies it has, and the page is a page
      // of rows. So every matching copy is listed (identity columns only, in batches), grouped into rows, ordered and
      // paged here; only the page's copies are then read in full. Tag and status filters (which the database cannot
      // apply to this view) are applied while listing.
      // Later batches reuse batch 1's listing (see listing-snapshots.ts) instead of reading the whole list again.
      const listing = fastListings.get(userId, listingKey, snapshotParam, async () => {
        const [tagged, statusIds, placed, all] = await Promise.all([
          tagFilter ? loadTagFilterOracleIds(tagFilter) : null,
          statusFilter ? loadCardIdsWithStatus(supabase, userId, statusFilter, false) : null,
          locationFilter ? loadLocationCopyIds(supabase, userId, locationFilter) : null,
          readAllRanges<ListedCopy>(async (from, to, withCount) => {
            const r = await filteredView('copy_id, card_id, oracle_id, printing_id, finish, is_proxy, card_name', withCount).range(from, to)
            return { data: r.data as ListedCopy[] | null, error: r.error, count: r.count }
          }),
        ])
        return all.filter((g) =>
          (!tagged || (!!g.oracle_id && tagged.has(g.oracle_id))) && (!statusIds || statusIds.has(g.card_id)) &&
          (!placed || placed.has(g.copy_id)))
      })
      const listed = await listing.value
      const nameDir = sortDir === 'asc' ? 1 : -1
      const paged = pageCopiesByRow(
        listed,
        (c) => `${c.card_name || ''}||${c.printing_id ?? ''}||${c.finish === 'foil' || c.finish === 'etched'}||${Boolean(c.is_proxy)}`,
        (a, b) =>
          nameDir * (a.copies[0].card_name || '').toLowerCase().localeCompare((b.copies[0].card_name || '').toLowerCase()) ||
          a.key.localeCompare(b.key),
        offset,
        pageSize
      )
      const lastPriceRefresh = await refreshPromise
      const priceStale = await isPriceDataStale(lastPriceRefresh)
      const totalCount = paged.totalCount
      const pageCopies = paged.copies.map((row) => ({
        id: row.copy_id,
        card_id: row.card_id,
        printing_id: row.printing_id,
        finish: row.finish as 'nonfoil' | 'foil' | 'etched',
        is_proxy: row.is_proxy,
        card_name: row.card_name || '',
      }))

      if (pageCopies.length === 0) {
        return Response.json({
          rows: [],
          totalCount,
          page,
          pageSize,
          lastPriceRefresh,
          isPriceStale: priceStale,
          snapshot: listing.id,
        } as CollectionPrintingsResponse)
      }

      // Printing info, deck usage and "added" dates for this page only, all at once.
      const printingIds = [...new Set(pageCopies.map(c => c.printing_id).filter(Boolean) as string[])]
      const pageCopyIds = pageCopies.map(c => c.id)
      const [scryfallRows, deckUsageRaw, addedRows] = await Promise.all([
        printingIds.length > 0
          ? supabase
              .from('ref_printings')
              .select(PRINTING_COLUMNS)
              .in('scryfall_id', printingIds)
              .then(({ data }) => data || [])
          : Promise.resolve([]),
        supabase
          .from('deck_cards')
          .select(`
            copy_id,
            deck_id,
            card_name,
            ownership_status,
            decks!deck_cards_deck_id_fkey ( name )
          `)
          .eq('user_id', userId)
          .not('copy_id', 'is', null)
          .in('copy_id', pageCopyIds)
          .then(({ data }) => data || []),
        supabase
          .from('user_copies')
          .select('id, created_at, language, condition, purchase_price')
          .eq('user_id', userId)
          .in('id', pageCopyIds)
          .then(({ data }) => data || []),
      ])
      const createdById = new Map(addedRows.map((r) => [r.id, r]))
      const stats = await loadCardStats(supabase, pageCopies.map((c) => c.card_name))

      const scryfallMap = buildScryfallMap(scryfallRows)
      const deckUsageMap = buildDeckUsageMap(deckUsageRaw)
      const rawCopies = buildRawCopies(
        pageCopies.map((c) => ({
          ...c,
          created_at: createdById.get(c.id)?.created_at ?? null,
          language: createdById.get(c.id)?.language ?? null,
          condition: createdById.get(c.id)?.condition ?? null,
          purchase_price: createdById.get(c.id)?.purchase_price ?? null,
        })),
        scryfallMap,
        deckUsageMap,
        stats
      )
      const rows = groupPhysicalCopiesToPrintingRows(rawCopies)

      for (const row of rows) {
        row.originalQty = row.isProxy ? 0 : row.quantity
        row.proxyQty = row.isProxy ? row.quantity : 0
        row.totalSupply = row.quantity
        row.activeDemand = row.usedByCount
        row.allocationState = computeAllocationState(row.originalQty, row.proxyQty, row.activeDemand)
      }

      return Response.json({
        rows,
        totalCount,
        page,
        pageSize,
        lastPriceRefresh,
        isPriceStale: priceStale,
        snapshot: listing.id,
      } as CollectionPrintingsResponse)
    }

    // ──── FALLBACK PATH: Roll up and the other sorts ────────────────
    // These need printing data (set, rarity, price) for every matching copy before sorting, so the whole
    // matching collection is read and enriched here. Later batches reuse batch 1's listing (see listing-snapshots.ts).
    const listing = fullListings.get(userId, enrichedKey, snapshotParam, () =>
      loadEnrichedCopies(supabase, userId, { search, includeProxies, colors, colorMode, basicOnly, hideBasic, inDeck, tagFilter, statusFilter, locationFilter, withStats })
    )
    const lastPriceRefresh = await getLastRefreshTimestamp()
    const priceStale = await isPriceDataStale(lastPriceRefresh)
    // A copy: the sorts below reorder the list in place, and the listing is shared with later batches.
    const enrichedCopies = [...(await listing.value)]
    const pageTotalCount = enrichedCopies.length

    if (pageTotalCount === 0) {
      return Response.json({
        rows: [],
        totalCount: 0,
        page,
        pageSize,
        lastPriceRefresh,
        isPriceStale: priceStale,
        snapshot: listing.id,
      } as CollectionPrintingsResponse)
    }

    // ──── ROLL UP: one row per card (all printings, finishes and proxies combined) ────
    // Rolled up and sorted over every matching copy first (without deck usage), so a card is never split across
    // pages; deck usage is then read for the page's copies only and the page's rows are rolled up again with it.
    if (rollup) {
      const cardKey = (c: EnrichedCopy) => c.oracle_id ?? `card:${c.card_id}`
      const toRaw = (c: EnrichedCopy, usage: ReturnType<typeof buildDeckUsageMap>): RawPhysicalCopy & { cardKey: string } => {
        const usedByDecks = Array.from(usage.get(c.id) ?? [], ([deckId, { deckName, role }]) => ({ deckId, deckName, role }))
        return {
          id: c.id,
          cardName: c.card_name,
          scryfallPrintingId: c.printing_id || '',
          setCode: c.setCode,
          setName: c.setName,
          isFoil: c.finish === 'foil' || c.finish === 'etched',
          quantity: 1,
          colorIdentity: c.colorIdentity,
          usedByCount: usedByDecks.length,
          usedByDecks,
          price: c.price,
          isProxy: Boolean(c.is_proxy),
          manaCost: c.manaCost,
          rarity: c.rarity,
          collectorNumber: c.collectorNumber,
          typeLine: c.typeLine,
          addedAt: c.created_at || null,
          ...enrichedExtras(c),
          cardKey: cardKey(c),
        }
      }
      // Deck usage is only needed up front when the list is sorted by it.
      const sortUsage: ReturnType<typeof buildDeckUsageMap> = sort === 'usedByCount' || sort === 'allocatedCount'
        ? buildDeckUsageMap(await loadDeckUsage(supabase, userId, enrichedCopies.map((c) => c.id)))
        : new Map()
      const allRows = rollUpPrintingRows(enrichedCopies.map((c) => toRaw(c, sortUsage)), (c) => c.cardKey)
      // Short = copies wanted by active decks minus real copies owned (proxies count as short); needed up front only to sort by it.
      const setShort = (rows: PrintingRowResponse[], demandByName: Map<string, number>) => {
        for (const r of rows) {
          r.demand = demandByName.get(r.cardName) ?? 0
          r.shortfall = shortfallOf(r.demand, r.originalQty)
        }
      }
      if (sort === 'shortfall') {
        const sortRows = allRows.map(({ row }) => row)
        setShort(sortRows, await fetchActiveDemand(userId))
        if (locationFilter) {
          const owned = await loadOriginalCountsByName(supabase, userId, sortRows.map((r) => r.cardName))
          for (const r of sortRows) r.shortfall = shortfallOf(r.demand ?? 0, owned.get(r.cardName) ?? 0)
        }
      }
      const sortedKeys = new Map(allRows.map(({ key, row }) => [row, key]))
      const pageKeys = sortPrintingRows(allRows.map(({ row }) => row), sort, sortDir)
        .slice(offset, offset + pageSize)
        .map((row) => sortedKeys.get(row)!)
      const pageKeySet = new Set(pageKeys)
      const pageCopies = enrichedCopies.filter((c) => pageKeySet.has(cardKey(c)))
      const pageCopyIds = pageCopies.map((c) => c.id)
      const deckUsageRaw = pageCopyIds.length > 0
        ? await supabase
            .from('deck_cards')
            .select(`
              copy_id,
              deck_id,
              card_name,
              ownership_status,
              decks!deck_cards_deck_id_fkey ( name )
            `)
            .eq('user_id', userId)
            .not('copy_id', 'is', null)
            .in('copy_id', pageCopyIds)
            .then(({ data }) => data || [])
        : []
      const usage = buildDeckUsageMap(deckUsageRaw)
      const pageRowsByKey = new Map(
        rollUpPrintingRows(pageCopies.map((c) => toRaw(c, usage)), (c) => c.cardKey).map(({ key, row }) => [key, row])
      )
      const rollupRows = pageKeys.map((key) => pageRowsByKey.get(key)!)
      pageKeys.forEach((key, i) => { rollupRows[i].oracleId = key.startsWith('card:') ? null : key })
      setShort(rollupRows, await fetchActiveDemandForNames(userId, rollupRows.map((r) => r.cardName)))
      // Inside a binder Owned counts only that binder, but Short is about the whole collection, so it uses every real copy owned.
      if (locationFilter) {
        const owned = await loadOriginalCountsByName(supabase, userId, rollupRows.map((r) => r.cardName))
        for (const r of rollupRows) r.shortfall = shortfallOf(r.demand ?? 0, owned.get(r.cardName) ?? 0)
      }
      await fillStats(supabase, rollupRows)
      return Response.json({
        rows: rollupRows,
        totalCount: allRows.length,
        page,
        pageSize,
        lastPriceRefresh,
        isPriceStale: priceStale,
        snapshot: listing.id,
      } as CollectionPrintingsResponse)
    }

    // Sort the FULL dataset before pagination. Copies of the same printing, finish and proxy status become one
    // row, so they are kept side by side (ties fall back to name, printing, finish, then copy) and Qty / Allocation
    // are worked out per row, matching what the list shows.
    const dir = sortDir === 'asc' ? 1 : -1
    const groupKey = (c: (typeof enrichedCopies)[number]) =>
      `${c.card_name}||${c.printing_id ?? ''}||${c.finish === 'foil' || c.finish === 'etched'}||${Boolean(c.is_proxy)}`
    const groupQty = new Map<string, number>()
    for (const c of enrichedCopies) groupQty.set(groupKey(c), (groupQty.get(groupKey(c)) ?? 0) + 1)
    let usageByCopy = new Map<number, number>()
    if (sort === 'usedByCount') {
      usageByCopy = new Map(
        [...buildDeckUsageMap(await loadDeckUsage(supabase, userId, enrichedCopies.map((c) => c.id)))].map(
          ([copyId, decks]) => [copyId, decks.size]
        )
      )
    }
    const groupUsage = new Map<string, number>()
    for (const c of [...enrichedCopies].sort((a, b) => a.id - b.id)) {
      const k = groupKey(c)
      if (!groupUsage.has(k)) groupUsage.set(k, usageByCopy.get(c.id) ?? 0)
    }
    const byName = (a: { card_name: string }, b: { card_name: string }) =>
      a.card_name.toLowerCase().localeCompare(b.card_name.toLowerCase())
    const compareCopies = (a: (typeof enrichedCopies)[number], b: (typeof enrichedCopies)[number]): number => {
      let diff = 0
      if (PLAIN_SORT_KEYS.includes(sort)) {
        const d = comparePlain(plainSortValue(sort, copyInputs(a)), plainSortValue(sort, copyInputs(b)), dir)
        if (d !== null) return d
      }
      switch (sort) {
        case 'setCode':
          diff = a.setName.toLowerCase().localeCompare(b.setName.toLowerCase())
          break
        case 'rarity':
          diff = (RARITY_ORDER[a.rarity?.toLowerCase() ?? ''] ?? 0) - (RARITY_ORDER[b.rarity?.toLowerCase() ?? ''] ?? 0)
          break
        case 'quantity':
          diff = groupQty.get(groupKey(a))! - groupQty.get(groupKey(b))!
          break
        case 'usedByCount':
          diff = groupUsage.get(groupKey(a))! - groupUsage.get(groupKey(b))!
          break
        case 'price':
          // Copies without a price always go last, whichever way the sort runs.
          if (a.price === null || b.price === null) {
            if (a.price !== b.price) return a.price === null ? 1 : -1
          } else {
            diff = a.price - b.price
          }
          break
      }
      if (diff !== 0) return dir * diff
      return (
        dir * byName(a, b) ||
        groupKey(a).localeCompare(groupKey(b)) ||
        a.id - b.id
      )
    }
    enrichedCopies.sort(compareCopies)

    // Apply pagination AFTER sorting, by row: a row's copies stay together, so a printing is never split across pages
    const paged = pageCopiesByRow(
      enrichedCopies,
      groupKey,
      (a, b) => compareCopies(a.copies[0], b.copies[0]),
      offset,
      pageSize
    )
    const totalCount = paged.totalCount
    const pageCopies = paged.copies

    // Fetch deck usage for page only
    const pageCopyIds = pageCopies.map((c) => c.id)

    const deckUsageRaw = pageCopyIds.length > 0
      ? await supabase
          .from('deck_cards')
          .select(`
            copy_id,
            deck_id,
            card_name,
            ownership_status,
            decks!deck_cards_deck_id_fkey ( name )
          `)
          .eq('user_id', userId)
          .not('copy_id', 'is', null)
          .in('copy_id', pageCopyIds)
          .then(({ data }) => data || [])
      : []

    const deckUsageMap = buildDeckUsageMap(deckUsageRaw)

    // Build raw copies for grouping
    const rawCopies: RawPhysicalCopy[] = pageCopies.map((c) => {
      const decksMap = deckUsageMap.get(c.id)
      const usedByDecks = decksMap
        ? Array.from(decksMap.entries()).map(([deckId, { deckName, role }]) => ({ deckId, deckName, role }))
        : []
      const isFoil = c.finish === 'foil' || c.finish === 'etched'

      return {
        id: c.id,
        cardName: c.card_name,
        scryfallPrintingId: c.printing_id || '',
        setCode: c.setCode,
        setName: c.setName,
        isFoil,
        quantity: 1,
        colorIdentity: c.colorIdentity,
        usedByCount: usedByDecks.length,
        usedByDecks,
        price: c.price,
        isProxy: Boolean(c.is_proxy),
        manaCost: c.manaCost || null,
        rarity: c.rarity,
        collectorNumber: c.collectorNumber,
        typeLine: c.typeLine,
        addedAt: c.created_at || null,
        ...enrichedExtras(c),
      }
    })

    const rows = groupPhysicalCopiesToPrintingRows(rawCopies)

    // Compute allocation state
    for (const row of rows) {
      row.originalQty = row.isProxy ? 0 : row.quantity
      row.proxyQty = row.isProxy ? row.quantity : 0
      row.totalSupply = row.quantity
      row.activeDemand = row.usedByCount
      row.allocationState = computeAllocationState(row.originalQty, row.proxyQty, row.activeDemand)
    }

    await fillStats(supabase, rows)
    return Response.json({
      rows,
      totalCount,
      page,
      pageSize,
      lastPriceRefresh,
      isPriceStale: priceStale,
      snapshot: listing.id,
    } as CollectionPrintingsResponse)
  } catch (error) {
    console.error('Failed to load collection printings:', error)
    const message = error instanceof Error ? error.message : JSON.stringify(error)
    return Response.json(
      { error: 'Failed to load collection data', detail: message },
      { status: 500 }
    )
  }
}

// ---------------------------------------------------------------------------
// Helper functions
// ---------------------------------------------------------------------------
/** Makes % _ and \\ in what the user typed match themselves in an ilike pattern. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`)
}

/** Deck usage for any number of copies (read in batches, several at once). */
async function loadDeckUsage(supabase: ReturnType<typeof createAdminClient>, userId: string, copyIds: number[]): Promise<DeckUsageRow[]> {
  return mapInChunks(copyIds, 200, async (chunk) => {
    const { data, error } = await supabase
      .from('deck_cards')
      .select(`
        copy_id,
        deck_id,
        card_name,
        ownership_status,
        decks!deck_cards_deck_id_fkey ( name )
      `)
      .eq('user_id', userId)
      .not('copy_id', 'is', null)
      .in('copy_id', chunk)
    if (error) throw error
    return (data ?? []) as unknown as DeckUsageRow[]
  })
}

/** Ids of every copy of the user's that fills a deck slot. */
async function loadCopyIdsPlacedInDecks(supabase: ReturnType<typeof createAdminClient>, userId: string): Promise<Set<number>> {
  const rows = await readAllRanges<{ copy_id: number }>(async (from, to, withCount) => {
    const r = await supabase
      .from('deck_cards')
      .select('copy_id', withCount ? { count: 'exact' } : undefined)
      .eq('user_id', userId)
      .not('copy_id', 'is', null)
      .order('id', { ascending: true })
      .range(from, to)
    return { data: r.data as unknown as { copy_id: number }[] | null, error: r.error, count: r.count }
  })
  return new Set(rows.map((r) => r.copy_id))
}

/** Real (non-proxy) copies owned per card name across the whole collection, for the given names. */
async function loadOriginalCountsByName(
  supabase: ReturnType<typeof createAdminClient>,
  userId: string,
  names: readonly string[]
): Promise<Map<string, number>> {
  const counts = new Map<string, number>()
  await mapInChunks([...new Set(names)], 100, async (chunk) => {
    const rows = await readAllRanges<{ user_cards: { card_name: string } | null }>(async (from, to, withCount) => {
      const r = await supabase
        .from('user_copies')
        .select('id, user_cards!user_copies_card_id_fkey!inner(card_name)', withCount ? { count: 'exact' } : undefined)
        .eq('user_id', userId)
        .eq('is_proxy', false)
        .in('user_cards.card_name', chunk)
        .order('id', { ascending: true })
        .range(from, to)
      return { data: r.data as unknown as { user_cards: { card_name: string } | null }[] | null, error: r.error, count: r.count }
    })
    for (const r of rows) {
      const n = r.user_cards?.card_name
      if (n) counts.set(n, (counts.get(n) ?? 0) + 1)
    }
    return []
  })
  return counts
}

/** A matching copy with the printing data the fallback sorts and Roll up need. */
interface EnrichedCopy {
  id: number
  card_id: number
  printing_id: string | null
  finish: 'nonfoil' | 'foil' | 'etched'
  is_proxy: boolean
  created_at: string | null
  card_name: string
  oracle_id: string | null
  setCode: string
  setName: string
  rarity: string | null
  collectorNumber: string | null
  typeLine: string | null
  colorIdentity: string[]
  manaCost: string | null
  price: number | null
  priceEur: number | null
  editionDate: string | null
  manaValue: number | null
  language: string | null
  condition: string | null
  purchasePrice: number | null
  power: string | null
  toughness: string | null
}

/** The extra column data of a copy, as a row field set. */
function enrichedExtras(c: EnrichedCopy) {
  return {
    finish: c.finish,
    editionDate: c.editionDate,
    language: c.language,
    condition: c.condition,
    purchasePrice: c.purchasePrice,
    priceEur: c.priceEur,
    manaValue: c.manaValue,
    power: c.power,
    toughness: c.toughness,
  }
}

/** A copy's sort inputs for the plain-value columns. */
function copyInputs(c: EnrichedCopy): SortInputs {
  return {
    setName: c.setName, setCode: c.setCode, finish: c.finish, editionDate: c.editionDate,
    collectorNumber: c.collectorNumber, language: c.language, condition: c.condition, priceEur: c.priceEur,
    purchasePrice: c.purchasePrice, addedAt: c.created_at, manaCost: c.manaCost, manaValue: c.manaValue,
    typeLine: c.typeLine, power: c.power, toughness: c.toughness, scryfallId: c.printing_id,
  }
}

/** Power and toughness live on the card, not the printing: read by card name, in batches. */
async function loadCardStats(
  supabase: ReturnType<typeof createAdminClient>,
  names: string[]
): Promise<Map<string, { power: string | null; toughness: string | null }>> {
  const unique = [...new Set(names.filter(Boolean))]
  const rows = await mapInChunks(unique, 150, async (chunk) => {
    const { data, error } = await supabase.from('ref_cards').select('name, power, toughness').in('name', chunk)
    if (error) return []
    return (data ?? []) as Array<{ name: string; power: string | null; toughness: string | null }>
  })
  return new Map(rows.map((r) => [r.name, { power: r.power, toughness: r.toughness }]))
}

/** Fills power and toughness on a page of rows that does not have them yet. */
async function fillStats(supabase: ReturnType<typeof createAdminClient>, rows: PrintingRowResponse[]) {
  const missing = rows.filter((r) => r.power == null && r.toughness == null)
  if (missing.length === 0) return
  const stats = await loadCardStats(supabase, missing.map((r) => r.cardName))
  for (const r of missing) {
    const st = stats.get(r.cardName)
    if (st) { r.power = st.power; r.toughness = st.toughness }
  }
}

/**
 * Every copy matching the filters, with its printing data. The search is applied by the database (through the
 * card), so it has no row limit; the copies and their printings are read in batches several at a time.
 */
async function loadEnrichedCopies(
  supabase: ReturnType<typeof createAdminClient>,
  userId: string,
  f: {
    search: string
    includeProxies: boolean
    colors: string[]
    colorMode: string
    basicOnly: boolean
    hideBasic: boolean
    inDeck: boolean
    tagFilter: ReturnType<typeof parseTagFilter>
    statusFilter: ReturnType<typeof parseStatusFilter>
    locationFilter: LocationFilter | null
    withStats?: boolean
  }
): Promise<EnrichedCopy[]> {
  const [copiesRaw, tagged, statusIds, placed, deckCopyIds] = await Promise.all([
    readAllRanges<UserCopyWithCardName>(async (from, to, withCount) => {
      // `!inner`: a copy is only listed when its card matches the search.
      let q = supabase
        .from('user_copies')
        .select(`
          id,
          card_id,
          printing_id,
          finish,
          is_proxy,
          created_at,
          language,
          condition,
          purchase_price,
          user_cards!user_copies_card_id_fkey${f.search ? '!inner' : ''} (
            card_name,
            oracle_id
          )
        `, withCount ? { count: 'exact' } : undefined)
        .eq('user_id', userId)
      if (!f.includeProxies) q = q.eq('is_proxy', false)
      if (f.search) q = q.ilike('user_cards.card_name', `%${escapeLike(f.search)}%`)
      const r = await q.order('id', { ascending: true }).range(from, to)
      return { data: r.data as unknown as UserCopyWithCardName[] | null, error: r.error, count: r.count }
    }),
    f.tagFilter ? loadTagFilterOracleIds(f.tagFilter) : null,
    f.statusFilter ? loadCardIdsWithStatus(supabase, userId, f.statusFilter, false) : null,
    f.locationFilter ? loadLocationCopyIds(supabase, userId, f.locationFilter) : null,
    f.inDeck ? loadCopyIdsPlacedInDecks(supabase, userId) : null,
  ])
  // "In a deck" is a card-level test: every copy of a card with any copy in a deck stays listed.
  const cardsInDeck = deckCopyIds
    ? new Set(copiesRaw.filter((c) => deckCopyIds.has(c.id)).map((c) => c.card_id))
    : null

  const printingIds = [...new Set(copiesRaw.map((c) => c.printing_id).filter(Boolean) as string[])]
  const scryfallMap = buildScryfallMap(
    await mapInChunks(printingIds, 200, async (chunk) => {
      const { data, error } = await supabase.from('ref_printings').select(PRINTING_COLUMNS).in('scryfall_id', chunk)
      if (error) throw error
      return (data ?? []) as ScryfallPrintingRow[]
    })
  )

  const stats = f.withStats
    ? await loadCardStats(supabase, copiesRaw.map((c) => c.user_cards?.card_name ?? ''))
    : new Map<string, { power: string | null; toughness: string | null }>()
  const colourFilter = parseColourFilter(f.colors, f.colorMode)
  const out: EnrichedCopy[] = []
  for (const row of copiesRaw) {
    const info = row.printing_id ? scryfallMap.get(row.printing_id) : undefined
    const isFoilFinish = row.finish === 'foil' || row.finish === 'etched'
    const c: EnrichedCopy = {
      id: row.id,
      card_id: row.card_id,
      printing_id: row.printing_id,
      finish: row.finish as 'nonfoil' | 'foil' | 'etched',
      is_proxy: row.is_proxy,
      created_at: row.created_at,
      card_name: row.user_cards?.card_name || '',
      oracle_id: row.user_cards?.oracle_id ?? null,
      setCode: info?.setCode || '',
      setName: info?.setName || '',
      rarity: info?.rarity || null,
      collectorNumber: info?.collectorNumber || null,
      typeLine: info?.typeLine || null,
      colorIdentity: info?.colorIdentity || [],
      manaCost: info?.manaCost || null,
      price: isFoilFinish ? (info?.priceUsdFoil ?? info?.priceUsd ?? null) : (info?.priceUsd ?? null),
      priceEur: isFoilFinish ? (info?.priceEurFoil ?? info?.priceEur ?? null) : (info?.priceEur ?? null),
      editionDate: info?.releasedAt ?? null,
      manaValue: info?.cmc ?? null,
      language: row.language,
      condition: row.condition,
      purchasePrice: row.purchase_price != null ? Number(row.purchase_price) : null,
      power: stats.get(row.user_cards?.card_name ?? '')?.power ?? null,
      toughness: stats.get(row.user_cards?.card_name ?? '')?.toughness ?? null,
    }
    // Same colour rule as the fast path: colourless = no colours.
    if (colourFilter && !matchesColourFilter(c.colorIdentity, colourFilter)) continue
    if (f.basicOnly && !hasSupertype(parseTypeLine(c.typeLine), 'Basic', 'any')) continue
    if (f.hideBasic && hasSupertype(parseTypeLine(c.typeLine), 'Basic', 'any')) continue
    if (cardsInDeck && !cardsInDeck.has(c.card_id)) continue
    if (tagged && !(c.oracle_id && tagged.has(c.oracle_id))) continue
    if (statusIds && !statusIds.has(c.card_id)) continue
    if (placed && !placed.has(c.id)) continue
    out.push(c)
  }
  return out
}

function buildScryfallMap(scryfallRows: ScryfallPrintingRow[]) {
  const map = new Map<string, {
    setCode: string
    setName: string
    rarity: string | null
    collectorNumber: string | null
    typeLine: string | null
    colorIdentity: string[]
    manaCost: string | null
    priceUsd: number | null
    priceUsdFoil: number | null
    priceEur: number | null
    priceEurFoil: number | null
    releasedAt: string | null
    cmc: number | null
  }>()
  for (const row of scryfallRows) {
    if (row.scryfall_id) {
      map.set(row.scryfall_id, {
        setCode: row.set_code || '',
        setName: row.set_name || '',
        rarity: row.rarity || null,
        collectorNumber: row.collector_number || null,
        typeLine: row.type_line || null,
        colorIdentity: Array.isArray(row.color_identity) ? row.color_identity : [],
        manaCost: row.mana_cost || null,
        priceUsd: row.price_usd != null ? Number(row.price_usd) : null,
        priceUsdFoil: row.price_usd_foil != null ? Number(row.price_usd_foil) : null,
        priceEur: row.price_eur != null ? Number(row.price_eur) : null,
        priceEurFoil: row.price_eur_foil != null ? Number(row.price_eur_foil) : null,
        releasedAt: row.released_at ?? null,
        cmc: row.cmc != null ? Number(row.cmc) : null,
      })
    }
  }
  return map
}

function buildDeckUsageMap(deckUsageRaw: DeckUsageRow[]) {
  const map = new Map<number, Map<number, { deckName: string; role: 'original' | 'proxy' | 'unmet' }>>()
  for (const row of deckUsageRaw) {
    if (!row.copy_id) continue

    let decksForCopy = map.get(row.copy_id)
    if (!decksForCopy) {
      decksForCopy = new Map()
      map.set(row.copy_id, decksForCopy)
    }
    const deckName = row.decks?.name || ''
    if (!decksForCopy.has(row.deck_id)) {
      const role = (row.ownership_status || 'unmet') as 'original' | 'proxy' | 'unmet'
      decksForCopy.set(row.deck_id, { deckName, role })
    }
  }
  return map
}

function buildRawCopies(
  normalizedCopies: Array<{
    id: number
    card_id: number
    printing_id: string | null
    finish: 'nonfoil' | 'foil' | 'etched'
    is_proxy: boolean
    created_at: string | null
    card_name: string
    language?: string | null
    condition?: string | null
    purchase_price?: number | null
  }>,
  scryfallMap: ReturnType<typeof buildScryfallMap>,
  deckUsageMap: ReturnType<typeof buildDeckUsageMap>,
  stats: Map<string, { power: string | null; toughness: string | null }>
): RawPhysicalCopy[] {
  return normalizedCopies.map((c) => {
    const info = c.printing_id ? scryfallMap.get(c.printing_id) : undefined
    const isFoilFinish = c.finish === 'foil' || c.finish === 'etched'
    const decksMap = deckUsageMap.get(c.id)
    const usedByDecks = decksMap
      ? Array.from(decksMap.entries()).map(([deckId, { deckName, role }]) => ({ deckId, deckName, role }))
      : []

    return {
      id: c.id,
      cardName: c.card_name,
      scryfallPrintingId: c.printing_id || '',
      setCode: info?.setCode || '',
      setName: info?.setName || '',
      isFoil: isFoilFinish,
      quantity: 1,
      colorIdentity: info?.colorIdentity || [],
      usedByCount: usedByDecks.length,
      usedByDecks,
      price: isFoilFinish ? (info?.priceUsdFoil ?? info?.priceUsd ?? null) : (info?.priceUsd ?? null),
      isProxy: Boolean(c.is_proxy),
      manaCost: info?.manaCost || null,
      rarity: info?.rarity || null,
      collectorNumber: info?.collectorNumber || null,
      typeLine: info?.typeLine || null,
      addedAt: c.created_at || null,
      finish: c.finish,
      editionDate: info?.releasedAt ?? null,
      language: c.language ?? null,
      condition: c.condition ?? null,
      purchasePrice: c.purchase_price != null ? Number(c.purchase_price) : null,
      priceEur: isFoilFinish ? (info?.priceEurFoil ?? info?.priceEur ?? null) : (info?.priceEur ?? null),
      manaValue: info?.cmc ?? null,
      power: stats.get(c.card_name)?.power ?? null,
      toughness: stats.get(c.card_name)?.toughness ?? null,
    }
  })
}
