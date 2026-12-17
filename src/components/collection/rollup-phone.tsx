import { AlertTriangle, Check } from 'lucide-react'

/** "1 proxy · 6 in decks": the one-line summary under a card name on phones (the owned count has its own leading column). */
export function rollupSummaryText(proxy: number, allocated: number): string {
  return [proxy > 0 ? `${proxy} proxy` : null, `${allocated} in decks`].filter(Boolean).join(' · ')
}

/** Amber "Short N" tag when decks want more real copies than you own, a quiet tick otherwise. */
export function ShortTag({ shortfall }: { shortfall: number }) {
  if (shortfall > 0) {
    return (
      <span
        className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[length:var(--fs-xs)] font-medium"
        style={{ color: 'var(--status-over)', background: 'rgba(245,158,11,0.14)' }}
      >
        <AlertTriangle className="size-3" aria-hidden="true" />Short {shortfall}
      </span>
    )
  }
  return <Check className="size-4 shrink-0 text-muted-foreground" aria-label="Enough copies" />
}

/** Owned / Proxy / Allocated / Short in four tiles, used at the top of the phone card sheet. */
export function CardStatGrid({ owned, proxy, allocated, shortfall }: { owned: number; proxy: number; allocated: number; shortfall: number }) {
  const tiles: Array<[string, number, boolean]> = [['Owned', owned, false], ['Proxy', proxy, false], ['Allocated', allocated, false], ['Short', shortfall, shortfall > 0]]
  return (
    <div className="grid grid-cols-4 gap-2" data-testid="card-stat-grid">
      {tiles.map(([label, value, warn]) => (
        <div
          key={label}
          className="rounded-lg border border-[var(--border-default)] px-1 py-2 text-center"
          style={warn ? { color: 'var(--status-over)', borderColor: 'var(--status-over)' } : undefined}
        >
          <div className="text-[length:var(--fs-lg)] font-semibold tabular-nums">{value}</div>
          <div className="text-[length:var(--fs-xs)] text-muted-foreground">{label}</div>
        </div>
      ))}
    </div>
  )
}
