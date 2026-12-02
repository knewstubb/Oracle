'use client'
import { Badge } from '@/components/ui/badge'
import { MaterialSymbol } from '@/components/vocabulary/MaterialSymbol'
import { cn } from '@/lib/utils'
// One status chip for a card in a combo (spec combos-tab.md section 3): outline badge with an icon and one word (D-012).
// Same look and colour tokens as the vocabulary SlotBadge. Its words differ (Planned, Open, Claimed by <deck>,
// On your Maybeboard), so it is its own small component rather than a new state on the shared badge.
export type ComboChipKind = 'original' | 'planned' | 'proxy' | 'open' | 'claimed' | 'unowned' | 'unknown' | 'maybeboard'
interface Config {
  word: string
  icon: string
  token: string
  loud: boolean
  dashed?: boolean
}
const CONFIG: Record<ComboChipKind, Config> = {
  original: { word: 'Original', icon: 'check', token: 'var(--text-secondary)', loud: false },
  planned: { word: 'Planned', icon: 'pending', token: 'var(--text-secondary)', loud: false, dashed: true },
  proxy: { word: 'Proxy', icon: 'comedy_mask', token: 'var(--state-proxy)', loud: true },
  open: { word: 'Open', icon: 'circle', token: 'var(--text-secondary)', loud: true },
  claimed: { word: 'Claimed', icon: 'lock', token: 'var(--state-unavailable)', loud: true },
  unowned: { word: 'Unowned', icon: 'do_not_disturb_on', token: 'var(--state-unowned)', loud: true },
  unknown: { word: "Couldn't check ownership", icon: 'error', token: 'var(--state-failed)', loud: true },
  maybeboard: { word: 'On your Maybeboard', icon: 'list', token: 'var(--text-secondary)', loud: false },
}
export function ComboChip({ kind, deckName, className }: { kind: ComboChipKind; deckName?: string; className?: string }) {
  const c = CONFIG[kind]
  const word = kind === 'claimed' && deckName ? `Claimed by ${deckName}` : c.word
  return (
    <Badge
      data-testid={`combo-chip-${kind}`}
      className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[length:var(--fs-xs)] font-medium', className)}
      style={{
        color: c.loud ? 'var(--text-primary)' : 'var(--text-secondary)',
        backgroundColor: 'transparent',
        border: `1px ${c.dashed ? 'dashed' : 'solid'} ${c.token}`,
      }}
    >
      <MaterialSymbol name={c.icon} style={{ color: c.token }} />
      {word}
    </Badge>
  )
}
