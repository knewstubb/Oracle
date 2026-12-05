'use client'

/**
 * The one New Deck dialog: name, format, commander (only for formats with a commander) and an optional bracket.
 * Centred dialog on desktop, bottom sheet on phone. Opened from anywhere through useNewDeck().
 */
import { useId, useRef, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { BottomSheet } from '@/components/layout/BottomSheet'
import { FORMAT_OPTIONS, getFormatConfig, type DeckFormat } from '@/lib/format-config'
import { BRACKETS, bracketLabel } from '@/lib/deck-bracket'
import { cn } from '@/lib/utils'

const FIELD_CLASS =
  'h-9 w-full rounded-md border-[0.5px] border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.04)] px-2.5 text-[length:var(--fs-md)] text-foreground outline-none transition-colors placeholder:text-[var(--text-tertiary)] hover:bg-[rgba(255,255,255,0.06)] focus-visible:border-[var(--accent-primary)] focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)] md:text-[length:var(--fs-sm)]'

export interface CommanderPick {
  name: string
  scryfallId: string
  colourIdentity: string
}

export interface NewDeckValues {
  name: string
  format: DeckFormat
  commander: CommanderPick | null
  bracket: number | null
}

interface CommanderResult {
  name: string
  scryfallId: string
  colorIdentity: string[]
  imageUri: string | null
}

/** Creates the deck, then saves the bracket on it when one was chosen. Returns the new deck's id. */
export async function createDeck(values: NewDeckValues): Promise<{ deckId: number; bracketError: string | null }> {
  const hasCommander = getFormatConfig(values.format).hasCommander
  const res = await fetch('/api/decks/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: values.name.trim(),
      format: values.format,
      commanderName: hasCommander ? values.commander?.name : undefined,
      commanderScryfallId: hasCommander ? values.commander?.scryfallId : undefined,
      colourIdentity: hasCommander ? values.commander?.colourIdentity : undefined,
    }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.error || 'Failed to create deck')
  }
  const { deckId } = (await res.json()) as { deckId: number }
  let bracketError: string | null = null
  if (hasCommander && values.bracket !== null) {
    try {
      const r = await fetch(`/api/decks/${deckId}/strategy-window`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bracket: values.bracket }),
      })
      if (!r.ok) bracketError = (await r.json().catch(() => ({}))).error || "The bracket couldn't be saved."
    } catch {
      bracketError = "The bracket couldn't be saved."
    }
  }
  return { deckId, bracketError }
}

function subscribeDesktop(cb: () => void) {
  const mq = window.matchMedia('(min-width: 768px)')
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

export function NewDeckModal({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const isDesktop = useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia('(min-width: 768px)').matches,
    () => true
  )
  const formId = useId()

  const mutation = useMutation({
    mutationFn: createDeck,
    onSuccess: ({ deckId, bracketError }, values) => {
      queryClient.invalidateQueries({ queryKey: ['decks'] })
      toast.success(`Created "${values.name.trim()}"`)
      if (bracketError) toast.warning(`Deck created, but ${bracketError}`)
      onOpenChange(false)
      router.push(`/decks/${deckId}`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const footer = (
    <div className="flex justify-end gap-2">
      <Button type="button" variant="outline" className="max-md:min-h-11" onClick={() => onOpenChange(false)}>
        Cancel
      </Button>
      <Button type="submit" form={formId} disabled={mutation.isPending} className="max-md:min-h-11">
        {mutation.isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        Create deck
      </Button>
    </div>
  )
  const form = <NewDeckForm formId={formId} pending={mutation.isPending} onCreate={(v) => mutation.mutate(v)} />

  if (!isDesktop) {
    return (
      <BottomSheet open={open} onOpenChange={onOpenChange} title="New deck" footer={footer}>
        {form}
      </BottomSheet>
    )
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New deck</DialogTitle>
        </DialogHeader>
        {form}
        <DialogFooter className="!mx-0 !mb-0 !rounded-b-xl">{footer}</DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Field({ label, htmlFor, optional, children }: { label: string; htmlFor: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[length:var(--fs-xs)] font-medium text-muted-foreground">
        {label}
        {optional && <span className="font-normal text-[var(--text-tertiary)]"> (optional)</span>}
      </label>
      {children}
    </div>
  )
}

function NewDeckForm({ formId, pending, onCreate }: { formId: string; pending: boolean; onCreate: (v: NewDeckValues) => void }) {
  const [name, setName] = useState('')
  const [format, setFormat] = useState<DeckFormat>('commander')
  const [commander, setCommander] = useState<CommanderPick | null>(null)
  const [bracket, setBracket] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const uid = useId()
  const hasCommander = getFormatConfig(format).hasCommander

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (pending) return
    if (!name.trim()) return setError('Enter a deck name.')
    if (hasCommander && !commander) return setError('Pick a commander from the list.')
    setError(null)
    onCreate({ name, format, commander: hasCommander ? commander : null, bracket: hasCommander ? bracket : null })
  }

  return (
    <form id={formId} onSubmit={submit} className="flex flex-col gap-3 py-1" noValidate>
      <Field label="Name" htmlFor={`${uid}-name`}>
        <Input
          id={`${uid}-name`}
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Deck name"
          maxLength={120}
          autoComplete="off"
          aria-required="true"
          className={cn(FIELD_CLASS, 'dark:bg-[rgba(255,255,255,0.04)]')}
        />
      </Field>
      <Field label="Format" htmlFor={`${uid}-format`}>
        <select id={`${uid}-format`} value={format} onChange={(e) => setFormat(e.target.value as DeckFormat)} className={FIELD_CLASS}>
          {FORMAT_OPTIONS.map((f) => (
            <option key={f.value} value={f.value}>{f.label}</option>
          ))}
        </select>
      </Field>
      {hasCommander && (
        <>
          <Field label="Commander" htmlFor={`${uid}-commander`}>
            <CommanderSearch id={`${uid}-commander`} picked={commander} onPick={setCommander} />
          </Field>
          <Field label="Bracket" htmlFor={`${uid}-bracket`} optional>
            <select
              id={`${uid}-bracket`}
              value={bracket ?? ''}
              onChange={(e) => setBracket(e.target.value === '' ? null : Number(e.target.value))}
              className={FIELD_CLASS}
            >
              <option value="">None</option>
              {BRACKETS.map((b) => (
                <option key={b.number} value={b.number}>{bracketLabel(b.number)}</option>
              ))}
            </select>
          </Field>
        </>
      )}
      {error && <p role="alert" className="text-[length:var(--fs-sm)] text-destructive">{error}</p>}
    </form>
  )
}

/** Searchable commander name box (legal commanders only). Keyboard: arrows move, Enter picks, Esc closes the list. */
function CommanderSearch({ id, picked, onPick }: { id: string; picked: CommanderPick | null; onPick: (c: CommanderPick | null) => void }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<CommanderResult[]>([])
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(-1)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = useRef('')
  const listId = `${id}-list`
  const open = results.length > 0

  function change(input: string) {
    setQuery(input)
    setActive(-1)
    if (picked) onPick(null)
    if (timer.current) clearTimeout(timer.current)
    latest.current = input.trim()
    if (input.trim().length < 2) {
      setResults([])
      setLoading(false)
      return
    }
    setLoading(true)
    timer.current = setTimeout(async () => {
      const q = input.trim()
      try {
        const res = await fetch(`/api/scryfall/commanders?q=${encodeURIComponent(q)}`)
        const data: CommanderResult[] = res.ok ? await res.json() : []
        if (latest.current === q) setResults(data)
      } catch {
        if (latest.current === q) setResults([])
      }
      if (latest.current === q) setLoading(false)
    }, 250)
  }

  function choose(r: CommanderResult) {
    setQuery(r.name)
    setResults([])
    setActive(-1)
    latest.current = ''
    onPick({ name: r.name, scryfallId: r.scryfallId, colourIdentity: r.colorIdentity.join('') })
  }

  function keyDown(e: React.KeyboardEvent) {
    if (!open) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault()
      choose(results[active])
    } else if (e.key === 'Escape') {
      e.stopPropagation()
      setResults([])
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="relative">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
          aria-required="true"
          autoComplete="off"
          value={query}
          onChange={(e) => change(e.target.value)}
          onKeyDown={keyDown}
          placeholder="Search for a commander"
          className={FIELD_CLASS}
        />
        {loading && <Loader2 className="absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 animate-spin text-[var(--text-tertiary)]" aria-hidden="true" />}
      </div>
      {open && (
        <ul id={listId} role="listbox" className="max-h-48 overflow-y-auto rounded-md border-[0.5px] border-[rgba(255,255,255,0.1)] bg-[var(--bg-surface)]">
          {results.map((r, i) => (
            <li
              key={r.scryfallId}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(r)}
              className={cn(
                'flex min-h-9 cursor-pointer items-center justify-between gap-3 px-2.5 py-1.5 text-[length:var(--fs-sm)] max-md:min-h-11',
                i === active ? 'bg-[var(--accent-primary-bg)]' : 'hover:bg-[rgba(255,255,255,0.05)]'
              )}
            >
              <span className="min-w-0 truncate text-foreground">{r.name}</span>
              <span className="shrink-0 text-[length:var(--fs-xs)] text-[var(--text-tertiary)]">{r.colorIdentity.join('') || 'Colorless'}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
