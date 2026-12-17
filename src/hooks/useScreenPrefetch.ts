'use client'

import { useCallback, useContext, useEffect, useRef } from 'react'
import { QueryClientContext } from '@tanstack/react-query'

const loadPrefetch = () => import('@/lib/screen-prefetch')

let warmStarted = false

/** Test hook: allow the once-per-app-load warm-up to run again. */
export function resetScreenWarmupForTests() {
  warmStarted = false
}

const WARM_START_DELAY_MS = 1500
const WARM_POLL_MS = 500
const WARM_MAX_WAIT_MS = 10_000

/**
 * Starts loading a main screen's data when the user shows intent to open it (hover, focus or
 * press on its nav link), and once per app load warms the other main screens in the background
 * after the current screen has finished loading. Returns the intent handler.
 */
export function useScreenPrefetch(pathname: string): (href: string) => void {
  const qc = useContext(QueryClientContext)
  const pathRef = useRef(pathname)
  useEffect(() => {
    pathRef.current = pathname
  }, [pathname])

  useEffect(() => {
    if (!qc || warmStarted) return
    // Cancels only until warming starts; once started it carries on across navigation.
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const nav = typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } })
    void loadPrefetch().then(({ shouldWarmScreens, warmOtherScreens }) => {
      if (cancelled || warmStarted) return
      if (!shouldWarmScreens(pathname, nav, document.visibilityState === 'hidden')) return
      warmStarted = true
      const started = Date.now()
      const run = () => {
        void warmOtherScreens(qc, pathRef.current)
      }
      // Wait for the current screen's own requests to finish so warming never slows it down.
      const waitForIdle = () => {
        if (qc.isFetching() > 0 && Date.now() - started < WARM_MAX_WAIT_MS) {
          timer = setTimeout(waitForIdle, WARM_POLL_MS)
          return
        }
        if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(run, { timeout: 2000 })
        else run()
      }
      timer = setTimeout(waitForIdle, WARM_START_DELAY_MS)
    })
    return () => {
      if (warmStarted) return
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [qc, pathname])

  return useCallback(
    (href: string) => {
      if (!qc) return
      void loadPrefetch().then(({ prefetchScreen }) => prefetchScreen(qc, href))
    },
    [qc]
  )
}
