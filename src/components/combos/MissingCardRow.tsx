import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/vocabulary/LoadingSpinner'
import { MaterialSymbol } from '@/components/vocabulary/MaterialSymbol'
import type { Ownership } from '../../../docs/oracle/contracts/combos-and-edhrec-scores.types'
import { ComboChip } from './ComboChip'
import { NameCell } from './NameCell'
import { displayName } from './names'
export interface MissingCardRowProps {
  name: string
  backName?: string
  ownership: Ownership
  claimedBy?: string
  onMaybeboard: boolean
  /** The combo's plain-words result, for the button's spoken label. */
  comboResult: string
  adding: boolean
  /** Added to the deck by the user and not yet re-checked, or a check is running: buttons are inert. */
  inert: boolean
  onAdd: () => void
}
const SIDE_WORDS: Partial<Record<Ownership, string>> = {
  open: 'You own it, a free copy is in storage',
  proxy: 'You own a proxy, it is free',
}
export function MissingCardRow(p: MissingCardRowProps) {
  const canAdd = p.ownership === 'open' || p.ownership === 'proxy'
  const chip = p.ownership === 'unknown' ? 'unknown' : p.ownership
  return (
    <li className="-mx-1.5 flex min-h-11 flex-wrap items-start gap-2 rounded-lg bg-muted/40 px-1.5 py-2" data-testid="combo-missing-row">
      <NameCell name={p.name} backName={p.backName} tag="Missing" />
      <div className="flex flex-wrap items-center justify-end gap-2">
        {p.onMaybeboard && <ComboChip kind="maybeboard" />}
        <ComboChip kind={chip} deckName={p.claimedBy} />
        {SIDE_WORDS[p.ownership] && <span className="text-[length:var(--fs-sm)] text-muted-foreground">{SIDE_WORDS[p.ownership]}</span>}
        {canAdd && (
          <Button
            type="button"
            variant="outline"
            className="min-h-11 gap-1.5"
            disabled={p.adding || p.inert}
            onClick={p.onAdd}
            aria-label={`Add ${displayName(p.name, p.backName)} to deck, for the combo ${p.comboResult}`}
            data-testid="combo-add-to-deck"
          >
            {p.adding ? <LoadingSpinner className="size-3.5" /> : <MaterialSymbol name="add" />}
            {p.adding ? 'Adding…' : 'Add to deck'}
          </Button>
        )}
      </div>
    </li>
  )
}
