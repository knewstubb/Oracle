import { describe, it, expect } from 'vitest'
import { deckInGroup, folderCounts, parseSavedGroup, presetCounts } from './deck-library-groups'

const decks = [
  { status: 'playable' as const, folder_id: 7 },
  { status: 'playable' as const, folder_id: null },
  { status: 'brewing' as const, folder_id: 7 },
]

describe('deck library groups', () => {
  it('counts presets and folders', () => {
    expect(presetCounts(decks)).toEqual({ all: 3, playable: 2, assembling: 0, brewing: 1 })
    expect(folderCounts(decks).get(7)).toBe(2)
  })
  it('matches a deck by status or folder', () => {
    expect(deckInGroup(decks[0], 'all')).toBe(true)
    expect(deckInGroup(decks[0], 'brewing')).toBe(false)
    expect(deckInGroup(decks[2], 'folder:7')).toBe(true)
    expect(deckInGroup(decks[1], 'folder:7')).toBe(false)
  })
  it('restores a saved group only if it still exists', () => {
    expect(parseSavedGroup('assembling', [])).toBe('assembling')
    expect(parseSavedGroup('folder:7', [7])).toBe('folder:7')
    expect(parseSavedGroup('folder:7', [])).toBe('all')
    expect(parseSavedGroup('junk', [7])).toBe('all')
    expect(parseSavedGroup(null, [])).toBe('all')
  })
})
