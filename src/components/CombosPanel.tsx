'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { createDeckInvalidators } from '@/hooks/useDeckQueryKeys'
import type { CheckDeckCombosResponse, DeckCombosView, OneAwayComboView } from '../../docs/oracle/contracts/combos-and-edhrec-scores.types'
import { ComboCard } from './combos/ComboCard'
import { ComboCardRow } from './combos/ComboCardRow'
import { ComboSection } from './combos/ComboSection'
import { CombosErrorBlock } from './combos/CombosErrorBlock'
import { CombosSkeleton } from './combos/CombosSkeleton'
import { CombosTopBar, type CombosBarStatus } from './combos/CombosTopBar'
import { MissingCardRow } from './combos/MissingCardRow'
import { checkedLabel, displayName } from './combos/names'
// Combos tab (spec docs/oracle/specs/combos-tab.md). The saved list comes from GET /api/decks/[id]/combos (never asks
// Spellbook). A check (POST .../check) runs on the first open, when the deck's cards changed since the last check, and
// when the owner presses Check again. A failed check keeps the saved list and says so; it never shows "No combos" (D-030).
interface CombosPanelProps {
  deckId: number
}
/** First check gives up after 20 seconds (D-030). */
export const CHECK_HARD_STOP_MS = 20_000
type CheckKind = 'first' | 'update' | 'manual'
interface CheckFailure {
  code: string
  /** Quiet = an automatic re-check that was held back (cooldown). Not shown as Out of date. */
  quiet: boolean
}
const TOAST_MS = 10_000
export const combosKey = (deckId: number) => ['decks', deckId, 'combos'] as const
/** The saved combo list (never asks Spellbook). Shared by this panel and the rail's Combos section. */
export const combosQueryOptions = (deckId: number) => ({
  queryKey: combosKey(deckId),
  queryFn: async (): Promise<DeckCombosView> => {
    const r = await fetch(`/api/decks/${deckId}/combos`)
    const body = await r.json().catch(() => null)
    if (!r.ok || !body?.ok) throw new Error('Failed to load combos')
    return body.combos as DeckCombosView
  },
  staleTime: 30_000,
})
export function CombosPanel({ deckId }: CombosPanelProps) {
  const queryClient = useQueryClient()
  const key = combosKey(deckId)
  const { data, isPending, isError, refetch } = useQuery<DeckCombosView>(combosQueryOptions(deckId))
  const [checking, setChecking] = useState<CheckKind | null>(null)
  const [failure, setFailure] = useState<CheckFailure | null>(null)
  const [adding, setAdding] = useState<string | null>(null)
  const autoTried = useRef(false)
  const running = useRef(false)
  const check = useCallback(
    async (kind: CheckKind, force: boolean) => {
      if (running.current) return
      running.current = true
      setChecking(kind)
      const ctl = new AbortController()
      const timer = setTimeout(() => ctl.abort(), CHECK_HARD_STOP_MS)
      try {
        const r = await fetch(`/api/decks/${deckId}/combos/check`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ force }),
          signal: ctl.signal,
        })
        const body = (await r.json().catch(() => null)) as CheckDeckCombosResponse | null
        if (body?.ok) {
          queryClient.setQueryData(key, body.combos)
          setFailure(null)
        } else {
          if (body && 'combos' in body && body.combos) queryClient.setQueryData(key, body.combos)
          const code = body?.error.code ?? 'SOURCE_UNAVAILABLE'
          setFailure({ code, quiet: kind === 'update' && code === 'SOURCE_BUSY' })
        }
      } catch {
        // Slow past the hard stop, offline or an unreadable answer: nothing was changed.
        setFailure({ code: 'SOURCE_UNAVAILABLE', quiet: false })
      } finally {
        clearTimeout(timer)
        running.current = false
        setChecking(null)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deckId, queryClient],
  )
  // Open the tab: first check when nothing is saved, automatic update when the deck's cards changed. Once per load
  // (and once more after Add to deck or Undo), never in a loop, and never just because the tab opened on an unchanged deck.
  useEffect(() => {
    if (!data || checking || autoTried.current) return
    if (data.status === 'none') {
      autoTried.current = true
      // eslint-disable-next-line react-hooks/set-state-in-effect -- starts the request when the tab opens; runs once per load
      void check('first', false)
    } else if (data.status === 'stale' && data.staleReason === 'deck_changed' && !failure) {
      autoTried.current = true
      void check('update', false)
    }
  }, [data, checking, failure, check])
  const { invalidateDeck } = createDeckInvalidators(queryClient)
  const afterDeckChange = () => {
    autoTried.current = false
    setFailure(null)
    invalidateDeck(deckId)
    void queryClient.invalidateQueries({ queryKey: key })
  }
  const addToDeck = async (combo: OneAwayComboView) => {
    const m = combo.missing
    const label = displayName(m.name, m.backName)
    const deckName = data?.deckName ?? 'this deck'
    setAdding(m.oracleId)
    try {
      if (m.onMaybeboard && m.maybeboardCardId !== undefined) {
        const slot = m.maybeboardCardId
        const r = await fetch(`/api/decks/${deckId}/cards/${slot}/categories`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ primary_category: 'Other', additional_categories: [] }),
        })
        if (!r.ok) throw new Error('move failed')
        afterDeckChange()
        toast.success(`Moved ${label} to ${deckName} as Planned.`, {
          duration: TOAST_MS,
          action: { label: 'Undo', onClick: () => void undoMove(slot, label, deckName) },
        })
      } else {
        const r = await fetch(`/api/decks/${deckId}/cards`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cardName: label }),
        })
        const body = await r.json().catch(() => null)
        if (!r.ok || typeof body?.id !== 'number') throw new Error('add failed')
        const slot: number = body.id
        afterDeckChange()
        toast.success(`Added ${label} to ${deckName} as Planned. Sleeve it when you are ready.`, {
          duration: TOAST_MS,
          action: { label: 'Undo', onClick: () => void undoAdd(slot, label, deckName) },
        })
      }
    } catch {
      toast.error(m.onMaybeboard ? `Couldn't move ${label}. Nothing was changed.` : `Couldn't add ${label}. Nothing was changed.`, {
        duration: Infinity,
        action: { label: 'Try again', onClick: () => void addToDeck(combo) },
      })
    } finally {
      setAdding(null)
    }
  }
  const undoAdd = async (slot: number, label: string, deckName: string) => {
    try {
      const r = await fetch(`/api/decks/${deckId}/cards/${slot}`, { method: 'DELETE' })
      if (!r.ok) throw new Error('undo failed')
      afterDeckChange()
      toast.success(`Removed ${label} from ${deckName}.`)
    } catch {
      toast.error(`Couldn't undo. ${label} is still Planned in ${deckName}.`, {
        duration: Infinity,
        action: { label: 'Try again', onClick: () => void undoAdd(slot, label, deckName) },
      })
    }
  }
  const undoMove = async (slot: number, label: string, deckName: string) => {
    try {
      const r = await fetch(`/api/decks/${deckId}/cards/${slot}/categories`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ primary_category: 'Maybeboard', additional_categories: [] }),
      })
      if (!r.ok) throw new Error('undo failed')
      afterDeckChange()
      toast.success(`Moved ${label} back to the Maybeboard.`)
    } catch {
      toast.error(`Couldn't undo. ${label} is still Planned in ${deckName}.`, {
        duration: Infinity,
        action: { label: 'Try again', onClick: () => void undoMove(slot, label, deckName) },
      })
    }
  }
  const wrap = (children: React.ReactNode) => <div className="mx-auto max-w-[var(--content-max-width)]">{children}</div>
  if (isPending) {
    return wrap(
      <>
        <CombosTopBar checkedAt={null} status="checking" onCheckAgain={() => {}} onTryAgain={() => {}} />
        <CombosSkeleton />
      </>,
    )
  }
  if (isError || !data) {
    return wrap(<CombosErrorBlock kind="noneSaved" onTryAgain={() => void refetch()} />)
  }
  const retry = () => {
    autoTried.current = true
    setFailure(null)
    void check(data.status === 'none' ? 'first' : 'manual', data.status !== 'none')
  }
  // Nothing saved yet: the first check (state 1), or it failed (state 8).
  if (data.status === 'none') {
    if (checking || !failure) {
      return wrap(
        <>
          <CombosTopBar checkedAt={null} status="checking" onCheckAgain={() => {}} onTryAgain={() => {}} />
          <p role="status" className="sr-only">Checking this deck…</p>
          <CombosSkeleton />
        </>,
      )
    }
    return wrap(
      <>
        <CombosTopBar checkedAt={null} status="idle" onCheckAgain={retry} onTryAgain={retry} />
        <CombosErrorBlock kind="noneSaved" onTryAgain={retry} />
      </>,
    )
  }
  const outOfDate = !checking && failure !== null && !failure.quiet
  const barStatus: CombosBarStatus = checking === 'manual' ? 'checking' : checking === 'update' || checking === 'first' ? 'updating' : outOfDate ? 'outOfDate' : 'idle'
  const date = data.checkedAt ? checkedLabel(data.checkedAt) : ''
  const updating = barStatus === 'updating' || barStatus === 'checking'
  const noneFound = data.status === 'fresh' && data.inDeck.total === 0 && data.oneAway.total === 0 && !outOfDate
  const inert = checking !== null || adding !== null
  return wrap(
    <div data-testid="combos-panel" aria-busy={updating}>
      <CombosTopBar checkedAt={data.checkedAt} status={barStatus} onCheckAgain={() => void check('manual', true)} onTryAgain={retry} />
      {barStatus === 'updating' && <p role="status" className="sr-only">Updating combos…</p>}
      {barStatus === 'checking' && <p role="status" className="sr-only">Checking this deck…</p>}
      {outOfDate && (
        <div role="alert" className="mb-3 rounded-lg border bg-card px-3 py-2.5 text-[length:var(--fs-base)]" style={{ borderColor: 'var(--signal-warning)' }} data-testid="combos-down-notice">
          <p>{`Couldn't reach Commander Spellbook, so this is the list from ${date}.`}</p>
          <p className="text-[length:var(--fs-sm)] text-muted-foreground">Your deck and your cards are unchanged.</p>
        </div>
      )}
      {noneFound ? (
        <CombosErrorBlock kind="empty" />
      ) : (
        <div className={updating ? 'opacity-60 transition-opacity' : undefined}>
          <ComboSection
            testId="combos-in-deck"
            title="In your deck"
            subline="Every card of the combo is in this deck's main list."
            emptyLine="No complete combo in this deck yet."
            count={data.inDeck.total}
            items={data.inDeck.items.map((c) => ({
              key: c.variantId,
              render: () => (
                <ComboCard result={c.result} variant="inDeck">
                  {c.cards.map((card) => (
                    <ComboCardRow key={card.oracleId} name={card.name} backName={card.backName} status={card.status} />
                  ))}
                </ComboCard>
              ),
            }))}
          />
          <ComboSection
            testId="combos-one-away"
            title="One card away"
            subline="One card is missing. The deck keeps all its colours."
            emptyLine="No combo is exactly one card away."
            count={data.oneAway.total}
            items={data.oneAway.items.map((c) => ({
              key: c.variantId,
              render: () => (
                <ComboCard result={c.result} variant="oneAway">
                  {c.cards.map((card) => (
                    <ComboCardRow key={card.oracleId} name={card.name} backName={card.backName} status={card.status} />
                  ))}
                  <MissingCardRow
                    name={c.missing.name}
                    backName={c.missing.backName}
                    ownership={c.missing.ownership}
                    claimedBy={c.missing.claimedByDeckName}
                    onMaybeboard={c.missing.onMaybeboard}
                    comboResult={c.result}
                    adding={adding === c.missing.oracleId}
                    inert={inert}
                    onAdd={() => void addToDeck(c)}
                  />
                </ComboCard>
              ),
            }))}
          />
        </div>
      )}
      {data.savedListCut && (
        <p className="mt-3 text-[length:var(--fs-sm)] text-muted-foreground" data-testid="combos-cut-note">
          Showing the 200 most played combos in each list.
        </p>
      )}
    </div>,
  )
}
