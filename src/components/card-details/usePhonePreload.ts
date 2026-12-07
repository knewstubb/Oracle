'use client'
import { useEffect } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { deckCollectionOptions, deckOverviewOptions, deckRulingsOptions } from './useCardDetailsData'
import { getScryfallNormalUrl } from '@/components/CardImage'

const DETAILS_CONCURRENCY = 2
const NEAR_DETAILS = 3
const NEAR_IMAGES = 4
const IDLE_IMAGE_GAP_MS = 120

/** Card ids nearest to `index` first (index, then alternating forwards and back). */
export function nearestFirst(order: number[], index: number): number[] {
  return [...order.keys()].sort((a, b) => Math.abs(a - index) - Math.abs(b - index) || a - b).map((i) => order[i])
}

/** Runs `tasks` with at most `limit` in flight; stops starting new ones once `cancelled()` is true. */
export async function runLimited(tasks: Array<() => Promise<unknown>>, limit: number, cancelled: () => boolean) {
  let next = 0
  const worker = async () => {
    while (!cancelled() && next < tasks.length) {
      const task = tasks[next++]
      try { await task() } catch { /* a failed warm-up just means that card loads when opened */ }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker))
}

const warmedImages = new Set<string>()
function warmImage(scryfallId: string) {
  if (warmedImages.has(scryfallId) || typeof Image === 'undefined') return
  warmedImages.add(scryfallId)
  const img = new Image()
  img.decoding = 'async'
  img.src = getScryfallNormalUrl(scryfallId, 'front')
}

async function warmDetails(qc: QueryClient, deckId: number, cardId: number, full: boolean) {
  const overview = await qc.fetchQuery(deckOverviewOptions(deckId, cardId))
  if (!full || !overview.oracleId) return
  await Promise.all([
    qc.prefetchQuery(deckCollectionOptions(deckId, cardId, overview.oracleId)),
    qc.prefetchQuery(deckRulingsOptions(deckId, cardId, overview.oracleId)),
  ])
}

/**
 * Background warm-up for the phone overlay so swiping never waits: every card's Overview is fetched
 * (two at a time, nearest first), the nearest few also get printings/copies/rulings, and card images
 * are fetched ahead (nearest at once, the rest one at a time). Nothing is held beyond the query cache
 * and the browser's own image cache.
 */
export function usePhonePreload(deckId: number, order: number[], index: number, sidFor: (cardId: number) => string | null | undefined) {
  const qc = useQueryClient()
  useEffect(() => {
    let stop = false
    const ranked = nearestFirst(order, index)
    const near = new Set(ranked.slice(0, NEAR_DETAILS * 2 + 1))
    void runLimited(ranked.map((id) => () => warmDetails(qc, deckId, id, near.has(id))), DETAILS_CONCURRENCY, () => stop)

    const sids = ranked.map(sidFor)
    sids.slice(0, NEAR_IMAGES * 2 + 1).forEach((s) => { if (s) warmImage(s) })
    const rest = sids.slice(NEAR_IMAGES * 2 + 1)
    let i = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const step = () => {
      if (stop) return
      while (i < rest.length && !rest[i]) i++
      if (i >= rest.length) return
      warmImage(rest[i++]!)
      timer = setTimeout(step, IDLE_IMAGE_GAP_MS)
    }
    timer = setTimeout(step, 500)
    return () => { stop = true; clearTimeout(timer) }
  }, [qc, deckId, order, index]) // eslint-disable-line react-hooks/exhaustive-deps
}
