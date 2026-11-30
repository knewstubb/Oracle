import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/vocabulary/LoadingSpinner'
import { MaterialSymbol } from '@/components/vocabulary/MaterialSymbol'
import { checkedLabel } from './names'
export type CombosBarStatus = 'idle' | 'checking' | 'updating' | 'outOfDate'
export interface CombosTopBarProps {
  /** null while the very first check runs. */
  checkedAt: string | null
  status: CombosBarStatus
  onCheckAgain: () => void
  onTryAgain: () => void
}
export function CombosTopBar({ checkedAt, status, onCheckAgain, onTryAgain }: CombosTopBarProps) {
  const date = checkedAt ? checkedLabel(checkedAt) : ''
  const busy = status === 'checking' || status === 'updating'
  return (
    <div className="mb-1">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="min-w-40 flex-1 text-[length:var(--fs-lg)] font-semibold">Combos</h3>
        <span className="flex items-center gap-1.5 text-[length:var(--fs-sm)] text-muted-foreground" data-testid="combos-checked">
          {status === 'outOfDate' && (
            <span data-testid="combos-out-of-date" className="inline-flex items-center gap-1">
              <MaterialSymbol name="history" style={{ color: 'var(--signal-warning)' }} />
              Out of date ·{' '}
            </span>
          )}
          {status === 'checking' && (checkedAt ? `Checked ${date}` : 'Checking…')}
          {status === 'updating' && `Updating… Last checked ${date}`}
          {(status === 'idle' || status === 'outOfDate') && date && `Checked ${date}`}
        </span>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          aria-disabled={busy}
          onClick={() => {
            if (busy) return
            if (status === 'outOfDate') onTryAgain()
            else onCheckAgain()
          }}
          data-testid="combos-check-again"
        >
          {busy && <LoadingSpinner className="size-3.5" />}
          {status === 'checking' ? 'Checking…' : status === 'outOfDate' ? 'Try again' : 'Check again'}
        </Button>
      </div>
      <p className="mb-3 text-[length:var(--fs-sm)] text-muted-foreground">
        <a href="https://commanderspellbook.com" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
          Combos from Commander Spellbook
        </a>
      </p>
    </div>
  )
}
