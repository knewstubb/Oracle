import { ComboChip } from './ComboChip'
import { NameCell } from './NameCell'
export function ComboCardRow({ name, backName, status }: { name: string; backName?: string; status: 'original' | 'planned' | 'proxy' }) {
  return (
    <li className="flex min-h-11 items-start gap-2 border-t border-border/60 py-2 first:border-t-0 first:pt-0" data-testid="combo-card-row">
      <NameCell name={name} backName={backName} />
      <ComboChip kind={status} />
    </li>
  )
}
