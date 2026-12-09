import { describe, it, expect, beforeEach } from 'vitest'
import {
  clearPersisted, clearPersistedCache, isAwaitingFresh, isPersistableKey, markAwaitingFresh, markFresh,
  readPersisted, writePersisted,
} from './persisted-cache'

describe('persisted cache', () => {
  beforeEach(() => localStorage.clear())

  it('only saves the deck list, deck details and collection value', () => {
    expect(isPersistableKey(['decks'])).toBe(true)
    expect(isPersistableKey(['decks', 'details'])).toBe(true)
    expect(isPersistableKey(['collection-value'])).toBe(true)
    expect(isPersistableKey(['decks', 12])).toBe(false)
    expect(isPersistableKey(['picklist', 1])).toBe(false)
  })

  it('keeps each user separate and wipes on sign-out', () => {
    writePersisted(localStorage, 'a', [{ key: ['decks'], data: 1 }])
    writePersisted(localStorage, 'b', [{ key: ['decks'], data: 2 }])
    expect(readPersisted(localStorage, 'a')[0].data).toBe(1)
    clearPersisted(localStorage, 'a')
    expect(readPersisted(localStorage, 'b')).toEqual([])
    clearPersistedCache()
    expect(readPersisted(localStorage, 'a')).toEqual([])
  })

  it('ignores copies older than 14 days', () => {
    writePersisted(localStorage, 'a', [{ key: ['decks'], data: 1 }], 0)
    expect(readPersisted(localStorage, 'a', 15 * 24 * 3600 * 1000)).toEqual([])
  })

  it('tracks awaiting-fresh marks and clears them on sign-out', () => {
    markAwaitingFresh(['decks'])
    expect(isAwaitingFresh(['decks'])).toBe(true)
    markFresh(['decks'])
    expect(isAwaitingFresh(['decks'])).toBe(false)
    markAwaitingFresh(['decks'])
    clearPersistedCache()
    expect(isAwaitingFresh(['decks'])).toBe(false)
  })
})
