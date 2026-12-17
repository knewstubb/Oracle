'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { BAR_CONTROL_CLASS } from '@/components/collection/CollectionToolbar'

interface Suggestion { name: string; owned: boolean; isCommander: boolean }

interface Props {
  /** Names (any case) already on the Wanted list. */
  wantedNames: string[]
  busy?: boolean
  /** Called with the chosen card's name. Not called for cards already wanted. */
  onAdd: (cardName: string) => void
  /** Called with a plain-words note, e.g. when the card is already wanted. */
  onNotice: (message: string) => void
}

/** Find a card by name (autocomplete) and add it to Wanted. Pressing Add with typed text uses the best match. */
export function WishlistAddCard({ wantedNames, busy, onAdd, onNotice }: Props) {
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const controller = useRef<AbortController | null>(null)

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); controller.current?.abort() }, [])

  const search = (value: string) => {
    setQuery(value)
    if (timer.current) clearTimeout(timer.current)
    controller.current?.abort()
    if (value.trim().length < 2) { setSuggestions([]); setOpen(false); return }
    timer.current = setTimeout(async () => {
      const c = new AbortController()
      controller.current = c
      try {
        const res = await fetch(`/api/cards/search?q=${encodeURIComponent(value.trim())}`, { signal: c.signal })
        const json = await res.json()
        if (c.signal.aborted) return
        const data: Suggestion[] = json.data ?? []
        setSuggestions(data)
        setOpen(data.length > 0)
        setActive(-1)
      } catch { /* aborted or offline: leave the list as is */ }
    }, 150)
  }

  const choose = (name: string) => {
    setQuery(''); setSuggestions([]); setOpen(false); setActive(-1)
    if (wantedNames.some((n) => n.toLowerCase() === name.toLowerCase())) {
      onNotice(`${name} is already on your wishlist.`)
      return
    }
    onAdd(name)
  }

  const submit = () => {
    const typed = query.trim()
    if (!typed) return
    const exact = suggestions.find((s) => s.name.toLowerCase() === typed.toLowerCase())
    choose(suggestions[active]?.name ?? exact?.name ?? suggestions[0]?.name ?? typed)
  }

  return (
    <form className="relative flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); submit() }}>
      <div className="relative min-w-0 flex-1 sm:max-w-[320px]">
        <input
          autoFocus
          role="combobox"
          aria-expanded={open}
          aria-controls="wishlist-add-options"
          aria-autocomplete="list"
          autoComplete="off"
          className="h-8 w-full rounded-md border-[0.5px] border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.05)] px-2.5 text-[length:var(--fs-sm)] max-md:h-11"
          placeholder="Search for a card"
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && open) { e.preventDefault(); setActive((a) => Math.min(a + 1, suggestions.length - 1)) }
            else if (e.key === 'ArrowUp' && open) { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
            else if (e.key === 'Escape') setOpen(false)
          }}
          aria-label="Card name"
        />
        {open && (
          <ul id="wishlist-add-options" role="listbox" className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-md border border-[var(--border-default)] bg-popover py-1 shadow-lg">
            {suggestions.map((s, i) => {
              const wanted = wantedNames.some((n) => n.toLowerCase() === s.name.toLowerCase())
              return (
                <li key={s.name} role="option" aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); choose(s.name) }} className={`flex cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 text-[length:var(--fs-sm)] ${i === active ? 'bg-white/10' : 'hover:bg-white/5'}`}>
                  <span className="truncate">{s.name}</span>
                  {wanted && <span className="shrink-0 text-[length:var(--fs-xs)] text-muted-foreground">Already wanted</span>}
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <button className={BAR_CONTROL_CLASS} disabled={busy || !query.trim()}>
        {busy && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />} Add
      </button>
    </form>
  )
}
