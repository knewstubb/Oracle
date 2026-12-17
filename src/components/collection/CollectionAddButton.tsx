'use client'

import { useEffect, useRef, useState } from 'react'
import { ClipboardList, FileUp, TextCursorInput } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ADD_CARD_EVENT } from '@/lib/plus-action'
import { openCollectionImport } from '@/components/collection/CollectionImportButton'
import type { ImportDestination } from '../../../docs/oracle/contracts/know-where-cards-are.types'
import type { ImportCondition } from '../../../docs/oracle/contracts/import-row-editing.types'
import type { CardPrintingOption } from '@/app/api/cards/printings/route'

const CONDITIONS: { value: ImportCondition; label: string }[] = [
  { value: 'near_mint', label: 'Near Mint' },
  { value: 'lightly_played', label: 'Lightly Played' },
  { value: 'moderately_played', label: 'Moderately Played' },
  { value: 'heavily_played', label: 'Heavily Played' },
  { value: 'damaged', label: 'Damaged' },
]

const FIELD_CLASS =
  'h-8 w-full rounded-md border-[0.5px] border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.05)] px-2.5 text-[length:var(--fs-sm)] text-white focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--accent-primary)]'

/** One text-list line for a printing ("2 Sol Ring (C21) 263 *F*"), read by the same list parser the importer uses. */
export function buildCardLine(
  quantity: number,
  name: string,
  printing: Pick<CardPrintingOption, 'setCode' | 'collectorNumber'> | null,
  finish: 'nonfoil' | 'foil' | 'etched',
): string {
  const marker = finish === 'foil' ? ' *F*' : finish === 'etched' ? ' *E*' : ''
  const where = printing ? ` (${printing.setCode.toUpperCase()}) ${printing.collectorNumber}` : ''
  return `${quantity} ${name}${where}${marker}`
}

/** Where new cards land: the selected binder, or Unsorted. */
export function destinationForBinder(binderId: number | null): ImportDestination {
  return binderId === null ? { kind: 'unsorted' } : { kind: 'storage', locationId: binderId }
}

/**
 * The Add card window, opened by the app's + button (Collection page). Add one card is the default;
 * "Paste a text list" and "Import a CSV file" are one tap away inside it. All three end in the same
 * review window the import uses, so nothing is saved until the owner has seen it.
 */
export function CollectionAddHost({ binderId, binderName }: { binderId: number | null; binderName: string | null }) {
  const [dialog, setDialog] = useState<'card' | 'list' | null>(null)
  const destination = destinationForBinder(binderId)

  useEffect(() => {
    const open = () => setDialog('card')
    window.addEventListener(ADD_CARD_EVENT, open)
    return () => window.removeEventListener(ADD_CARD_EVENT, open)
  }, [])

  return (
    <>
      <AddCardDialog
        open={dialog === 'card'}
        onClose={() => setDialog(null)}
        destination={destination}
        binderName={binderName}
        onPasteList={() => setDialog('list')}
        onImportCsv={() => { setDialog(null); openCollectionImport({ destination }) }}
      />
      <PasteListDialog open={dialog === 'list'} onClose={() => setDialog(null)} destination={destination} binderName={binderName} />
    </>
  )
}

function PasteListDialog({ open, onClose, destination, binderName }: DialogProps) {
  const [text, setText] = useState('')
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Paste a text list</DialogTitle>
          <DialogDescription>
            One card per line, like “2 Sol Ring (C21) 263”. You&apos;ll check everything before it is added{binderName ? ` to ${binderName}` : ''}.
          </DialogDescription>
        </DialogHeader>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={10}
          aria-label="Card list"
          placeholder={'1 Sol Ring\n2 Arcane Signet (C21) 263\n1 Lightning Bolt *F*'}
          className="w-full rounded-md border-[0.5px] border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.05)] p-2.5 font-mono text-[length:var(--fs-sm)] text-white focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--accent-primary)]"
        />
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button
            size="sm"
            disabled={text.trim() === ''}
            onClick={() => {
              openCollectionImport({ file: new File([text], 'pasted-list.txt', { type: 'text/plain' }), destination })
              setText('')
              onClose()
            }}
          >
            Check list
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface DialogProps {
  open: boolean
  onClose: () => void
  destination: ImportDestination
  binderName: string | null
}

function AddCardDialog({ open, onClose, destination, binderName, onPasteList, onImportCsv }: DialogProps & { onPasteList: () => void; onImportCsv: () => void }) {
  const [query, setQuery] = useState('')
  const [names, setNames] = useState<string[]>([])
  const [chosen, setChosen] = useState<string | null>(null)
  const [printings, setPrintings] = useState<CardPrintingOption[]>([])
  const [printingId, setPrintingId] = useState('')
  const [finish, setFinish] = useState<'nonfoil' | 'foil' | 'etched'>('nonfoil')
  const [condition, setCondition] = useState<ImportCondition>('near_mint')
  const [quantity, setQuantity] = useState(1)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!open) return
    if (chosen || query.trim().length < 2) {
      queueMicrotask(() => setNames([]))
      return
    }
    const controller = new AbortController()
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/cards/search?q=${encodeURIComponent(query.trim())}`, { signal: controller.signal })
        const json = (await res.json()) as { data?: { name: string }[] }
        setNames((json.data ?? []).slice(0, 8).map((c) => c.name))
      } catch {
        // aborted or offline: keep the last list
      }
    }, 250)
    return () => {
      controller.abort()
      if (timer.current) clearTimeout(timer.current)
    }
  }, [open, query, chosen])

  useEffect(() => {
    if (!chosen) return
    const controller = new AbortController()
    fetch(`/api/cards/printings?name=${encodeURIComponent(chosen)}`, { signal: controller.signal })
      .then((r) => r.json() as Promise<{ printings?: CardPrintingOption[] }>)
      .then((json) => {
        const list = json.printings ?? []
        setPrintings(list)
        setPrintingId(list[0]?.scryfallId ?? '')
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [chosen])

  const printing = printings.find((p) => p.scryfallId === printingId) ?? null
  const finishes = printing?.finishes.length ? printing.finishes : ['nonfoil']

  const reset = () => {
    setQuery('')
    setNames([])
    setChosen(null)
    setPrintings([])
    setPrintingId('')
    setFinish('nonfoil')
    setQuantity(1)
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) { reset(); onClose() } }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add one card</DialogTitle>
          <DialogDescription>
            Search for a card, pick the printing, then check it before it is added{binderName ? ` to ${binderName}` : ''}.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="relative">
            <TextCursorInput className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[rgba(255,255,255,0.3)]" aria-hidden="true" />
            <input
              type="text"
              value={chosen ?? query}
              onChange={(e) => { setChosen(null); setQuery(e.target.value) }}
              placeholder="Card name"
              aria-label="Card name"
              className={`${FIELD_CLASS} pl-8`}
            />
          </div>
          {!chosen && names.length > 0 && (
            <ul className="flex flex-col rounded-md border-[0.5px] border-[rgba(255,255,255,0.1)]" role="listbox" aria-label="Matching cards">
              {names.map((n) => (
                <li key={n}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={false}
                    onClick={() => setChosen(n)}
                    className="w-full px-2.5 py-1.5 text-left text-[length:var(--fs-sm)] hover:bg-[rgba(255,255,255,0.06)]"
                  >
                    {n}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {chosen && (
            <>
              <label className="flex flex-col gap-1 text-[length:var(--fs-xs)] text-muted-foreground">
                Printing
                <select
                  value={printingId}
                  onChange={(e) => { setPrintingId(e.target.value); setFinish('nonfoil') }}
                  className={FIELD_CLASS}
                >
                  {printings.map((p) => (
                    <option key={p.scryfallId} value={p.scryfallId} className="bg-[#1a1a1a]">
                      {p.setName} ({p.setCode.toUpperCase()}) #{p.collectorNumber}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-3 gap-2">
                <label className="flex flex-col gap-1 text-[length:var(--fs-xs)] text-muted-foreground">
                  Finish
                  <select value={finish} onChange={(e) => setFinish(e.target.value as typeof finish)} className={FIELD_CLASS}>
                    {finishes.map((f) => (
                      <option key={f} value={f} className="bg-[#1a1a1a]">
                        {f === 'foil' ? 'Foil' : f === 'etched' ? 'Etched' : 'Normal'}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[length:var(--fs-xs)] text-muted-foreground">
                  Condition
                  <select value={condition} onChange={(e) => setCondition(e.target.value as ImportCondition)} className={FIELD_CLASS}>
                    {CONDITIONS.map((c) => (
                      <option key={c.value} value={c.value} className="bg-[#1a1a1a]">{c.label}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[length:var(--fs-xs)] text-muted-foreground">
                  Quantity
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Math.min(99, Math.floor(Number(e.target.value) || 1))))}
                    className={FIELD_CLASS}
                  />
                </label>
              </div>
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[length:var(--fs-xs)]">
          <button type="button" onClick={() => { reset(); onPasteList() }} className="inline-flex min-h-8 items-center gap-1.5 text-muted-foreground hover:text-foreground">
            <ClipboardList className="size-3.5" aria-hidden="true" /> Paste a text list instead
          </button>
          <button type="button" onClick={() => { reset(); onImportCsv() }} className="inline-flex min-h-8 items-center gap-1.5 text-muted-foreground hover:text-foreground">
            <FileUp className="size-3.5" aria-hidden="true" /> Import a CSV file
          </button>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => { reset(); onClose() }}>Cancel</Button>
          <Button
            size="sm"
            disabled={!chosen || !printing}
            onClick={() => {
              if (!chosen) return
              const line = buildCardLine(quantity, chosen, printing, finish)
              openCollectionImport({
                file: new File([line], 'one-card.txt', { type: 'text/plain' }),
                destination,
                defaults: { condition },
              })
              reset()
              onClose()
            }}
          >
            Check card
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
