'use client'

import { useCallback, useSyncExternalStore } from 'react'

/** Remembers the deck Cards view "Roll up basics" switch ('true' = one row per basic land name). */
export const ROLL_UP_BASICS_KEY = 'oracle:deck:rollUpBasics'

const listeners = new Set<() => void>()

function read(): boolean {
  try {
    return localStorage.getItem(ROLL_UP_BASICS_KEY) === 'true'
  } catch {
    return false
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  window.addEventListener('storage', cb)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', cb)
  }
}

/** The remembered Roll up basics choice (off until turned on), shared by every deck. */
export function useRollUpBasics(): [boolean, (next: boolean) => void] {
  const value = useSyncExternalStore(subscribe, read, () => false)
  const set = useCallback((next: boolean) => {
    try {
      localStorage.setItem(ROLL_UP_BASICS_KEY, String(next))
    } catch {
      // storage unavailable — the switch still works for this page view
    }
    listeners.forEach((l) => l())
  }, [])
  return [value, set]
}
