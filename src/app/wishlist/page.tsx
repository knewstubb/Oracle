'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { MoreHorizontal, RefreshCw, Undo2 } from 'lucide-react'
import { BAR_CONTROL_CLASS } from '@/components/collection/CollectionToolbar'
import { BarSearch, PageBar, PageFooter, PageShell, RailHeader } from '@/components/layout/PageRail'
import { BottomSheet, SheetRow } from '@/components/layout/BottomSheet'
import { SectionLabel, railItemClass } from '@/components/storage/BindersRail'
import { ShortRow, WantedRow, StatusIcon, STATUS_SHORT, type DeckNames, type WantedItem } from '@/components/wishlist/WishlistRows'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useWishlist } from '@/hooks/useWishlist'
import { cn } from '@/lib/utils'
import { formatNzd } from '@/lib/wishlist/pricing'
import type { ShortInDecksResponse } from '@/app/api/wishlist/short/route'

type Item = WantedItem & { removed_reason?: string | null }
interface Data {
  items: Item[]
  total: { cents: number; pricedCount: number; unpricedCount: number }
  history: Item[]
  arrivals: { id: number; card_name: string; fully_removed: boolean }[]
  pricesEnabled: boolean
  lastRefresh: { finished_at: string } | null
}
interface Store { id: number; name: string; isAuckland: boolean; isNew: boolean }
type Mode = 'wanted' | 'short'
type Filter = 'all' | 'none' | `deck:${number}`

const send = (method: string, url: string, body?: unknown) =>
  fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json())

export default function WishlistPage() {
  return <Suspense fallback={null}><WishlistView /></Suspense>
}

function WishlistView() {
  const qc = useQueryClient()
  const params = useSearchParams()
  const [mode, setMode] = useState<Mode>(params.get('mode') === 'short' ? 'short' : 'wanted')
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const isPhone = useIsMobile(768)
  const [menuOpen, setMenuOpen] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [name, setName] = useState('')
  const [paste, setPaste] = useState('')
  const [showPaste, setShowPaste] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const wish = useWishlist()
  const { data, isLoading } = useQuery<Data>({ queryKey: ['wishlist'], queryFn: () => fetch('/api/wishlist').then((r) => r.json()) })
  const { data: shortData, isLoading: shortLoading, isError: shortError } = useQuery<ShortInDecksResponse>({ queryKey: ['wishlist-short'], queryFn: () => fetch('/api/wishlist/short').then((r) => { if (!r.ok) throw new Error('failed'); return r.json() }) })
  const { data: storeData } = useQuery<{ stores: Store[] }>({ queryKey: ['wishlist-stores'], queryFn: () => fetch('/api/wishlist/stores').then((r) => r.json()) })
  const refresh = () => qc.invalidateQueries({ queryKey: ['wishlist'] })

  const add = useMutation({
    mutationFn: (body: unknown) => send('POST', '/api/wishlist', body),
    onSuccess: (r: { results?: { card_name: string; outcome: string }[]; badLines?: string[]; error?: string }) => {
      const missed = (r.results ?? []).filter((x) => x.outcome === 'not_found').map((x) => x.card_name)
      const bad = [...missed, ...(r.badLines ?? [])]
      setMessage(r.error ? 'Could not add that.' : bad.length ? `Added the rest. Could not find: ${bad.join(', ')}` : 'Added.')
      setName(''); setPaste(''); refresh()
    },
  })
  const change = useMutation({ mutationFn: (b: unknown) => send('PATCH', '/api/wishlist', b), onSuccess: refresh })
  const remove = useMutation({ mutationFn: (id: number) => send('DELETE', `/api/wishlist?id=${id}`), onSuccess: refresh })
  const priceRefresh = useMutation({
    mutationFn: () => send('POST', '/api/wishlist/refresh'),
    onSuccess: (r: { ran: boolean; reason?: string }) => {
      setMessage(r.ran ? 'Prices refreshed.' : r.reason === 'throttled' ? 'Prices were refreshed a moment ago. Try again in a while.' : r.reason === 'disabled' ? 'Prices are refreshed once a day from the owner\'s computer, not from this button yet.' : 'Nothing to price yet.')
      refresh()
    },
  })
  const markStore = useMutation({
    mutationFn: (b: { storeId: number; isAuckland: boolean }) => send('PUT', '/api/wishlist/stores', b),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['wishlist-stores'] }); refresh() },
  })
  const seen = useMutation({ mutationFn: () => send('POST', '/api/wishlist/arrivals'), onSuccess: refresh })

  const q = search.trim().toLowerCase()
  const all = data?.items ?? []
  const shortCards = shortData?.cards ?? []
  const shortDecks = shortData?.decks ?? []
  const deckNames: DeckNames = Object.fromEntries(shortDecks.map((d) => [d.deckId, { shortName: d.shortName, deckName: d.deckName }]))

  const wantedDecks = new Map<number, { shortName: string; deckName: string }>()
  for (const i of all) if (i.deck_id) wantedDecks.set(i.deck_id, { shortName: i.deck_short_name ?? i.deck_name ?? '', deckName: i.deck_name ?? '' })
  const railDecks = (mode === 'short'
    ? shortDecks.map((d) => ({ id: d.deckId, shortName: d.shortName, deckName: d.deckName, count: shortCards.filter((c) => c.entries.some((e) => e.deckId === d.deckId)).length }))
    : [...wantedDecks.entries()].map(([id, d]) => ({ id, ...d, count: all.filter((i) => i.deck_id === id).length }))
  ).sort((a, b) => a.shortName.localeCompare(b.shortName))
  const noDeckCount = all.filter((i) => !i.deck_id).length

  const items = all.filter((i) => {
    if (q && !i.card_name.toLowerCase().includes(q)) return false
    if (filter === 'none') return !i.deck_id
    if (filter.startsWith('deck:')) return i.deck_id === Number(filter.slice(5))
    return true
  })
  const shown = shortCards.filter((c) => {
    if (q && !c.cardName.toLowerCase().includes(q)) return false
    if (filter.startsWith('deck:')) return c.entries.some((e) => e.deckId === Number(filter.slice(5)))
    return true
  })

  const pickMode = (m: Mode) => { setMode(m); setFilter('all'); setSearch('') }
  const filterLabel = filter === 'all' ? 'All decks' : filter === 'none' ? 'No deck' : railDecks.find((d) => `deck:${d.id}` === filter)?.shortName ?? 'All decks'
  const heading = `${mode === 'wanted' ? 'Wanted' : 'Short in decks'} · ${filterLabel}`
  const toggleShort = (c: (typeof shortCards)[number]) => {
    const ids = [...new Set(c.entries.map((e) => e.deckId))]
    wish.toggle(c.cardName, ids.length === 1 ? ids[0] : null, c.shortBy)
  }
  const copiesNeeded = shown.reduce((n, c) => n + c.shortBy, 0)

  const railBtn = (key: Filter, label: string, count: number, title?: string) => (
    <button key={key} type="button" title={title ?? label} aria-current={filter === key ? 'true' : undefined} onClick={() => setFilter(key)} className={cn(railItemClass(filter === key), 'w-full')}>
      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      <span className="shrink-0 text-[length:var(--fs-xs)] tabular-nums">{count}</span>
    </button>
  )
  const modeBtn = (m: Mode, label: string, count: number) => (
    <button key={m} type="button" aria-current={mode === m ? 'true' : undefined} onClick={() => pickMode(m)} className={cn(railItemClass(mode === m), 'w-full')}>
      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      <span className="shrink-0 text-[length:var(--fs-xs)] tabular-nums">{count}</span>
    </button>
  )
  const chip = (active: boolean, label: string, onClick: () => void, key: string) => (
    <button key={key} type="button" aria-pressed={active} onClick={onClick} className={cn('h-9 shrink-0 rounded-full border px-3.5 text-[length:var(--fs-sm)]', active ? 'border-[#7138CC] bg-[#7138CC]/25 text-foreground' : 'border-[var(--border-default)] text-muted-foreground')}>{label}</button>
  )

  return (
    <PageShell
      rail={(
        <>
          <nav aria-label="Wishlist" className="hidden w-60 shrink-0 flex-col border-r md:flex" style={{ borderColor: 'var(--border-default)' }}>
            <RailHeader title="Wishlist" subtitle={isLoading ? 'Loading…' : `${all.length} wanted · ${shortCards.length} short`} />
            <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
              <div className="flex flex-col gap-0.5">
                {modeBtn('wanted', 'Wanted', all.length)}
                {modeBtn('short', 'Short in decks', shortCards.length)}
              </div>
              <SectionLabel>Decks</SectionLabel>
              <div className="flex flex-col gap-0.5">
                {railBtn('all', 'All', mode === 'wanted' ? all.length : shortCards.length)}
                {railDecks.map((d) => railBtn(`deck:${d.id}`, d.shortName, d.count, d.deckName))}
                {mode === 'wanted' && railBtn('none', 'No deck', noDeckCount)}
              </div>
            </div>
          </nav>
          <div className="flex shrink-0 items-center gap-2 overflow-x-auto px-3 py-2 md:hidden" role="group" aria-label="Wishlist views">
            {chip(mode === 'wanted', 'Wanted', () => pickMode('wanted'), 'm-wanted')}
            {chip(mode === 'short', 'Short in decks', () => pickMode('short'), 'm-short')}
            <span aria-hidden="true" className="h-5 w-px shrink-0 bg-white/10" />
            {chip(filter === 'all', 'All', () => setFilter('all'), 'f-all')}
            {railDecks.map((d) => chip(filter === `deck:${d.id}`, d.shortName, () => setFilter(`deck:${d.id}`), `f-${d.id}`))}
            {mode === 'wanted' && chip(filter === 'none', 'No deck', () => setFilter('none'), 'f-none')}
          </div>
        </>
      )}
    >
      <PageBar>
        <h2 className="min-w-0 max-w-[40%] truncate text-[length:var(--fs-md)] font-semibold max-md:hidden">{heading}</h2>
        <BarSearch value={search} onChange={setSearch} placeholder="Search cards" label="Search wishlist" />
        {mode === 'wanted' && (
          <>
            <button className={BAR_CONTROL_CLASS} onClick={() => setShowAdd((v) => !v)} aria-expanded={showAdd}>Add card</button>
            {isPhone ? (
              <button type="button" aria-label="More wishlist actions" onClick={() => setMenuOpen(true)} className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border-default)]">
                <MoreHorizontal className="size-5" aria-hidden="true" />
              </button>
            ) : (
              <>
                <button className={BAR_CONTROL_CLASS} onClick={() => setShowPaste((v) => !v)}>Paste a list</button>
                <button className={BAR_CONTROL_CLASS} onClick={() => priceRefresh.mutate()} disabled={priceRefresh.isPending}>
                  <RefreshCw className="size-3.5" aria-hidden="true" /> Refresh prices
                </button>
              </>
            )}
          </>
        )}
      </PageBar>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 max-md:p-3">
        {mode === 'wanted' && showAdd && (
          <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) add.mutate({ items: [{ card_name: name.trim() }] }) }}>
            <input autoFocus className="h-8 min-w-0 flex-1 rounded-md border-[0.5px] border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.05)] px-2.5 text-[length:var(--fs-sm)] max-md:h-11 sm:max-w-[320px]" placeholder="Card name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Card name" />
            <button className={BAR_CONTROL_CLASS} disabled={add.isPending}>Add</button>
          </form>
        )}
        {message && <div className="rounded-lg border border-border p-2 text-sm" role="status">{message}</div>}

        {mode === 'wanted' && (
          <>
      {(data?.arrivals.length ?? 0) > 0 && (
        <div className="flex items-center justify-between rounded-lg border border-[#E8C14A]/40 bg-[#E8C14A]/10 p-3 text-sm">
          <span>
            {data!.arrivals.map((a) => a.card_name).join(', ')} arrived in your collection, so {data!.arrivals.length === 1 ? 'it was' : 'they were'} taken off or lowered on your wishlist.
          </span>
          <button className="underline" onClick={() => seen.mutate()}>Got it</button>
        </div>
      )}

      {data && !data.pricesEnabled && (
        <div className="rounded-lg border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
          Prices are switched off for now. Your wishlist works the same without them.
        </div>
      )}

      {showPaste && (
        <div className="space-y-2">
          <textarea className="h-32 w-full rounded-md border border-border bg-transparent p-2 text-sm" placeholder={'1 Sol Ring\n2 Arcane Signet'} value={paste} onChange={(e) => setPaste(e.target.value)} aria-label="Pasted list" />
          <button className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground" onClick={() => paste.trim() && add.mutate({ text: paste })}>Add these to my wishlist</button>
        </div>
      )}

            {!isLoading && items.length === 0 && (
              <p className="py-8 text-center text-muted-foreground">{all.length === 0 ? 'Nothing wanted yet. Use Add card, tap a heart in Short in decks, or ask Claude to wishlist cards while you upgrade a deck.' : 'No cards match.'}</p>
            )}
            <div className="rounded-lg border border-border">
              {items.map((i) => (
                <WantedRow key={i.id} item={i} onQuantity={(quantity) => change.mutate({ id: i.id, quantity })} onNote={(note) => change.mutate({ id: i.id, note })} onRemove={() => remove.mutate(i.id)} />
              ))}
            </div>
      {(data?.history.length ?? 0) > 0 && (
        <details className="rounded-lg border border-border p-3 text-sm">
          <summary className="cursor-pointer">Recently removed or got it</summary>
          <ul className="mt-2 space-y-1">
            {data!.history.map((h) => (
              <li key={h.id} className="flex items-center justify-between">
                <span>{h.card_name} <span className="text-muted-foreground">· {h.removed_reason === 'acquired' ? 'Got it' : 'Removed'}</span></span>
                <button className="flex items-center gap-1 underline" onClick={() => change.mutate({ id: h.id, restore: true })}><Undo2 className="h-3 w-3" /> Put back</button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <details className="rounded-lg border border-border p-3 text-sm">
        <summary className="cursor-pointer">Auckland shops</summary>
        <p className="mt-2 text-muted-foreground">Shops appear here once prices have been checked. Tick the ones in Auckland; new shops start unticked.</p>
        <ul className="mt-2 space-y-1">
          {(storeData?.stores ?? []).map((s) => (
            <li key={s.id}>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={s.isAuckland} onChange={(e) => markStore.mutate({ storeId: s.id, isAuckland: e.target.checked })} />
                {s.name}{s.isNew && <span className="rounded bg-[#E8C14A]/20 px-1 text-xs">New</span>}
              </label>
            </li>
          ))}
          {(storeData?.stores.length ?? 0) === 0 && <li className="text-muted-foreground">No shops yet.</li>}
        </ul>
      </details>
          </>
        )}

        {mode === 'short' && (
          <>
            {shortLoading && <p className="py-8 text-center text-muted-foreground">Checking your decks…</p>}
            {shortError && <p className="py-8 text-center text-muted-foreground">Could not load the short list. Try again in a moment.</p>}
            {!shortLoading && !shortError && shown.length === 0 && (
              <p className="py-8 text-center text-muted-foreground">{shortCards.length === 0 ? 'Every card in your decks is covered by a copy you own.' : 'No cards match.'}</p>
            )}
            {shown.length > 0 && (
              <div className="rounded-lg border border-border">
                {shown.map((c) => (
                  <ShortRow key={c.cardName} card={c} decks={deckNames} wanted={wish.has(c.cardName)} onToggleWanted={() => toggleShort(c)} />
                ))}
              </div>
            )}
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[length:var(--fs-xs)] text-muted-foreground">
              {(['inuse', 'proxy', 'unowned'] as const).map((s) => <span key={s} className="inline-flex items-center gap-1.5"><StatusIcon status={s} />{STATUS_SHORT[s]}</span>)}
            </p>
          </>
        )}
      </div>
      {isPhone && (
        <BottomSheet open={menuOpen} onOpenChange={setMenuOpen} title="Wishlist actions">
          <SheetRow onClick={() => { setShowPaste(true); setMenuOpen(false) }}>Paste a list</SheetRow>
          <SheetRow icon={<RefreshCw className="size-4" />} onClick={() => { priceRefresh.mutate(); setMenuOpen(false) }}>Refresh prices</SheetRow>
        </BottomSheet>
      )}
      <PageFooter data-testid="wishlist-footer" className="max-md:py-1.5">
        {mode === 'wanted' ? (
          <>
            <span>Showing {items.length.toLocaleString()} of {all.length.toLocaleString()} cards</span>
            <span aria-hidden="true">·</span>
            {data && data.total.pricedCount > 0
              ? <span>Total at least <strong className="text-foreground">{formatNzd(data.total.cents)}</strong>{data.total.unpricedCount > 0 && ` (${data.total.unpricedCount} card${data.total.unpricedCount === 1 ? '' : 's'} without a price)`}</span>
              : <span>No prices yet</span>}
          </>
        ) : (
          <span>{shown.length.toLocaleString()} card{shown.length === 1 ? '' : 's'} · {copiesNeeded.toLocaleString()} cop{copiesNeeded === 1 ? 'y' : 'ies'} needed</span>
        )}
      </PageFooter>
    </PageShell>
  )
}
