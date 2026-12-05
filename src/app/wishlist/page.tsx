'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Heart, MoreHorizontal, Minus, Plus, RefreshCw, Trash2, Undo2 } from 'lucide-react'
import { BAR_CONTROL_CLASS } from '@/components/collection/CollectionToolbar'
import { PageBar, PageFooter, PageRail, PageShell, type PageRailGroup } from '@/components/layout/PageRail'
import { BottomSheet, SheetRow } from '@/components/layout/BottomSheet'
import { SwipeRow } from '@/components/layout/SwipeRow'
import { useIsMobile } from '@/hooks/useIsMobile'
import { formatNzd } from '@/lib/wishlist/pricing'

interface Item {
  id: number; card_name: string; quantity: number; deck_id: number | null; deck_name: string | null; note: string | null
  added_by: string; removed_reason?: string | null
  price: { state: 'auckland' | 'elsewhere' | 'none'; cents: number | null; storeName: string | null; cheaperElsewhereCents: number | null; freshness: 'fresh' | 'dated' | 'stale' | 'none' }
}
interface Data {
  items: Item[]
  total: { cents: number; pricedCount: number; unpricedCount: number }
  history: Item[]
  arrivals: { id: number; card_name: string; fully_removed: boolean }[]
  pricesEnabled: boolean
  lastRefresh: { finished_at: string } | null
}
interface Store { id: number; name: string; isAuckland: boolean; isNew: boolean }
type Filter = 'all' | 'general' | 'deck' | 'claude' | `deck:${number}`

const send = (method: string, url: string, body?: unknown) =>
  fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json())

function PriceCell({ p, quantity }: { p: Item['price']; quantity: number }) {
  if (p.cents == null) return <span className="text-muted-foreground text-sm">No price yet</span>
  return (
    <div className={p.freshness === 'stale' ? 'opacity-50' : ''}>
      <div className="text-sm font-medium">{formatNzd(p.cents * quantity)}{quantity > 1 && <span className="text-muted-foreground"> ({formatNzd(p.cents)} each)</span>}</div>
      <div className="text-xs text-muted-foreground">
        {p.storeName}{p.state === 'elsewhere' && ' · Not in Auckland'}
        {p.cheaperElsewhereCents != null && ` · Cheaper elsewhere (${formatNzd(p.cheaperElsewhereCents)})`}
      </div>
    </div>
  )
}

export default function WishlistPage() {
  const qc = useQueryClient()
  const [filter, setFilter] = useState<Filter>('all')
  const isPhone = useIsMobile(768)
  const [openId, setOpenId] = useState<number | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [name, setName] = useState('')
  const [paste, setPaste] = useState('')
  const [showPaste, setShowPaste] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const { data, isLoading } = useQuery<Data>({ queryKey: ['wishlist'], queryFn: () => fetch('/api/wishlist').then((r) => r.json()) })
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

  const all = data?.items ?? []
  const items = all.filter((i) => {
    if (filter === 'general') return !i.deck_id
    if (filter === 'deck') return !!i.deck_id
    if (filter === 'claude') return i.added_by === 'claude'
    if (filter.startsWith('deck:')) return i.deck_id === Number(filter.slice(5))
    return true
  })
  const count = all.length
  const byDeck = [...new Map(all.filter((i) => i.deck_id && i.deck_name).map((i) => [i.deck_id as number, i.deck_name as string])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1]))
  const groups: PageRailGroup[] = [
    {
      label: 'Show',
      items: [
        { key: 'all', label: 'All', count },
        { key: 'general', label: 'General', count: all.filter((i) => !i.deck_id).length },
        { key: 'deck', label: 'For a deck', count: all.filter((i) => !!i.deck_id).length },
        { key: 'claude', label: 'Added by Claude', count: all.filter((i) => i.added_by === 'claude').length },
      ],
    },
    ...(byDeck.length > 0
      ? [{ label: 'Decks', items: byDeck.map(([id, deckName]) => ({ key: `deck:${id}`, label: deckName, count: all.filter((i) => i.deck_id === id).length })) }]
      : []),
  ]
  const filterLabel = groups.flatMap((g) => g.items).find((i) => i.key === filter)?.label ?? 'All'

  return (
    <PageShell
      rail={(
        <PageRail
          title="Wishlist"
          subtitle={isLoading ? 'Loading…' : `${count} card${count === 1 ? '' : 's'}`}
          ariaLabel="Wishlist groups"
          groups={groups}
          activeKey={filter}
          onSelect={(k) => setFilter(k as Filter)}
        />
      )}
    >
      <PageBar>
        <form className="flex min-w-0 flex-1 items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) add.mutate({ items: [{ card_name: name.trim() }] }) }}>
          <input className="h-7 min-w-0 flex-1 rounded-md border-[0.5px] border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.05)] px-2.5 text-[length:var(--fs-sm)] sm:max-w-[280px]" placeholder="Add a card by name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Card name" />
          <button className={BAR_CONTROL_CLASS} disabled={add.isPending}>Add</button>
        </form>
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
      </PageBar>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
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
      {message && <div className="rounded-lg border border-border p-2 text-sm" role="status">{message}</div>}

      {showPaste && (
        <div className="space-y-2">
          <textarea className="h-32 w-full rounded-md border border-border bg-transparent p-2 text-sm" placeholder={'1 Sol Ring\n2 Arcane Signet'} value={paste} onChange={(e) => setPaste(e.target.value)} aria-label="Pasted list" />
          <button className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground" onClick={() => paste.trim() && add.mutate({ text: paste })}>Add these to my wishlist</button>
        </div>
      )}

      {!isLoading && items.length === 0 && (
        <p className="py-8 text-center text-muted-foreground">Nothing here yet. Add a card above, or ask Claude to wishlist cards while you upgrade a deck.</p>
      )}

      <ul className="divide-y divide-border rounded-lg border border-border">
        {isPhone && items.map((i) => (
          <li key={i.id}>
            <SwipeRow
              onTap={() => setOpenId(i.id)}
              actions={[
                ...(i.quantity > 1 ? [{ label: 'One fewer', onAction: () => change.mutate({ id: i.id, quantity: i.quantity - 1 }), tone: 'neutral' as const }] : []),
                { label: 'Remove', onAction: () => remove.mutate(i.id), tone: 'danger' as const },
              ]}
              className="bg-card"
            >
              <div className="flex min-h-14 items-center gap-3 px-3 py-2">
                <Heart className="h-4 w-4 shrink-0 text-[#E8C14A]" fill="#E8C14A" aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{i.quantity > 1 && <span className="text-muted-foreground">{i.quantity}× </span>}{i.card_name}</div>
                  <div className="truncate text-xs text-muted-foreground">{i.deck_name ? `For ${i.deck_name}` : 'General'}</div>
                </div>
                <div className="shrink-0 text-sm tabular-nums">{i.price.cents == null ? <span className="text-muted-foreground">—</span> : formatNzd(i.price.cents * i.quantity)}</div>
              </div>
            </SwipeRow>
          </li>
        ))}
        {!isPhone && items.map((i) => (
          <li key={i.id} className="flex items-center gap-3 p-3">
            <Heart className="h-4 w-4 shrink-0 text-[#E8C14A]" fill="#E8C14A" aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{i.card_name}</div>
              <div className="text-xs text-muted-foreground">
                {i.deck_name ? `For ${i.deck_name}` : 'General'}{i.added_by === 'claude' && ' · Added by Claude'}{i.note && ` · ${i.note}`}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button aria-label="Fewer" disabled={i.quantity <= 1} onClick={() => change.mutate({ id: i.id, quantity: i.quantity - 1 })} className="rounded border border-border p-1 disabled:opacity-40"><Minus className="h-3 w-3" /></button>
              <span className="w-6 text-center text-sm">{i.quantity}</span>
              <button aria-label="More" disabled={i.quantity >= 99} onClick={() => change.mutate({ id: i.id, quantity: i.quantity + 1 })} className="rounded border border-border p-1 disabled:opacity-40"><Plus className="h-3 w-3" /></button>
            </div>
            <div className="w-44 text-right"><PriceCell p={i.price} quantity={i.quantity} /></div>
            <button aria-label={`Remove ${i.card_name}`} onClick={() => remove.mutate(i.id)} className="text-muted-foreground hover:text-foreground"><Trash2 className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>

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
      </div>
      {isPhone && (() => {
        const it = items.find((x) => x.id === openId)
        return (
          <BottomSheet open={!!it} onOpenChange={(o) => { if (!o) setOpenId(null) }} title={it?.card_name ?? 'Wishlist card'}>
            {it && (
              <>
                <p className="mb-3 text-[length:var(--fs-sm)] text-muted-foreground">
                  {it.deck_name ? `For ${it.deck_name}` : 'General'}{it.added_by === 'claude' && ' · Added by Claude'}{it.note && ` · ${it.note}`}
                </p>
                <div className="mb-3 flex items-center justify-between">
                  <span>Quantity</span>
                  <div className="flex items-center gap-2">
                    <button aria-label="Fewer" disabled={it.quantity <= 1} onClick={() => change.mutate({ id: it.id, quantity: it.quantity - 1 })} className="flex size-11 items-center justify-center rounded-lg border border-border disabled:opacity-40"><Minus className="size-4" /></button>
                    <span className="w-8 text-center tabular-nums">{it.quantity}</span>
                    <button aria-label="More" disabled={it.quantity >= 99} onClick={() => change.mutate({ id: it.id, quantity: it.quantity + 1 })} className="flex size-11 items-center justify-center rounded-lg border border-border disabled:opacity-40"><Plus className="size-4" /></button>
                  </div>
                </div>
                <div className="mb-3"><PriceCell p={it.price} quantity={it.quantity} /></div>
                <SheetRow danger icon={<Trash2 className="size-4" />} aria-label={`Remove ${it.card_name}`} onClick={() => { remove.mutate(it.id); setOpenId(null) }}>Remove from wishlist</SheetRow>
              </>
            )}
          </BottomSheet>
        )
      })()}
      {isPhone && (
        <BottomSheet open={menuOpen} onOpenChange={setMenuOpen} title="Wishlist actions">
          <SheetRow onClick={() => { setShowPaste(true); setMenuOpen(false) }}>Paste a list</SheetRow>
          <SheetRow icon={<RefreshCw className="size-4" />} onClick={() => { priceRefresh.mutate(); setMenuOpen(false) }}>Refresh prices</SheetRow>
        </BottomSheet>
      )}
      <PageFooter data-testid="wishlist-footer" className="max-md:py-1.5">
        <span>Showing {items.length.toLocaleString()} of {count.toLocaleString()} cards{filter !== 'all' ? ` · ${filterLabel}` : ''}</span>
        <span aria-hidden="true">·</span>
        {data && data.total.pricedCount > 0
          ? <span>Total at least <strong className="text-foreground">{formatNzd(data.total.cents)}</strong>{data.total.unpricedCount > 0 && ` (${data.total.unpricedCount} card${data.total.unpricedCount === 1 ? '' : 's'} without a price)`}</span>
          : <span>No prices yet</span>}
      </PageFooter>
    </PageShell>
  )
}
