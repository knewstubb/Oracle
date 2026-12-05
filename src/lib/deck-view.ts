/** The deck page shows its cards, or one of its other pages, picked by the ?view= part of the address. */
export type DeckView = 'cards' | 'picklist' | 'combos' | 'analysis'

const VIEWS: readonly DeckView[] = ['cards', 'picklist', 'combos', 'analysis']

export const VIEW_TITLES: Record<DeckView, string> = {
  cards: 'Cards',
  picklist: 'Picklist',
  combos: 'Combos',
  analysis: 'Analysis',
}

/** Anything unknown (or missing) is the Cards view. */
export function deckView(raw: string | null | undefined): DeckView {
  return VIEWS.includes(raw as DeckView) ? (raw as DeckView) : 'cards'
}

export function deckViewHref(deckId: number | string, view: DeckView): string {
  return view === 'cards' ? `/decks/${deckId}` : `/decks/${deckId}?view=${view}`
}

/** The parts of the Picklist answer the rail needs. */
export interface PicklistCountsInput {
  progress: { resolved: number; total: number }
  groups?: { available: number; needsMoving: number; unowned: number; inHand?: number; missing?: number }
}

/**
 * Cards waiting to be picked: owned copies to take from storage or another deck, plus ones already in your hand but not
 * yet sleeved. Cards you don't own are left out (they need buying, not picking). Without the groups breakdown, every
 * unresolved card counts.
 */
export function cardsToPick(p: PicklistCountsInput | undefined): number {
  if (!p) return 0
  if (p.groups) return (p.groups.available ?? 0) + (p.groups.needsMoving ?? 0) + (p.groups.inHand ?? 0)
  if (!p.progress) return 0
  return Math.max(0, (p.progress.total ?? 0) - (p.progress.resolved ?? 0))
}

/** Combo counts by how many cards the combo needs, for the rail. */
export interface ComboSizeRow {
  /** Cards in the combo: 1, 2, 3, or 4 meaning "4 or more". */
  size: number
  inDeck: number
  oneAway: number
}

export function comboSizeRows(inDeck: Array<{ cardCount: number }>, oneAway: Array<{ cardCount: number }>): ComboSizeRow[] {
  const bucket = (n: number) => Math.min(4, Math.max(1, n))
  const rows = new Map<number, ComboSizeRow>()
  const row = (n: number) => {
    const size = bucket(n)
    if (!rows.has(size)) rows.set(size, { size, inDeck: 0, oneAway: 0 })
    return rows.get(size)!
  }
  for (const c of inDeck) row(c.cardCount).inDeck++
  for (const c of oneAway) row(c.cardCount).oneAway++
  return [...rows.values()].sort((a, b) => a.size - b.size)
}
