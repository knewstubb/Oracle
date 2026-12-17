/**
 * GET /api/decks/[id]/card-actions/[cardName]
 *
 * Returns contextual action data for a specific card in a deck.
 * Called on-demand when a status chip popover opens.
 *
 * Returns:
 * - For Open slots: available copies with set/condition/location
 * - For Claimed slots: which deck(s) hold copies
 * - For all: valid decks for reassignment (filtered by color identity)
 */
import { parseColourLetters } from '@/lib/command-zone'
import { NextRequest } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase'
import { fetchEnrichedSupply } from '@/lib/allocation-candidates'
import { resolveOracleIdFromCardName } from '@/lib/identity-resolver'
import type { CardSlotStatus } from '@/lib/card-status'

export interface CardActionContext {
  status: CardSlotStatus
  cardName: string
  /** The user_cards.id for this card (used by Add Proxy when it already exists) */
  cardDefinitionId: number | null
  /** Canonical oracle_id for the card, available even when the user does not own it yet */
  oracleId: string | null
  /** For Open: available (free) copies */
  availableCopies: Array<{
    physicalCopyId: number
    scryfallPrintingId: string | null
    setName: string
    condition: string | null
    storageLocationName: string | null
    isProxy: boolean
    isFoil: boolean
    setCode: string | null
    collectorNumber: string | null
  }>
  /** For Claimed: decks currently holding copies */
  holders: Array<{
    deckId: number
    deckName: string
    physicalCopyId: number
    scryfallPrintingId: string | null
    condition: string | null
    isProxy: boolean
    setCode: string | null
    editionName: string | null
    collectorNumber: string | null
  }>
  /** Valid decks this card could be assigned to (color identity filter) */
  validDecks: Array<{
    deckId: number
    deckName: string
  }>
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; cardName: string }> }
) {
  const authResult = await requireAuth()
  if (authResult instanceof Response) return authResult
  const userId = authResult.id

  const { id, cardName: rawCardName } = await params
  const deckId = parseInt(id, 10)
  const cardName = decodeURIComponent(rawCardName)

  if (isNaN(deckId)) {
    return Response.json({ error: 'Invalid deck ID' }, { status: 400 })
  }

  const supabase = createAdminClient()

  try {
    // Fetch enriched supply for this card (all copies with assignment status)
    const supply = await fetchEnrichedSupply(cardName, userId)

    // Separate into free (available) and assigned (holders)
    const availableCopies: CardActionContext['availableCopies'] = []
    const holders: CardActionContext['holders'] = []

    for (const entry of supply) {
      if (!entry.assignedTo) {
        // Free copy
        availableCopies.push({
          physicalCopyId: entry.physicalCopyId,
          scryfallPrintingId: entry.printingId,
          setName: entry.locationName ?? 'Unknown',
          condition: entry.condition,
          storageLocationName: entry.locationName,
          isProxy: entry.isProxy,
          isFoil: entry.finish === 'foil' || entry.finish === 'etched',
          setCode: null,
          collectorNumber: null,
        })
      } else if (entry.assignedTo.deckId !== deckId) {
        // Held by another deck (not the current one)
        holders.push({
          deckId: entry.assignedTo.deckId,
          deckName: entry.assignedTo.deckName,
          physicalCopyId: entry.physicalCopyId,
          scryfallPrintingId: entry.printingId,
          condition: entry.condition,
          isProxy: entry.isProxy,
          setCode: null,
          editionName: null,
          collectorNumber: null,
        })
      }
    }

    // Resolve set code, set name and collector number for every listed copy
    const printingIds = [...availableCopies, ...holders]
      .map(c => c.scryfallPrintingId)
      .filter((id): id is string => id !== null)

    if (printingIds.length > 0) {
      const { data: printingRows } = await supabase
        .from('ref_printings')
        .select('scryfall_id, set_code, set_name, collector_number')
        .in('scryfall_id', printingIds)

      if (printingRows) {
        const printingMap = new Map(printingRows.map((r) => [r.scryfall_id, r]))
        for (const copy of availableCopies) {
          const info = copy.scryfallPrintingId ? printingMap.get(copy.scryfallPrintingId) : undefined
          if (info) {
            copy.setCode = info.set_code
            copy.collectorNumber = info.collector_number
          }
        }
        for (const holder of holders) {
          const info = holder.scryfallPrintingId ? printingMap.get(holder.scryfallPrintingId) : undefined
          if (info) {
            holder.setCode = info.set_code
            holder.editionName = info.set_name
            holder.collectorNumber = info.collector_number
          }
        }
      }
    }

    // Get the card's identity and color identity for valid-deck filtering.
    // If the user already owns the card, use user_cards; otherwise fall back
    // to ref_printings so unowned cards can still show a working "Add proxy".
    const { data: cardDef } = await supabase
      .from('user_cards')
      .select('id, oracle_id, color_identity')
      .eq('card_name', cardName)
      .eq('user_id', userId)
      .maybeSingle()

    let oracleId = cardDef?.oracle_id ?? null

    let cardCI: string[] = []
    if (cardDef?.color_identity) {
      cardCI = cardDef.color_identity.split(',').map((c: string) => c.trim()).filter(Boolean)
    } else if (!cardDef && oracleId === null) {
      // Unowned card: look up canonical identity from Scryfall reference data.
      oracleId = await resolveOracleIdFromCardName(cardName)
      if (oracleId) {
        const { data: printingRow } = await supabase
          .from('ref_printings')
          .select('color_identity')
          .eq('oracle_id', oracleId)
          .limit(1)
          .maybeSingle()
        cardCI = (printingRow?.color_identity ?? []).map((c: string) => c.trim()).filter(Boolean)
      }
    }

    // Fetch all decks for valid-deck list (all decks claim equally now)
    const { data: allDecks } = await supabase
      .from('decks')
      .select('id, name, colour_identity')
      .eq('user_id', userId)
      .neq('id', deckId) // Exclude the current deck

    // Filter to decks whose commander CI is a superset of the card's CI
    const validDecks: CardActionContext['validDecks'] = (allDecks ?? [])
      .filter((deck) => {
        if (cardCI.length === 0) return true // Colorless cards go anywhere
        // Stored as "WBR" (or "W,B,R" on older decks): parseColourLetters reads both.
        const deckCI = parseColourLetters(deck.colour_identity)
        // Deck CI (all commanders together) must contain every color in card CI
        return cardCI.every((color: string) => deckCI.has(color))
      })
      .map((deck) => ({
        deckId: deck.id,
        deckName: deck.name,
      }))

    // Determine current status for context
    let status: CardSlotStatus = 'unowned'
    if (availableCopies.length > 0) {
      status = 'available'
    } else if (holders.length > 0) {
      status = 'claimed'
    }
    // If this card's slot is already resolved (original/proxy), the caller knows that
    // from the card-statuses response — this endpoint is primarily for unresolved slots

    const response: CardActionContext = {
      status,
      cardName,
      cardDefinitionId: cardDef?.id ?? null,
      oracleId,
      availableCopies,
      holders,
      validDecks,
    }

    return Response.json(response)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return Response.json({ error: message }, { status: 500 })
  }
}
