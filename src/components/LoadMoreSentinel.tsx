'use client'

import { useEffect, useRef } from 'react'
import { Loader2 } from 'lucide-react'

/** Nearest ancestor that scrolls; the observer must watch it, not the page, to fire before the bottom. */
function scrollParent(el: HTMLElement | null): HTMLElement | null {
  for (let p = el?.parentElement ?? null; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY
    if (o === 'auto' || o === 'scroll') return p
  }
  return null
}

/**
 * Sits under a list. When it scrolls near the viewport it calls `onLoadMore` (once per batch), shows
 * "Loading more…" while the next batch is on its way and "End of list" once everything is loaded.
 */
export function LoadMoreSentinel({
  hasMore,
  loading,
  onLoadMore,
  endLabel = 'End of list',
}: {
  hasMore: boolean
  loading: boolean
  onLoadMore: () => void
  endLabel?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const onLoadMoreRef = useRef(onLoadMore)
  useEffect(() => { onLoadMoreRef.current = onLoadMore })
  const canObserve = typeof IntersectionObserver !== 'undefined'

  useEffect(() => {
    if (!hasMore || loading || !canObserve || !ref.current) return
    const observer = new IntersectionObserver(
      (entries) => { if (entries.some((e) => e.isIntersecting)) onLoadMoreRef.current() },
      { root: scrollParent(ref.current), rootMargin: '0px 0px 600px 0px' },
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [hasMore, loading, canObserve])

  return (
    <div ref={ref} data-testid="load-more-sentinel" className="flex min-h-10 items-center justify-center gap-2 py-3 text-[length:var(--fs-xs)] text-muted-foreground" role="status">
      {hasMore ? (
        loading ? (
          <><Loader2 className="size-3.5 animate-spin" aria-hidden="true" />Loading more…</>
        ) : !canObserve ? (
          <button type="button" className="underline" onClick={onLoadMore}>Load more</button>
        ) : null
      ) : (
        endLabel
      )}
    </div>
  )
}
