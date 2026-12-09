'use client'

import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { createBrowserClient } from '@/lib/supabase'
import {
  clearPersisted,
  clearPersistedCache,
  isPersistableKey,
  markAwaitingFresh,
  markFresh,
  readPersisted,
  writePersisted,
} from '@/lib/persisted-cache'

function pageHydrated(): boolean {
  const root = document.getElementById('main-content') ?? document.body
  const nodes = root.querySelectorAll('*')
  if (nodes.length === 0) return false
  for (const el of Array.from(nodes)) {
    if (!Object.keys(el).some((k) => k.startsWith('__reactFiber$'))) return false
  }
  return true
}

/** Phones only: shows the last-known data on launch, then the normal fetch replaces it. */
export function PersistedCacheBridge() {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (typeof window === 'undefined') return
    const onPhone = window.matchMedia('(max-width: 767px)').matches
    let storage: Storage
    try {
      storage = window.localStorage
    } catch {
      return
    }

    let cancelled = false
    let unsubscribe: (() => void) | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let restoring = false
    const supabase = createBrowserClient()
    const { data: authSub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') clearPersistedCache()
    })

    void supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return
      const userId = data.session?.user?.id
      if (!userId) {
        clearPersistedCache()
        return
      }
      clearPersisted(storage, userId)
      if (!onPhone) return

      const restore = () => {
        if (cancelled) return
        restoring = true
        for (const { key, data: saved } of readPersisted(storage, userId)) {
          if (queryClient.getQueryData(key) !== undefined) continue
          // updatedAt 0 keeps it stale, so opening the page always fetches fresh data.
          queryClient.setQueryData(key, saved, { updatedAt: 0 })
          markAwaitingFresh(key)
      }
      restoring = false
      }
      // Wait until every element of the page has hydrated: restoring earlier would make the
      // first client render differ from the server's and force React to redraw the page.
      let polls = 0
      const poll = () => {
        if (cancelled) return
        if (pageHydrated() || polls++ > 100) restore()
        else setTimeout(poll, 100)
      }
      poll()

      const save = () => {
        const entries = queryClient
          .getQueryCache()
          .getAll()
          .filter((q) => isPersistableKey(q.queryKey) && q.state.status === 'success' && q.state.data !== undefined)
          .map((q) => ({ key: q.queryKey as readonly unknown[], data: q.state.data }))
        writePersisted(storage, userId, entries)
      }
      unsubscribe = queryClient.getQueryCache().subscribe((event) => {
        if (restoring || event.type !== 'updated' || event.action.type !== 'success') return
        if (!isPersistableKey(event.query.queryKey)) return
        // A real fetch answered (setQueryData is "manual"): the screen now shows fresh data.
        if (!event.action.manual) markFresh(event.query.queryKey)
        if (timer) clearTimeout(timer)
        timer = setTimeout(save, 500)
      })
    })

    return () => {
      cancelled = true
      authSub.subscription.unsubscribe()
      unsubscribe?.()
      if (timer) clearTimeout(timer)
    }
  }, [queryClient])

  return null
}
