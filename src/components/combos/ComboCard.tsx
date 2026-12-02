import type { ReactNode } from 'react'
import { MaterialSymbol } from '@/components/vocabulary/MaterialSymbol'
export function ComboCard({ result, variant, children }: { result: string; variant: 'inDeck' | 'oneAway'; children: ReactNode }) {
  const label = `${result}, ${variant === 'inDeck' ? 'in your deck' : 'one card away'}`
  return (
    <section className="mb-2 rounded-lg border border-border p-3" aria-label={label} data-testid="combo-card">
      <h4 tabIndex={-1} className="mb-2 flex items-center gap-2 text-[length:var(--fs-md)] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <MaterialSymbol name="extension" className="text-muted-foreground" />
        {result || 'Combo'}
      </h4>
      <ul className="m-0 list-none p-0">{children}</ul>
    </section>
  )
}
