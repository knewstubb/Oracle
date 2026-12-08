import { createAdminClient } from '@/lib/supabase'
import { markCommanderCard } from '@/lib/commander-card-flag'
import { requireAuth } from '@/lib/auth'
import { assertAtomicRpcSuccess } from '@/lib/atomic-rpc'
import { frontFaceName, countsAsSleeved } from '@/lib/basic-lands'
import { getFormatConfig } from '@/lib/format-config'
import { getCommanderBuildCardRepository } from '@/lib/commander-context'
import { NextRequest } from 'next/server'
import type { Database } from '@/types/supabase'
import { syncDeckColourIdentity } from '@/lib/deck-colour-identity'
import type { PatchDeckCommanderBody } from '../../../../../docs/oracle/contracts/manabox-import.types'
import type { DeckRenameError } from '../../../../../docs/oracle/contracts/deck-rename-and-reorder.types'
import { checkShortName, displayShortName } from '@/lib/deck-short-name'
import { checkDeckName, hasNameClash } from '@/lib/deck-name'

export const runtime = 'nodejs'

/** Splits a list into groups of at most `size` items, keeping order. */
function batchesOf<T>(items: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuth()
  if (authResult instanceof Response) return authResult

  const { id } = await params
  const deckId = parseInt(id, 10)
  if (isNaN(deckId)) {
    return Response.json({ error: 'Invalid deck ID' }, { status: 400 })
  }

  const supabase = createAdminClient()

  // Wave 1: the deck, its cards and its brew session do not depend on each other, so they are read together.
  const [deckRes, cardsRes, brewRes] = await Promise.all([
    supabase
      .from('decks')
      .select('*')
      .eq('id', deckId)
      .eq('user_id', authResult.id)
      .maybeSingle(),
    supabase
      .from('deck_cards')
      .select('*')
      .eq('deck_id', deckId)
      .order('card_name'),
    // Get associated brew session if deck is a draft
    supabase
      .from('brew_sessions')
      .select('id')
      .eq('deck_id', deckId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])

  const { data: deck, error: deckErr } = deckRes
  if (deckErr) {
    return Response.json({ error: deckErr.message }, { status: 500 })
  }
  if (!deck) {
    return Response.json({ error: 'Deck not found' }, { status: 404 })
  }

  const { data: cards, error: cardsErr } = cardsRes
  if (cardsErr) {
    return Response.json({ error: cardsErr.message }, { status: 500 })
  }
  const brewSession = brewRes.data

  // Fetch mana costs and prices from card_metadata for all cards in this deck
  const cardNames = (cards ?? []).map(c => c.card_name)
  const manaCostMap: Record<string, string> = {}
  const typeLineMap: Record<string, string> = {}
  const oracleTextMap: Record<string, string> = {}
  const priceMap: Record<string, number> = {}
  const rarityMap: Record<string, string> = {}
  const colorIdentityMap: Record<string, string> = {}
  const editionMap: Record<string, { setCode: string; editionName: string }> = {}
  const synergyMap: Record<string, number> = {}
  const copyMap: Record<number, { finish: string | null; language: string | null }> = {}

  // Build lookup names: include both full DFC names and front-face variants
  const lookupNames = new Set(cardNames)
  for (const name of cardNames) {
    if (name.includes(' // ')) lookupNames.add(frontFaceName(name))
  }
  const lookupArray = Array.from(lookupNames)
  // One read of ref_printings serves price, rarity and edition (they use the same ids).
  const printingIds = [...new Set(
    (cards ?? []).map(c => c.scryfall_id).filter((id): id is string => id !== null)
  )]
  // Current finish/language of each slot's assigned copy (single source for the edit dialog)
  const copyIds = [...new Set((cards ?? []).map(c => c.copy_id).filter((v): v is number => v != null))]

  // Wave 2: card data, printings, commander, synergy and copies do not depend on each other.
  // Each list is read in batches of 200, every batch runs at once, and results are applied in batch order.
  const metaBatches = batchesOf(lookupArray, 200).map(batch =>
    supabase
      .from('ref_cards')
      .select('name, mana_cost, type_line, oracle_text, edhrec_rank, color_identity')
      .in('name', batch)
  )
  const printingBatches = batchesOf(printingIds, 200).map(batch =>
    supabase
      .from('ref_printings')
      .select('scryfall_id, name, price_usd, rarity, set_code, set_name')
      .in('scryfall_id', batch)
  )
  const copyBatches = batchesOf(copyIds, 200).map(batch =>
    supabase
      .from('user_copies')
      .select('id, finish, language')
      .in('id', batch)
      .eq('user_id', authResult.id)
  )
  // Fetch commander metadata (salt score, EDHREC rank) from ref_commanders
  // Use commander_id if available, otherwise fall back to name lookup
  const commanderQuery = deck.commander_id
    ? supabase
        .from('ref_commanders')
        .select('id, salt_score, edhrec_rank, edhrec_deck_count')
        .eq('id', deck.commander_id)
        .maybeSingle()
    : deck.commander_name
      ? supabase
          .from('ref_commanders')
          .select('id, salt_score, edhrec_rank, edhrec_deck_count')
          .ilike('display_name', deck.commander_name)
          .limit(1)
          .maybeSingle()
      : null
  // Fetch synergy scores from the configured commander-context source.
  const synergyQuery = deck.build_id && cardNames.length > 0
    ? getCommanderBuildCardRepository().getSynergyScores(deck.build_id, cardNames)
    : null

  const [metaResults, printingResults, copyResults, commanderRes, scores] = await Promise.all([
    Promise.all(metaBatches),
    Promise.all(printingBatches),
    Promise.all(copyBatches),
    commanderQuery,
    synergyQuery,
  ])

  for (const { data: metaRows } of metaResults) {
    for (const row of metaRows ?? []) {
      if (row.mana_cost) manaCostMap[row.name] = row.mana_cost
      if (row.type_line) typeLineMap[row.name] = row.type_line
      if (row.oracle_text) oracleTextMap[row.name] = row.oracle_text
      if (row.color_identity != null) colorIdentityMap[row.name] = row.color_identity
    }
  }
  for (const { data: printingRows } of printingResults) {
    for (const row of printingRows ?? []) {
      if (row.price_usd !== null) priceMap[row.name] = row.price_usd
      if (row.rarity) rarityMap[row.name] = row.rarity
      editionMap[row.scryfall_id] = { setCode: row.set_code, editionName: row.set_name }
    }
  }
  for (const { data: copyRows } of copyResults) {
    for (const row of copyRows ?? []) {
      copyMap[row.id] = { finish: row.finish, language: row.language }
    }
  }
  const commanderMeta: { id: string; salt_score: number | null; edhrec_rank: number | null; edhrec_deck_count: number | null } | null =
    commanderRes?.data ?? null

  // For DFC cards in deck_cards: if the full name didn't match but front-face did, propagate
  for (const name of cardNames) {
    if (name.includes(' // ') && !manaCostMap[name]) {
      const front = frontFaceName(name)
      if (manaCostMap[front]) manaCostMap[name] = manaCostMap[front]
      if (typeLineMap[front] && !typeLineMap[name]) typeLineMap[name] = typeLineMap[front]
      if (oracleTextMap[front] && !oracleTextMap[name]) oracleTextMap[name] = oracleTextMap[front]
      if (colorIdentityMap[front] !== undefined && colorIdentityMap[name] === undefined) colorIdentityMap[name] = colorIdentityMap[front]
      if (priceMap[front] !== undefined) priceMap[name] = priceMap[front]
      if (rarityMap[front]) rarityMap[name] = rarityMap[front]
    }
    // Also handle reverse: deck_cards has front-face only, metadata has full name
    if (!name.includes(' // ') && !manaCostMap[name]) {
      // Check if any full DFC name starts with this front face
      const fullName = Object.keys(manaCostMap).find(k => k.startsWith(name + ' // '))
      if (fullName) {
        manaCostMap[name] = manaCostMap[fullName]
        if (typeLineMap[fullName] && !typeLineMap[name]) typeLineMap[name] = typeLineMap[fullName]
        if (oracleTextMap[fullName] && !oracleTextMap[name]) oracleTextMap[name] = oracleTextMap[fullName]
        if (colorIdentityMap[fullName] !== undefined && colorIdentityMap[name] === undefined) colorIdentityMap[name] = colorIdentityMap[fullName]
        if (priceMap[fullName] !== undefined) priceMap[name] = priceMap[fullName]
        if (rarityMap[fullName]) rarityMap[name] = rarityMap[fullName]
      }
    }
  }

  if (scores) {
    for (const [cardName, synergyScore] of scores) {
      synergyMap[cardName] = synergyScore
    }
    // Handle DFC cards: propagate synergy from front-face to full name
    for (const name of cardNames) {
      if (name.includes(' // ') && synergyMap[name] === undefined) {
        const front = frontFaceName(name)
        if (synergyMap[front] !== undefined) {
          synergyMap[name] = synergyMap[front]
        }
      }
    }
  }

  // Merge allocation status, mana cost, price, edition, and synergy into cards
  const cardsWithStatus = (cards ?? []).map(card => ({
    ...card,
    finish: (card.copy_id != null ? copyMap[card.copy_id]?.finish : null) ?? card.requested_finish ?? 'nonfoil',
    language: card.copy_id != null ? (copyMap[card.copy_id] ? (copyMap[card.copy_id].language ?? 'en') : null) : null,
    has_copy: card.copy_id != null && copyMap[card.copy_id] !== undefined,
    lifecycle: countsAsSleeved(card) ? 'sleeved' as const : 'planned' as const,
    allocation_status: card.copy_id != null
      ? (card.ownership_status || 'original')
      : null,
    allocation_role: card.copy_id != null
      ? (card.ownership_status || 'original')
      : null,
    mana_cost: manaCostMap[card.card_name] || null,
    type_line: typeLineMap[card.card_name] || null,
    oracle_text: oracleTextMap[card.card_name] || null,
    color_identity: colorIdentityMap[card.card_name] ?? null,
    price_usd: priceMap[card.card_name] ?? null,
    edition_name: card.scryfall_id ? editionMap[card.scryfall_id]?.editionName || null : null,
    rarity: rarityMap[card.card_name] || null,
    synergy_score: synergyMap[card.card_name] ?? null,
  }))

  return Response.json({
    deck: {
      ...deck,
      commander_id: commanderMeta?.id ?? deck.commander_id ?? null,
      salt_score: commanderMeta?.salt_score ?? null,
      edhrec_rank: commanderMeta?.edhrec_rank ?? null,
      edhrec_deck_count: commanderMeta?.edhrec_deck_count ?? null,
    },
    cards: cardsWithStatus,
    brewSessionId: brewSession?.id ?? null,
  })
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuth()
  if (authResult instanceof Response) return authResult

  const { id } = await params
  const deckId = parseInt(id, 10)
  if (isNaN(deckId)) {
    return Response.json({ error: 'Invalid deck ID' }, { status: 400 })
  }

  const supabase = createAdminClient()

  const { data: deck, error: deckErr } = await supabase
    .from('decks')
    .select('id, status')
    .eq('id', deckId)
    .eq('user_id', authResult.id)
    .maybeSingle()

  if (deckErr) {
    return Response.json({ error: deckErr.message }, { status: 500 })
  }
  if (!deck) {
    return Response.json({ error: 'Deck not found' }, { status: 404 })
  }

  const { data, error: deleteErr } = await supabase.rpc('delete_deck_with_release', {
    p_deck_id: deckId,
    p_user_id: authResult.id,
  })

  if (deleteErr) {
    if (deleteErr.message?.includes('deck_not_found')) {
      return Response.json({ error: 'Deck not found' }, { status: 404 })
    }
    return Response.json({ error: `Failed to delete deck: ${deleteErr.message}` }, { status: 500 })
  }

  const result = assertAtomicRpcSuccess(data, 'delete_deck_with_release')
  return Response.json({ success: true, ...result })
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * PATCH /api/decks/[id]
 *
 * Updates deck metadata fields: `build_id` and the commander fields
 * (`commander_id`, `commander_name`, `commander_scryfall_id`). Setting a
 * commander is a single `UPDATE decks` scoped to the authenticated user, used
 * by the post-import commander picker (D-052) and later changes (contract §15.3).
 *
 * A body with `name` renames the deck (contract deck-rename-and-reorder, section 2): trimmed, 1 to 100
 * characters, not used by another deck of this user (ignoring capitals). Errors are `{ error: DeckRenameError }`.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuth()
  if (authResult instanceof Response) return authResult

  const { id } = await params
  const deckId = parseInt(id, 10)
  if (isNaN(deckId)) {
    return Response.json({ error: 'Invalid deck ID' }, { status: 400 })
  }

  let body: PatchDeckCommanderBody
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const supabase = createAdminClient()

  if (body && typeof body === 'object' && 'short_name' in body) {
    const checked = checkShortName((body as { short_name?: unknown }).short_name)
    if ('error' in checked) return Response.json({ error: checked.error }, { status: 400 })
    const { data, error } = await supabase
      .from('decks')
      .update({ short_name: checked.value })
      .eq('id', deckId)
      .eq('user_id', authResult.id)
      .select('name, short_name, commander_name')
      .maybeSingle()
    if (error) return Response.json({ error: 'save_failed' }, { status: 500 })
    if (!data) return Response.json({ error: 'Deck not found' }, { status: 404 })
    return Response.json({ short_name: data.short_name, display: displayShortName(data) })
  }

  if (body && typeof body === 'object' && 'name' in body) {
    return renameDeck(supabase, authResult.id, deckId, (body as { name?: unknown }).name)
  }

  // Verify deck ownership and read the format (needed for commander legality).
  const { data: deck, error: deckErr } = await supabase
    .from('decks')
    .select('id, format')
    .eq('id', deckId)
    .eq('user_id', authResult.id)
    .maybeSingle()

  if (deckErr) {
    return Response.json({ error: deckErr.message }, { status: 500 })
  }
  if (!deck) {
    return Response.json({ error: 'Deck not found' }, { status: 404 })
  }

  const updatePayload: Database['public']['Tables']['decks']['Update'] = {}

  if ('build_id' in body) {
    if (body.build_id !== null) {
      if (typeof body.build_id !== 'string' || !UUID_REGEX.test(body.build_id)) {
        return Response.json({ error: 'Invalid build_id format' }, { status: 400 })
      }
    }
    updatePayload.build_id = body.build_id
  }

  const hasCommanderField =
    'commander_id' in body || 'commander_name' in body || 'commander_scryfall_id' in body

  if (hasCommanderField) {
    if (!getFormatConfig(deck.format).hasCommander) {
      return Response.json(
        { error: 'This format does not have a commander' },
        { status: 400 }
      )
    }

    // commander_id is authoritative when provided.
    if ('commander_id' in body) {
      const commanderId = body.commander_id
      if (commanderId === null) {
        // Clearing the commander clears every commander field.
        updatePayload.commander_id = null
        updatePayload.commander_name = null
        updatePayload.commander_scryfall_id = null
      } else {
        if (typeof commanderId !== 'string' || !UUID_REGEX.test(commanderId)) {
          return Response.json({ error: 'Invalid commander_id format' }, { status: 400 })
        }
        updatePayload.commander_id = commanderId
        updatePayload.commander_name = null
        updatePayload.commander_scryfall_id = null
      }
    } else if (body.commander_name !== undefined && body.commander_name !== null) {
      // Verify the named card can legally be a commander.
      const { data: refCard, error: refErr } = await supabase
        .from('ref_cards')
        .select('name, can_be_commander, color_identity')
        .eq('name', body.commander_name)
        .limit(1)
        .maybeSingle()

      if (refErr) {
        return Response.json({ error: refErr.message }, { status: 500 })
      }
      if (!refCard || refCard.can_be_commander !== true) {
        return Response.json(
          { error: 'That card cannot be a commander' },
          { status: 400 }
        )
      }
      updatePayload.commander_name = body.commander_name
      updatePayload.commander_id = null
      // The deck's colour identity is the union of ALL commanders, so it is worked out after the
      // flags are updated below (a partner already on the deck must keep contributing its colours).
      updatePayload.commander_scryfall_id = body.commander_scryfall_id ?? null
    } else if (body.commander_scryfall_id !== undefined) {
      updatePayload.commander_scryfall_id = body.commander_scryfall_id
    } else {
      // commander_name explicitly null clears the name.
      updatePayload.commander_name = null
    }
  }

  if (Object.keys(updatePayload).length === 0) {
    return Response.json({ error: 'No valid fields to update' }, { status: 400 })
  }

  const { error: updateErr } = await supabase
    .from('decks')
    .update(updatePayload)
    .eq('id', deckId)
    .eq('user_id', authResult.id)

  if (updateErr) {
    return Response.json({ error: updateErr.message }, { status: 500 })
  }

  // The commander is a card on the list: flag that card (and clear the previous one). Best effort,
  // the commander name is already saved; a card not in the list yet simply has no flag until it is added.
  let commanderCard: { markedId: number | null; error?: string } | undefined
  if (hasCommanderField && 'commander_name' in updatePayload) {
    commanderCard = await markCommanderCard(
      supabase as never,
      deckId,
      authResult.id,
      updatePayload.commander_name ?? null
    )
  }

  // Colour identity follows every commander (not just the one chosen here). Best effort.
  if (hasCommanderField) {
    await syncDeckColourIdentity(supabase as never, deckId, authResult.id)
  }

  return Response.json({ success: true, updated: updatePayload, ...(commanderCard ? { commanderCard } : {}) })
}

const RENAME_ERROR_STATUS: Record<DeckRenameError, number> = {
  name_empty: 400,
  name_too_long: 400,
  name_taken: 409,
  not_found: 404,
  save_failed: 500,
}

function renameError(error: DeckRenameError) {
  return Response.json({ error }, { status: RENAME_ERROR_STATUS[error] })
}

/** Rename: writes only decks.name. No History or Recent changes entry for an owner rename. */
async function renameDeck(
  supabase: ReturnType<typeof createAdminClient>,
  userId: string,
  deckId: number,
  rawName: unknown
) {
  const checked = checkDeckName(rawName)
  if (!checked.ok) return renameError(checked.error)

  const { data: decks, error: listErr } = await supabase.from('decks').select('id, name').eq('user_id', userId)
  if (listErr) return renameError('save_failed')
  if (!(decks ?? []).some((d) => d.id === deckId)) return renameError('not_found')
  if (hasNameClash(decks ?? [], deckId, checked.name)) return renameError('name_taken')

  const { error: updateErr } = await supabase
    .from('decks')
    .update({ name: checked.name })
    .eq('id', deckId)
    .eq('user_id', userId)
  if (updateErr) return renameError('save_failed')
  return Response.json({ ok: true, name: checked.name })
}
