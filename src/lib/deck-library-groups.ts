/**
 * Groups on the Decks page rail: fixed presets (All, Playable, Assembling, Brewing) and the user's folders.
 * A deck's preset is its automatic status (see deck-readiness.ts); a folder is the deck's folder_id.
 */

export type DeckPreset = 'all' | 'playable' | 'assembling' | 'brewing'
export type DeckGroup = DeckPreset | `folder:${number}`

export const DECK_PRESETS: { key: DeckPreset; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'playable', label: 'Playable' },
  { key: 'assembling', label: 'Assembling' },
  { key: 'brewing', label: 'Brewing' },
]

export const DECK_GROUP_STORAGE_KEY = 'oracle:decks:group'

interface GroupableDeck {
  status: DeckPreset
  folder_id?: number | null
}

export function folderGroup(id: number): DeckGroup {
  return `folder:${id}`
}

export function folderIdOf(group: DeckGroup): number | null {
  return group.startsWith('folder:') ? Number(group.slice(7)) : null
}

export function deckInGroup(deck: GroupableDeck, group: DeckGroup): boolean {
  if (group === 'all') return true
  const folderId = folderIdOf(group)
  return folderId !== null ? deck.folder_id === folderId : deck.status === group
}

export function presetCounts(decks: readonly GroupableDeck[]): Record<DeckPreset, number> {
  const counts: Record<DeckPreset, number> = { all: decks.length, playable: 0, assembling: 0, brewing: 0 }
  for (const d of decks) counts[d.status]++
  return counts
}

export function folderCounts(decks: readonly GroupableDeck[]): Map<number, number> {
  const counts = new Map<number, number>()
  for (const d of decks) {
    if (d.folder_id) counts.set(d.folder_id, (counts.get(d.folder_id) ?? 0) + 1)
  }
  return counts
}

/** Turns a saved value into a group that still exists; anything else (or a deleted folder) falls back to All. */
export function parseSavedGroup(value: string | null, folderIds: readonly number[]): DeckGroup {
  if (value === 'playable' || value === 'assembling' || value === 'brewing') return value
  const m = /^folder:(\d+)$/.exec(value ?? '')
  if (m && folderIds.includes(Number(m[1]))) return value as DeckGroup
  return 'all'
}
