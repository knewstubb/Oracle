// Builds what the Combos tab (and, in slice 1c, the Claude tools) show: the saved combo list plus facts read fresh now.
// Saved: the combos, their order and the date. Fresh every time: which cards are in the deck and as what, whether each
// missing card is on the Maybeboard, and whether the user owns it. Nothing about ownership is ever saved.
import type { LookupClient } from '../owned-copy-lookup'
import type {
  ComboCardRef,
  ComboCardView,
  ComboStaleReason,
  DeckCombosView,
  InDeckComboView,
  OneAwayComboView,
  OwnershipInfo,
  SavedCombo,
  SavedComboCheck,
} from '../../../docs/oracle/contracts/combos-and-edhrec-scores.types'
import type { DeckSnapshot } from './deck-snapshot'
import { readOwnership } from './ownership'
export interface BuildViewInput {
  client: LookupClient
  userId: string
  snapshot: DeckSnapshot
  saved: SavedComboCheck | null
  /** Set by the check logic when a re-check failed or was held back. Otherwise the fingerprint decides fresh or stale. */
  staleReason?: ComboStaleReason | null
}
function byPopularity(a: { popularity: number | null; variantId: string }, b: { popularity: number | null; variantId: string }): number {
  const pa = a.popularity ?? -Infinity
  const pb = b.popularity ?? -Infinity
  if (pa !== pb) return pb - pa
  return a.variantId < b.variantId ? -1 : a.variantId > b.variantId ? 1 : 0
}
export async function buildDeckCombosView({ client, userId, snapshot, saved, staleReason }: BuildViewInput): Promise<DeckCombosView> {
  const base = { deckId: snapshot.deckId, deckName: snapshot.deckName, credit: 'Combos from Commander Spellbook' as const }
  if (!saved) {
    return {
      ...base,
      status: 'none',
      staleReason: null,
      checkedAt: null,
      savedListCut: false,
      inDeck: { total: 0, items: [] },
      oneAway: { total: 0, items: [] },
      ownershipUnavailable: false,
    }
  }
  // Sort each saved combo by what the deck holds NOW. After "Add to deck" a one-away combo is complete and moves to
  // the other list at once; after Undo it moves back. Spellbook is not asked for this.
  const complete: { combo: SavedCombo; cards: ComboCardView[] }[] = []
  const oneAway: { combo: SavedCombo; cards: ComboCardView[]; missing: ComboCardRef }[] = []
  for (const combo of [...saved.inDeck, ...saved.oneAway]) {
    const all: ComboCardRef[] = combo.missing ? [...combo.cards, combo.missing] : combo.cards
    const have = all.filter((c) => snapshot.inDeck.has(c.oracleId))
    const lacking = all.filter((c) => !snapshot.inDeck.has(c.oracleId))
    const cards: ComboCardView[] = have.map((c) => ({ ...c, status: snapshot.inDeck.get(c.oracleId)! }))
    if (lacking.length === 0) complete.push({ combo, cards })
    else if (lacking.length === 1) oneAway.push({ combo, cards, missing: lacking[0] })
  }
  complete.sort((a, b) => byPopularity(a.combo, b.combo))
  oneAway.sort((a, b) => byPopularity(a.combo, b.combo))
  let owned = new Map<string, OwnershipInfo>()
  let ownershipUnavailable = false
  try {
    owned = await readOwnership(client, userId, snapshot.deckId, oneAway.map((o) => o.missing.oracleId))
  } catch {
    ownershipUnavailable = true // shown as "Couldn't check ownership", never as Unowned (D-030)
  }
  const head = (c: SavedCombo) => ({ variantId: c.variantId, result: c.result, produces: c.produces, popularity: c.popularity, bracketTag: c.bracketTag, cardCount: c.cardCount })
  const inDeckItems: InDeckComboView[] = complete.map(({ combo, cards }) => ({ ...head(combo), cards }))
  const oneAwayItems: OneAwayComboView[] = oneAway.map(({ combo, cards, missing }) => {
    const info: OwnershipInfo = ownershipUnavailable ? { ownership: 'unknown' } : owned.get(missing.oracleId) ?? { ownership: 'unknown' }
    const maybeboardCardId = snapshot.maybeboard.get(missing.oracleId)
    return {
      ...head(combo),
      cards,
      missing: { ...missing, ...info, onMaybeboard: maybeboardCardId !== undefined, ...(maybeboardCardId !== undefined ? { maybeboardCardId } : {}) },
    }
  })
  const cutIn = Math.max(0, saved.inDeckTotal - saved.inDeck.length)
  const cutOne = Math.max(0, saved.oneAwayTotal - saved.oneAway.length)
  const unchanged = snapshot.fingerprint !== null && snapshot.fingerprint === saved.deckFingerprint
  const reason: ComboStaleReason | null = staleReason ?? (unchanged ? null : 'deck_changed')
  return {
    ...base,
    status: reason ? 'stale' : 'fresh',
    staleReason: reason,
    checkedAt: saved.checkedAt,
    savedListCut: cutIn > 0 || cutOne > 0,
    inDeck: { total: inDeckItems.length + cutIn, items: inDeckItems },
    oneAway: { total: oneAwayItems.length + cutOne, items: oneAwayItems },
    ownershipUnavailable,
  }
}
