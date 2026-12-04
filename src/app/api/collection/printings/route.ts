import { createAdminClient } from '@/lib/supabase'
import { getLastRefreshTimestamp, isPriceDataStale } from '@/lib/price-store'
import { requireAuth } from '@/lib/auth'
import {
  groupPhysicalCopiesToPrintingRows,
  computeAllocationState,
  rollUpPrintingRows,
  pageCopiesByRow,
  sortPrintingRows,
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
 *   - basic: 'true' = only Basic cards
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
}

/** A user_copies row joined to its owning user_cards row (card_name). */
interface UserCopyWithCardName {
  id: number
  card_id: number
  printing_id: string | null
  finish: string | null
  is_proxy: boolean
  created_at: string | null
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
  let tagFilter: ReturnType<typeof parseTagFilter>
  try {
    tagFilter = parseTagFilter(searchParams.get('tags'), searchParams.get('tagsMatch'))
  } catch (e) {
    if (e instanceof InvalidTagFilter) return Response.json({ error: e.message }, { status: 400 })
    throw e
  }
  let statusFilter: ReturnType<typeof parseStatusFilter>
  try {
    statusFilter = parseStatusFilter(searchParams.get('status'))
  } catch (e) {
    if (e instanceof InvalidStatusFilter) return Response.json({ error: e.message }, { status: 400 })
    throw e
  }

  try {
    const offset = (page - 1) * pageSize
    // ══════════════════════════════════════════════════════════════════════════
    // FAST PATH: cardName sort (the default), with or without search, colour filter and proxies.
    // The database filters and orders the copies (identity columns only); rows are grouped and paged here. Colour comes from
    // the connector_collection_copies view (colourless = no colours, see collection-colour-filter.ts).
    // ══════════════════════════════════════════════════════════════════════════
    // Roll up needs every matching copy to combine a card before paging, so it always takes the fallback path.
    if (sort === 'cardName' && !rollup) {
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
      const tagged = tagFilter ? await loadTagFilterOracleIds(tagFilter) : null
      const statusIds = statusFilter ? await loadCardIdsWithStatus(supabase, userId, statusFilter, false) : null
      type ListedCopy = {
        copy_id: number
        card_id: number
        oracle_id: string | null
        printing_id: string | null
        finish: string | null
        is_proxy: boolean
        card_name: string | null
      }
      const listed: ListedCopy[] = []
      for (let from = 0; ; from += 1000) {
        const r = await filteredView('copy_id, card_id, oracle_id, printing_id, finish, is_proxy, card_name', false).range(from, from + 999)
        if (r.error) throw r.error
        const got = (r.data ?? []) as ListedCopy[]
        for (const g of got) {
          if (tagged && !(g.oracle_id && tagged.has(g.oracle_id))) continue
          if (statusIds && !statusIds.has(g.card_id)) continue
          listed.push(g)
        }
        if (got.length < 1000) break
      }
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
        } as CollectionPrintingsResponse)
      }

      // Printing info, deck usage and "added" dates for this page only, all at once.
      const printingIds = [...new Set(pageCopies.map(c => c.printing_id).filter(Boolean) as string[])]
      const pageCopyIds = pageCopies.map(c => c.id)
      const [scryfallRows, deckUsageRaw, addedRows] = await Promise.all([
        printingIds.length > 0
          ? supabase
              .from('ref_printings')
              .select('scryfall_id, set_code, set_name, rarity, collector_number, type_line, color_identity, mana_cost, price_usd, price_usd_foil')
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
          .select('id, created_at')
          .eq('user_id', userId)
          .in('id', pageCopyIds)
          .then(({ data }) => data || []),
      ])
      const createdById = new Map<number, string | null>(addedRows.map((r) => [r.id, r.created_at]))

      const scryfallMap = buildScryfallMap(scryfallRows)
      const deckUsageMap = buildDeckUsageMap(deckUsageRaw)
      const rawCopies = buildRawCopies(
        pageCopies.map((c) => ({ ...c, created_at: createdById.get(c.id) ?? null })),
        scryfallMap,
        deckUsageMap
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
      } as CollectionPrintingsResponse)
    }

    const lastPriceRefresh = await getLastRefreshTimestamp()
    const priceStale = await isPriceDataStale(lastPriceRefresh)

    // ──── FALLBACK PATH: Other sorts or color filters ────────────────
    // For price/rarity/setCode sorts or color filters, we need ref_printings data
    // which requires fetching all copies first, then enriching and sorting
    
    // If search is provided, first get matching card_ids from user_cards
    let matchingCardIds: number[] | null = null
    if (search) {
      const { data: matchingCards } = await supabase
        .from('user_cards')
        .select('id')
        .eq('user_id', userId)
        .ilike('card_name', `%${search}%`)
      matchingCardIds = matchingCards?.map(c => c.id) || []
      
      // If no cards match search, return empty result
      if (matchingCardIds.length === 0) {
        return Response.json({
          rows: [],
          totalCount: 0,
          page,
          pageSize,
          lastPriceRefresh,
          isPriceStale: priceStale,
        } as CollectionPrintingsResponse)
      }
    }
    
    // Fetch ALL matching copies in batches to avoid Supabase 1000-row limit
    const BATCH_SIZE = 1000
    const allCopiesRaw: UserCopyWithCardName[] = []
    let batchOffset = 0
    let hasMore = true
    
    while (hasMore) {
      const batchQuery = supabase
        .from('user_copies')
        .select(`
          id,
          card_id,
          printing_id,
          finish,
          is_proxy,
          created_at,
          user_cards!user_copies_card_id_fkey (
            card_name,
            oracle_id
          )
        `, { count: batchOffset === 0 ? 'exact' : undefined })
        .eq('user_id', userId)
        .range(batchOffset, batchOffset + BATCH_SIZE - 1)
      
      // Apply same filters
      let filteredQuery = batchQuery
      if (matchingCardIds) {
        filteredQuery = filteredQuery.in('card_id', matchingCardIds)
      }
      if (!includeProxies) {
        filteredQuery = filteredQuery.eq('is_proxy', false)
      }
      
      const { data: batchData, error: batchErr } = await filteredQuery
      
      if (batchErr) throw batchErr
      
      if (batchData && batchData.length > 0) {
        allCopiesRaw.push(...batchData)
        batchOffset += BATCH_SIZE
        hasMore = batchData.length === BATCH_SIZE
      } else {
        hasMore = false
      }
    }

    // Normalize results
    const allCopies = allCopiesRaw.map((row) => {
      const card = row.user_cards
      return {
        id: row.id,
        card_id: row.card_id,
        printing_id: row.printing_id,
        finish: row.finish as 'nonfoil' | 'foil' | 'etched',
        is_proxy: row.is_proxy,
        created_at: row.created_at,
        card_name: card?.card_name || '',
        oracle_id: card?.oracle_id ?? null,
      }
    })

    // Fetch scryfall data for ALL copies
    const printingIds = [...new Set(allCopies.map((c) => c.printing_id).filter(Boolean) as string[])]

    const scryfallRows = printingIds.length > 0
      ? await (async () => {
          const results: ScryfallPrintingRow[] = []
          for (let i = 0; i < printingIds.length; i += 200) {
            const batch = printingIds.slice(i, i + 200)
            const { data } = await supabase
              .from('ref_printings')
              .select('scryfall_id, set_code, set_name, rarity, collector_number, type_line, color_identity, mana_cost, price_usd, price_usd_foil')
              .in('scryfall_id', batch)
            if (data) results.push(...data)
          }
          return results
        })()
      : []

    const scryfallMap = buildScryfallMap(scryfallRows)

    // Enrich copies with scryfall data
    let enrichedCopies = allCopies.map((c) => {
      const info = c.printing_id ? scryfallMap.get(c.printing_id) : undefined
      const isFoilFinish = c.finish === 'foil' || c.finish === 'etched'
      return {
        ...c,
        setCode: info?.setCode || '',
        setName: info?.setName || '',
        rarity: info?.rarity || null,
        collectorNumber: info?.collectorNumber || null,
        typeLine: info?.typeLine || null,
        colorIdentity: info?.colorIdentity || [],
        manaCost: info?.manaCost || null,
        price: isFoilFinish ? (info?.priceUsdFoil ?? info?.priceUsd ?? null) : (info?.priceUsd ?? null),
      }
    })

    // Apply color filter (same rule as the fast path: colourless = no colours)
    const colourFilter = parseColourFilter(colors, colorMode)
    if (colourFilter) {
      enrichedCopies = enrichedCopies.filter((c) => matchesColourFilter(c.colorIdentity, colourFilter))
    }
    if (basicOnly) enrichedCopies = enrichedCopies.filter((c) => hasSupertype(parseTypeLine(c.typeLine), 'Basic', 'any'))
    if (tagFilter) {
      const tagged = await loadTagFilterOracleIds(tagFilter)
      enrichedCopies = enrichedCopies.filter((c) => !!c.oracle_id && tagged.has(c.oracle_id))
    }
    if (statusFilter) {
      const statusIds = await loadCardIdsWithStatus(supabase, userId, statusFilter, false)
      enrichedCopies = enrichedCopies.filter((c) => statusIds.has(c.card_id))
    }
    const pageTotalCount = enrichedCopies.length

    if (pageTotalCount === 0) {
      return Response.json({
        rows: [],
        totalCount: 0,
        page,
        pageSize,
        lastPriceRefresh,
        isPriceStale: priceStale,
      } as CollectionPrintingsResponse)
    }

    // ──── ROLL UP: one row per card (all printings, finishes and proxies combined) ────
    // Rolled up and sorted over every matching copy first (without deck usage), so a card is never split across
    // pages; deck usage is then read for the page's copies only and the page's rows are rolled up again with it.
    if (rollup) {
      type EnrichedCopy = (typeof enrichedCopies)[number]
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
          cardKey: cardKey(c),
        }
      }
      // Deck usage is only needed up front when the list is sorted by it.
      const sortUsage: ReturnType<typeof buildDeckUsageMap> = sort === 'usedByCount'
        ? buildDeckUsageMap(await loadDeckUsage(supabase, userId, enrichedCopies.map((c) => c.id)))
        : new Map()
      const allRows = rollUpPrintingRows(enrichedCopies.map((c) => toRaw(c, sortUsage)), (c) => c.cardKey)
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
      return Response.json({
        rows: pageKeys.map((key) => pageRowsByKey.get(key)!),
        totalCount: allRows.length,
        page,
        pageSize,
        lastPriceRefresh,
        isPriceStale: priceStale,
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

    return Response.json({
      rows,
      totalCount,
      page,
      pageSize,
      lastPriceRefresh,
      isPriceStale: priceStale,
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

/** Deck usage for any number of copies (read in batches). */
async function loadDeckUsage(supabase: ReturnType<typeof createAdminClient>, userId: string, copyIds: number[]): Promise<DeckUsageRow[]> {
  const out: DeckUsageRow[] = []
  for (let i = 0; i < copyIds.length; i += 200) {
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
      .in('copy_id', copyIds.slice(i, i + 200))
    if (error) throw error
    out.push(...((data ?? []) as unknown as DeckUsageRow[]))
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
  }>,
  scryfallMap: ReturnType<typeof buildScryfallMap>,
  deckUsageMap: ReturnType<typeof buildDeckUsageMap>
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
    }
  })
}
