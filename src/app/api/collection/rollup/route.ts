import { createAdminClient } from '@/lib/supabase'
import { mapInChunks, readAllRanges } from '@/lib/batched-reads'
import { getLastRefreshTimestamp, isPriceDataStale } from '@/lib/price-store'
import { requireAuth } from '@/lib/auth'
import { asViewClient, colourOrExpression, matchingFactlessCopyIds, parseColourFilter } from '@/lib/collection-colour-filter'
import { hasSupertype, parseTypeLine } from '@/lib/type-line'
import { InvalidTagFilter, loadTagFilterOracleIds, parseTagFilter } from '@/lib/collection-tag-filter'
import { InvalidStatusFilter, loadCardIdsWithStatus, parseStatusFilter } from '@/lib/collection-status-filter'
import { NextRequest } from 'next/server'

/**
 * GET /api/collection/rollup
 *
 * Server-side paginated card-level rollup.
 *
 * Strategy: Query cards directly (small table, ~2400 rows) with
 * filters + pagination at the DB level. Then enrich only the current page's
 * cards with collection and deck usage data. No bulk scans.
 *
 * Query params:
 *   - tab: 'collection' | 'proxies' (default: 'collection')
 *   - page: 1-indexed page number (default: 1)
 *   - pageSize: rows per page (default: 50, max: 200)
 *   - search: card name search string (case-insensitive ilike)
 *   - sort: 'cardName' | 'quantity' | 'rarity' | 'price' | 'dateAdded' | 'dateUpdated' (default: 'cardName')
 *   - sortDir: 'asc' | 'desc' (default: 'asc')
 *   - colors: comma-separated color identity filter (e.g. 'B,G')
 *   - colorMode: 'exact' | 'includes' | 'at_most' (default: 'includes')
 *   - basic: 'true' = only cards with the Basic supertype (read from the card library type line)
 *   - tags: comma-separated Tag keys; tagsMatch: 'all' (default) | 'any'
 *   - status: comma-separated fullyPlaced | partiallyAvailable | unplaced | overAllocated (any of; see collection-status-filter.ts)
 *
 * Response: { rows, totalCount, page, pageSize, lastPriceRefresh, isPriceStale }
 *
 * Schema notes (post-migration):
 *   - collection table holds all copies (was: physical_copies)
 *   - cards table (was: card_definitions)
 *   - finish: 'nonfoil' | 'foil' | 'etched' (was: is_foil boolean)
 *   - card_id references cards (was: card_definition_id)
 *   - printing_id references scryfall_printings (was: scryfall_printing_id)
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface DeckUsageEntry {
  deckId: number
  deckName: string
  quantity: number
}

interface PrintingSubgroupRow {
  copyId: number
  scryfallPrintingId: string
  setCode: string
  setName: string
  isFoil: boolean
  quantity: number
  inUseCount: number
  ownedValuation: number | null
  deckUsage: DeckUsageEntry[]
  /** @deprecated Use copyId */
  physicalCopyId?: number
}

interface PostgrestFilter {
  ilike(column: string, pattern: string): PostgrestFilter
}

interface DeckUsageRow {
  copy_id: number | null
  deck_id: number
  quantity: number | null
  decks: { name: string } | null
}

interface SetInfoRow {
  printing_id: string
  set_code: string | null
  edition_name: string | null
}

export interface CollectionRollupRowWithPrice {
  cardId: number
  cardName: string
  oracleId: string
  colorIdentity: string[]
  isBasicLand: boolean
  ownedQuantity: number
  inUseCount: number
  priceToAdd: number | null
  printingSubgroups: PrintingSubgroupRow[]
  /** @deprecated Use cardId */
  cardDefinitionId?: number
}

export interface CollectionRollupResponse {
  rows: CollectionRollupRowWithPrice[]
  totalCount: number
  page: number
  pageSize: number
  lastPriceRefresh: string | null
  isPriceStale: boolean
}

// ---------------------------------------------------------------------------
// Sorting across the whole collection
// ---------------------------------------------------------------------------

/** Sorts other than card name; each one is worked out from a card's copies, so it needs every matching card. */
const CUSTOM_SORTS = ['quantity', 'rarity', 'price', 'dateAdded', 'dateUpdated']
const RARITY_RANK: Record<string, number> = { mythic: 4, rare: 3, uncommon: 2, common: 1 }

/**
 * Orders card ids (already in name order, which breaks ties) by the chosen sort, over all of the user's copies
 * on this tab: quantity = copies owned, price = total value of priced copies, rarity = the card's highest rarity,
 * date added = earliest copy, date updated = latest copy. Cards without a price go last in either direction.
 */
async function sortCardIds(
  supabase: ReturnType<typeof createAdminClient>,
  userId: string,
  isProxy: boolean,
  ids: number[],
  sort: string,
  sortDir: 'asc' | 'desc'
): Promise<number[]> {
  const wanted = new Set(ids)
  type SortCopy = { card_id: number; printing_id: string | null; finish: string | null; created_at: string | null }
  const copies = (
    await readAllRanges<SortCopy>(async (from, to, withCount) => {
      const r = await supabase
        .from('user_copies')
        .select('card_id, printing_id, finish, created_at', withCount ? { count: 'exact' } : undefined)
        .eq('user_id', userId)
        .eq('is_proxy', isProxy)
        .order('id', { ascending: true })
        .range(from, to)
      return { data: r.data, error: r.error, count: r.count }
    })
  ).filter((c) => wanted.has(c.card_id))

  const prices = new Map<string, { usd: number | null; foil: number | null; rarity: string }>()
  if (sort === 'price' || sort === 'rarity') {
    const printingIds = [...new Set(copies.map((c) => c.printing_id).filter(Boolean) as string[])]
    const printings = await mapInChunks(printingIds, 200, async (chunk) => {
      const { data, error } = await supabase
        .from('ref_printings')
        .select('scryfall_id, rarity, price_usd, price_usd_foil')
        .in('scryfall_id', chunk)
      if (error) throw error
      return data ?? []
    })
    for (const r of printings) {
      prices.set(r.scryfall_id, {
        usd: r.price_usd != null ? Number(r.price_usd) : null,
        foil: r.price_usd_foil != null ? Number(r.price_usd_foil) : null,
        rarity: (r.rarity ?? '').toLowerCase(),
      })
    }
  }

  const keys = new Map<number, { qty: number; price: number | null; rarity: number; first: string; last: string }>()
  for (const c of copies) {
    const k = keys.get(c.card_id) ?? { qty: 0, price: null, rarity: 0, first: '', last: '' }
    k.qty += 1
    const info = c.printing_id ? prices.get(c.printing_id) : undefined
    if (info) {
      const foil = c.finish === 'foil' || c.finish === 'etched'
      const p = foil ? (info.foil ?? info.usd) : info.usd
      if (p !== null) k.price = (k.price ?? 0) + p
      k.rarity = Math.max(k.rarity, RARITY_RANK[info.rarity] ?? 0)
    }
    if (c.created_at) {
      if (!k.first || c.created_at < k.first) k.first = c.created_at
      if (c.created_at > k.last) k.last = c.created_at
    }
    keys.set(c.card_id, k)
  }

  const dir = sortDir === 'asc' ? 1 : -1
  const index = new Map(ids.map((id, i) => [id, i]))
  const empty = { qty: 0, price: null, rarity: 0, first: '', last: '' }
  return [...ids].sort((a, b) => {
    const ka = keys.get(a) ?? empty
    const kb = keys.get(b) ?? empty
    let diff = 0
    switch (sort) {
      case 'quantity':
        diff = ka.qty - kb.qty
        break
      case 'rarity':
        diff = ka.rarity - kb.rarity
        break
      case 'price':
        if (ka.price === null || kb.price === null) {
          if (ka.price !== kb.price) return ka.price === null ? 1 : -1
        } else {
          diff = ka.price - kb.price
        }
        break
      case 'dateAdded':
        diff = ka.first < kb.first ? -1 : ka.first > kb.first ? 1 : 0
        break
      case 'dateUpdated':
        diff = ka.last < kb.last ? -1 : ka.last > kb.last ? 1 : 0
        break
    }
    return diff !== 0 ? dir * diff : index.get(a)! - index.get(b)!
  })
}

// ---------------------------------------------------------------------------
// Route handler
// ---------------------------------------------------------------------------

export async function GET(request: NextRequest) {
  const authResult = await requireAuth()
  if (authResult instanceof Response) return authResult
  const userId = authResult.id

  const supabase = createAdminClient()

  const searchParams = request.nextUrl.searchParams
  const tab = searchParams.get('tab') || 'collection'
  const isProxyFilter = tab === 'proxies'
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10))
  const pageSize = Math.min(200, Math.max(1, parseInt(searchParams.get('pageSize') || '50', 10)))
  const search = searchParams.get('search') || ''
  const sort = searchParams.get('sort') || 'cardName'
  const sortDir = searchParams.get('sortDir') === 'desc' ? 'desc' : 'asc'
  const colors = searchParams.get('colors')?.split(',').filter(Boolean) || []
  const colorMode = searchParams.get('colorMode') || 'includes'
  const basicOnly = searchParams.get('basic') === 'true'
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
    // ──── Step 1: Count + paginate cards ────────────────────
    // Use an inner join to only get cards that have collection copies
    // matching our tab filter. PostgREST's !inner syntax does this efficiently.
    //
    // However, Supabase's .select() with !inner doesn't support count+head mode
    // cleanly with joined filters. So we use a two-step approach:
    // 1. Get the count via a simple query on collection (just counting distinct IDs)
    // 2. Get the page data via cards with search/sort/pagination

    // Build base filters for cards
    function applyFilters<T extends PostgrestFilter>(query: T): T {
      let q: PostgrestFilter = query
      if (search) {
        q = q.ilike('card_name', `%${search}%`)
      }
      return q as T
    }

    type PageCard = {
      id: number
      card_name: string
      oracle_id: string
      color_identity: string | null
      type_line: string | null
    }
    const sortColumn = 'card_name'
    // Every sort other than name needs the cards' copies, so the matching cards are all listed and ordered before paging.
    const customSort = CUSTOM_SORTS.includes(sort)
    const orderCardIds = async (ids: number[]): Promise<number[]> => (customSort ? sortCardIds(supabase, userId, isProxyFilter, ids, sort, sortDir) : ids)
    const ascending = sortDir === 'asc'
    const offset = (page - 1) * pageSize
    const colourFilter = parseColourFilter(colors, colorMode)

    let totalCount: number
    let cards: PageCard[]
    // The page's cards, in the order of pageIds.
    const loadPageCards = async (pageIds: number[]): Promise<PageCard[]> => {
      if (pageIds.length === 0) return []
      const { data, error } = await supabase
        .from('user_cards')
        .select('id, card_name, oracle_id, color_identity, type_line')
        .eq('user_id', userId)
        .in('id', pageIds)
      if (error) throw error
      const byId = new Map((data || []).map((c) => [c.id, c as PageCard]))
      return pageIds.map((id) => byId.get(id)).filter((c): c is PageCard => !!c)
    }

    if (!colourFilter && !basicOnly && !tagFilter && !statusFilter && !customSort) {
      // No colour, Basic, Tag or status filter: count and page are independent, so they run together.
      let countQuery = supabase
        .from('user_cards')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
      countQuery = applyFilters(countQuery)
      let dataQuery = supabase
        .from('user_cards')
        .select('id, card_name, oracle_id, color_identity, type_line')
        .eq('user_id', userId)
      dataQuery = applyFilters(dataQuery)
      dataQuery = dataQuery.order(sortColumn, { ascending }).range(offset, offset + pageSize - 1)
      const [countRes, pageRes] = await Promise.all([countQuery, dataQuery])
      if (countRes.error) throw countRes.error
      if (pageRes.error) throw pageRes.error
      totalCount = countRes.count ?? 0
      cards = (pageRes.data || []) as PageCard[]
    } else if (!colourFilter && !basicOnly && !tagFilter) {
      // Status filter and/or a non-name sort: list the user's cards in name order (ids only), keep those with a chosen status, then page.
      const statusIds = statusFilter ? await loadCardIdsWithStatus(supabase, userId, statusFilter, isProxyFilter) : null
      const ordered = (
        await readAllRanges<{ id: number }>(async (from, to, withCount) => {
          let q = supabase
            .from('user_cards')
            .select('id', withCount ? { count: 'exact' } : undefined)
            .eq('user_id', userId)
          q = applyFilters(q)
          const r = await q.order(sortColumn, { ascending }).order('id', { ascending: true }).range(from, to)
          return { data: r.data as Array<{ id: number }> | null, error: r.error, count: r.count }
        })
      )
        .filter((g) => !statusIds || statusIds.has(g.id))
        .map((g) => g.id)
      totalCount = ordered.length
      cards = await loadPageCards((await orderCardIds(ordered)).slice(offset, offset + pageSize))
    } else {
      // Colour and/or Basic filter. user_cards.color_identity is empty for every card, so colour comes from the
      // connector_collection_copies view (see collection-colour-filter.ts). One row per copy, so the
      // matching cards are listed in name order, de-duplicated, then paged here.
      const extraCopyIds = colourFilter ? await matchingFactlessCopyIds(supabase, userId, colourFilter) : []
      const view = asViewClient(supabase)
      const matchQuery = () => {
        let q = view
          .from('connector_collection_copies')
          .select(
            ['card_id', 'card_name', ...(basicOnly ? ['type_line'] : []), ...(tagFilter ? ['oracle_id'] : [])].join(', '),
            { count: 'exact' }
          )
          .eq('user_id', userId)
          .eq('is_proxy', isProxyFilter)
        if (search) q = q.ilike('card_name', `%${search}%`)
        if (basicOnly) q = q.ilike('type_line', '%basic%') // coarse; the exact Basic check is made below with the parser
        if (colourFilter) q = q.or(colourOrExpression(colourFilter, extraCopyIds))
        return q
          .order('card_name', { ascending })
          .order('card_id', { ascending: true })
      }
      type Match = { card_id: number; card_name: string; type_line?: string | null; oracle_id?: string | null }
      const BATCH = 1000
      const first = await matchQuery().range(0, BATCH - 1)
      if (first.error) throw first.error
      const matches: Match[] = [...((first.data ?? []) as Match[])]
      const copyTotal = first.count ?? matches.length
      if (copyTotal > BATCH) {
        const rest = await Promise.all(
          Array.from({ length: Math.ceil(copyTotal / BATCH) - 1 }, (_, i) =>
            matchQuery().range((i + 1) * BATCH, (i + 2) * BATCH - 1)
          )
        )
        for (const r of rest) {
          if (r.error) throw r.error
          matches.push(...((r.data ?? []) as Match[]))
        }
      }
      const basicMatches = basicOnly ? matches.filter((m) => hasSupertype(parseTypeLine(m.type_line), 'Basic', 'any')) : matches
      // Tag filter: the shared Tag read says which cards carry the Tags; a failed read throws (error state), never "no cards".
      const tagged = tagFilter ? await loadTagFilterOracleIds(tagFilter) : null
      const exact = tagged ? basicMatches.filter((m) => !!m.oracle_id && tagged.has(m.oracle_id)) : basicMatches
      // Status filter: the same any-of rule as above, on the cards that passed the other filters.
      const statusIds = statusFilter ? await loadCardIdsWithStatus(supabase, userId, statusFilter, isProxyFilter) : null
      const cardIds = [...new Set(exact.map((m) => m.card_id))].filter((id) => !statusIds || statusIds.has(id))
      totalCount = cardIds.length
      cards = await loadPageCards((await orderCardIds(cardIds)).slice(offset, offset + pageSize))
    }

    if (totalCount === 0) {
      const lastPriceRefresh = await getLastRefreshTimestamp()
      const priceStale = await isPriceDataStale(lastPriceRefresh)
      return Response.json({
        rows: [],
        totalCount: 0,
        page,
        pageSize,
        lastPriceRefresh,
        isPriceStale: priceStale,
      } as CollectionRollupResponse)
    }

    if (cards.length === 0) {
      const lastPriceRefresh = await getLastRefreshTimestamp()
      const priceStale = await isPriceDataStale(lastPriceRefresh)
      return Response.json({
        rows: [],
        totalCount,
        page,
        pageSize,
        lastPriceRefresh,
        isPriceStale: priceStale,
      } as CollectionRollupResponse)
    }

    // ──── Step 2: Enrich only this page's cards ───────────────────────
    const pageCardIds = cards.map(c => c.id)

    // Fetch collection copies + the single price metadata lookup in parallel;
    // staleness is derived from that same timestamp, adding no extra read.
    const [collectionRaw, lastPriceRefresh] = await Promise.all([
      supabase
        .from('user_copies')
        .select('id, card_id, printing_id, finish')
        .eq('user_id', userId)
        .eq('is_proxy', isProxyFilter)
        .in('card_id', pageCardIds)
        .then(({ data, error }) => {
          if (error) throw error
          return data || []
        }),
      getLastRefreshTimestamp(),
    ])
    const priceStale = await isPriceDataStale(lastPriceRefresh)

    // Fetch deck usage + set info in parallel (both depend on collection copies)
    const copyIds = collectionRaw.map(c => c.id)
    const printingIds = [...new Set(
      collectionRaw.map(c => c.printing_id).filter(Boolean) as string[]
    )]

    const [deckUsageResult, setInfoResult] = await Promise.all([
      copyIds.length > 0
        ? supabase
            .from('deck_cards')
            .select('copy_id, deck_id, quantity, decks!deck_cards_deck_id_fkey(name)')
            .not('copy_id', 'is', null)
            .in('copy_id', copyIds)
            .then(({ data, error }) => {
              if (error) throw error
              return data || []
            })
        : Promise.resolve([]),

      printingIds.length > 0
        ? supabase
            .from('ref_printings')
            .select('scryfall_id, set_code, set_name')
            .in('scryfall_id', printingIds)
            .then(({ data }) => (data || []).map(r => ({
              printing_id: r.scryfall_id,
              set_code: r.set_code,
              edition_name: r.set_name,
            })))
        : Promise.resolve([]),
    ])

    // ──── Step 3: Assemble rollup rows ────────────────────────────────
    const deckUsageMap = new Map<number, DeckUsageEntry[]>()
    for (const row of deckUsageResult as unknown as DeckUsageRow[]) {
      if (row.copy_id === null) continue
      const entries = deckUsageMap.get(row.copy_id) || []
      entries.push({
        deckId: row.deck_id,
        deckName: row.decks?.name || '',
        quantity: row.quantity ?? 1,
      })
      deckUsageMap.set(row.copy_id, entries)
    }

    const setInfoMap = new Map<string, { setCode: string; setName: string }>()
    for (const row of setInfoResult as unknown as SetInfoRow[]) {
      if (row.printing_id) {
        setInfoMap.set(row.printing_id, {
          setCode: row.set_code || '',
          setName: row.edition_name || '',
        })
      }
    }

    const copyByCard = new Map<number, typeof collectionRaw>()
    for (const copy of collectionRaw) {
      const group = copyByCard.get(copy.card_id) || []
      group.push(copy)
      copyByCard.set(copy.card_id, group)
    }

    const rows: CollectionRollupRowWithPrice[] = cards.map(card => {
      const isBasicLand = hasSupertype(parseTypeLine(card.type_line), 'Basic', 'any') // reads user_cards.type_line, which is empty today (open question in the task report)
      const colorIdentity = card.color_identity
        ? card.color_identity.split(',').map((c: string) => c.trim()).filter((c: string) => c !== '')
        : []

      const copies = copyByCard.get(card.id) || []
      const ownedQuantity = copies.length

      const printingSubgroups: PrintingSubgroupRow[] = copies.map((copy) => {
        const deckUsage = deckUsageMap.get(copy.id) || []
        const inUseCount = deckUsage.reduce((sum, d) => sum + d.quantity, 0)
        const setInfo = copy.printing_id ? setInfoMap.get(copy.printing_id) : undefined
        // Map finish to isFoil boolean for backwards compatibility
        const isFoil = copy.finish === 'foil' || copy.finish === 'etched'

        return {
          copyId: copy.id,
          physicalCopyId: copy.id, // deprecated alias
          scryfallPrintingId: copy.printing_id || '',
          setCode: setInfo?.setCode || '',
          setName: setInfo?.setName || '',
          isFoil,
          quantity: 1,
          inUseCount,
          ownedValuation: null,
          deckUsage,
        }
      })

      const inUseCount = printingSubgroups.reduce((sum, sg) => sum + sg.inUseCount, 0)

      return {
        cardId: card.id,
        cardDefinitionId: card.id, // deprecated alias
        cardName: card.card_name,
        oracleId: card.oracle_id,
        colorIdentity,
        isBasicLand,
        ownedQuantity,
        inUseCount,
        priceToAdd: null, // Loaded lazily on expand to avoid bulk RPC on every page
        printingSubgroups,
      }
    })

    return Response.json({
      rows,
      totalCount,
      page,
      pageSize,
      lastPriceRefresh,
      isPriceStale: priceStale,
    } as CollectionRollupResponse)
  } catch (error) {
    console.error('Failed to load collection rollup:', error)
    const message = error instanceof Error ? error.message : JSON.stringify(error)
    return Response.json(
      { error: 'Failed to load collection data', detail: message },
      { status: 500 }
    )
  }
}
