import { Button } from '@/components/ui/button'
import { MaterialSymbol } from '@/components/vocabulary/MaterialSymbol'
// Empty and error blocks (spec states 6 and 8). "noneSaved" = the check failed and nothing is saved; never "No combos" (D-030).
export function CombosErrorBlock({ kind, onTryAgain }: { kind: 'noneSaved' | 'empty'; onTryAgain?: () => void }) {
  if (kind === 'empty') {
    return (
      <div className="rounded-lg border border-border bg-card p-6 text-center" data-testid="combos-empty">
        <MaterialSymbol name="extension" className="text-muted-foreground" style={{ fontSize: 28, width: 28, height: 28, lineHeight: '28px' }} />
        <h3 className="mt-2 text-[length:var(--fs-lg)] font-semibold">No combos found for this deck.</h3>
        <p className="text-muted-foreground">Commander Spellbook knows no combo that uses these cards, and none that is one card away.</p>
      </div>
    )
  }
  return (
    <div role="alert" className="rounded-lg border border-border bg-card p-6 text-center" data-testid="combos-error">
      <MaterialSymbol name="error" style={{ color: 'var(--state-failed)', fontSize: 28, width: 28, height: 28, lineHeight: '28px' }} />
      <h3 className="mt-2 text-[length:var(--fs-lg)] font-semibold">Couldn&apos;t check combos</h3>
      <p className="mb-3 text-muted-foreground">Commander Spellbook didn&apos;t answer. Nothing has changed in your deck.</p>
      <Button type="button" variant="outline" className="min-h-11" onClick={onTryAgain} data-testid="combos-try-again">
        Try again
      </Button>
    </div>
  )
}
