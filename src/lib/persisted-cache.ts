/**
 * Phone launch cache: a copy of the deck list, deck details and collection value, kept on the
 * device so the next launch can show the last-known data at once while fresh data loads.
 * Rules: stored per signed-in user, wiped on sign-out, and anything restored from it is marked
 * "awaiting fresh data" until a real fetch answers, so edits never rest on the stale copy.
 */
import { useSyncExternalStore } from 'react'

const PREFIX = 'oracle-cache:v1:'
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000

type QueryKey = readonly unknown[]

export function isPersistableKey(key: QueryKey): boolean {
  if (key[0] === 'collection-value') return key.length === 1
  if (key[0] !== 'decks') return false
  return key.length === 1 || (key.length === 2 && key[1] === 'details')
}

export function cacheStorageKey(userId: string): string {
  return `${PREFIX}${userId}`
}

interface StoredCache {
  savedAt: number
  entries: Array<{ key: QueryKey; data: unknown }>
}

export function readPersisted(storage: Storage, userId: string, now = Date.now()): StoredCache['entries'] {
  try {
    const raw = storage.getItem(cacheStorageKey(userId))
    if (!raw) return []
    const parsed = JSON.parse(raw) as StoredCache
    if (!parsed || typeof parsed.savedAt !== 'number' || now - parsed.savedAt > MAX_AGE_MS) return []
    return parsed.entries.filter((e) => Array.isArray(e.key) && isPersistableKey(e.key))
  } catch {
    return []
  }
}

export function writePersisted(storage: Storage, userId: string, entries: StoredCache['entries'], now = Date.now()): void {
  try {
    storage.setItem(cacheStorageKey(userId), JSON.stringify({ savedAt: now, entries }))
  } catch {
    // Storage full or blocked: the cache is optional.
  }
}

/** Removes every saved copy, or every copy except `keepUserId`'s. */
export function clearPersisted(storage: Storage, keepUserId?: string): void {
  const keep = keepUserId ? cacheStorageKey(keepUserId) : null
  for (let i = storage.length - 1; i >= 0; i--) {
    const k = storage.key(i)
    if (k && k.startsWith(PREFIX) && k !== keep) storage.removeItem(k)
  }
}

/** Wipes the device copy and forgets any "awaiting fresh data" marks. Call on sign-out. */
export function clearPersistedCache(): void {
  try {
    clearPersisted(window.localStorage)
  } catch {
    // Storage blocked: nothing was saved.
  }
  awaiting.clear()
  emit()
}

const awaiting = new Set<string>()
const listeners = new Set<() => void>()
let version = 0

function emit() {
  version++
  listeners.forEach((l) => l())
}

const keyId = (key: QueryKey) => JSON.stringify(key)

export function markAwaitingFresh(key: QueryKey): void {
  awaiting.add(keyId(key))
  emit()
}

export function markFresh(key: QueryKey): void {
  if (awaiting.delete(keyId(key))) emit()
}

export function isAwaitingFresh(key: QueryKey): boolean {
  return awaiting.has(keyId(key))
}

/** True while the deck list on screen is still the saved copy; edits must wait until it is false. */
export function useAwaitingFreshData(): boolean {
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => version,
    () => 0,
  )
  return awaiting.size > 0
}
