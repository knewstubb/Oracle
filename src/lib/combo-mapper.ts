import type { SpellbookAnswer, SpellbookCard, SpellbookVariant } from './spellbook-client'

import type { ComboCardRef, SavedCombo } from '../../docs/oracle/contracts/combos-and-edhrec-scores.types'

export interface MappedCombos {
  inDeck: SavedCombo[]
  oneAway: SavedCombo[]
  /** Totals before the cap. */
  inDeckTotal: number
  oneAwayTotal: number
}

export const SAVED_PER_SECTION_MAX = 200
const RESULT_MAX_CHARS = 300

function cardRef(card: SpellbookCard): ComboCardRef {
  const [front, ...rest] = card.name.split(' // ')
  const back = rest.join(' // ')
  return back ? { oracleId: card.oracleId, name: front, backName: back } : { oracleId: card.oracleId, name: card.name }
}

function mapVariant(v: SpellbookVariant, deckOracleIds: ReadonlySet<string>, oneAway: boolean): SavedCombo | null {
  const refs = v.uses.map((u) => cardRef(u.card))
  const have = refs.filter((r) => deckOracleIds.has(r.oracleId))
  const lacking = refs.filter((r) => !deckOracleIds.has(r.oracleId))
  if (oneAway ? lacking.length !== 1 : lacking.length !== 0) return null
  const produces = [...new Set(v.produces.map((p) => p.feature.name))]
  const combo: SavedCombo = {
    variantId: v.id,
    result: produces.join(' and ').slice(0, RESULT_MAX_CHARS),
    produces,
    popularity: typeof v.popularity === 'number' ? v.popularity : null,
    bracketTag: typeof v.bracketTag === 'string' ? v.bracketTag : null,
    cardCount: refs.length,
    cards: have,
  }
  if (oneAway) combo.missing = lacking[0]
  return combo
}

/** Most popular first, ties by variant id. A missing popularity sorts last. Spellbook's own order is not trusted. */
function byPopularity(a: SavedCombo, b: SavedCombo): number {
  const pa = a.popularity ?? -Infinity
  const pb = b.popularity ?? -Infinity
  if (pa !== pb) return pb - pa
  return a.variantId < b.variantId ? -1 : a.variantId > b.variantId ? 1 : 0
}

function section(variants: SpellbookVariant[], deck: ReadonlySet<string>, oneAway: boolean) {
  const all = variants.map((v) => mapVariant(v, deck, oneAway)).filter((c): c is SavedCombo => c !== null).sort(byPopularity)
  return { total: all.length, items: all.slice(0, SAVED_PER_SECTION_MAX) }
}

/** Spellbook answer to the saved lists. `deckOracleIds` = the main-list and commander oracle_ids that were sent. */
export function mapSpellbookAnswer(answer: SpellbookAnswer, deckOracleIds: ReadonlySet<string>): MappedCombos {
  const inDeck = section(answer.included, deckOracleIds, false)
  const oneAway = section(answer.almostIncluded, deckOracleIds, true)
  return { inDeck: inDeck.items, oneAway: oneAway.items, inDeckTotal: inDeck.total, oneAwayTotal: oneAway.total }
}
