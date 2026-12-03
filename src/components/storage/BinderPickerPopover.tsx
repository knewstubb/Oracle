'use client'

/** Small "pick a binder" popover used by Move, Put in a binder and Found it (row and bulk bar). */
import { useState } from 'react'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import type { OverviewLocation } from './binder-rail-items'

export const ACTION_BUTTON_CLASS =
  'inline-flex h-7 shrink-0 items-center rounded-md border border-[var(--border-default)] px-2 text-[length:var(--fs-xs)] font-medium text-foreground transition-colors hover:bg-white/[0.06] disabled:opacity-50 max-sm:min-h-11'

export interface BinderPickerExtra { key: string; label: string }

export function BinderPickerPopover({
  label,
  ariaLabel,
  binders,
  extras = [],
  disabled,
  onPickBinder,
  onPickExtra,
}: {
  label: string
  ariaLabel: string
  binders: readonly OverviewLocation[]
  /** Extra entries above the binders, e.g. "In your hand" for Found it. */
  extras?: readonly BinderPickerExtra[]
  disabled?: boolean
  onPickBinder: (locationId: number) => void
  onPickExtra?: (key: string) => void
}) {
  const [open, setOpen] = useState(false)
  const item = 'flex w-full items-center px-3 py-2 text-left text-[length:var(--fs-sm)] transition-colors hover:bg-[rgba(255,255,255,0.05)]'
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<button type="button" className={ACTION_BUTTON_CLASS} aria-label={ariaLabel} disabled={disabled}>{label}</button>} />
      <PopoverContent align="end" sideOffset={4} className="w-[240px] p-0">
        <div className="max-h-[260px] overflow-y-auto py-1" role="menu" aria-label={ariaLabel}>
          {extras.map((e) => (
            <button key={e.key} type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onPickExtra?.(e.key) }}>{e.label}</button>
          ))}
          {binders.length === 0 && extras.length === 0 && (
            <p className="p-3 text-[length:var(--fs-sm)] text-muted-foreground">No other binders.</p>
          )}
          {binders.map((b) => (
            <button key={b.id} type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onPickBinder(b.id) }}>
              <span className="truncate">{b.name}</span>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
