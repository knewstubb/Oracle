'use client'

/**
 * Left rail on the Binders page. System binders are pinned at the top and never scroll away;
 * custom binders scroll underneath. On small screens the rail becomes a single dropdown.
 */
import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { Plus, Settings2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { StorageLocationsSettings } from '@/components/settings/storage-locations-settings'
import { cn } from '@/lib/utils'
import type { RailItem } from './binder-rail-items'

export function activeRailKey(pathname: string | null): string | null {
  const m = /^\/storage\/([^/]+)/.exec(pathname ?? '')
  return m ? m[1] : null
}

function RailIconMark({ item }: { item: RailItem }) {
  switch (item.kind) {
    case 'hand':
      return <span className="w-3 text-center text-[length:var(--fs-xs)] text-[var(--status-in-hand,#9D8DF1)]" aria-hidden="true">✋</span>
    case 'missing':
      return <span className="w-3 text-center text-[length:var(--fs-xs)] text-amber-300" aria-hidden="true">⚠</span>
    case 'none':
      return <span className="size-3 shrink-0 rounded-full border border-dashed border-muted-foreground" aria-hidden="true" />
    default:
      return item.color
        ? <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />
        : <span className="size-3 shrink-0 rounded-full border border-muted-foreground" aria-hidden="true" />
  }
}

export function railItemClass(active: boolean): string {
  return cn(
    'flex min-h-[var(--card-list-row-h)] items-center gap-2 rounded-md px-2 text-[length:var(--fs-sm)] transition-colors',
    active ? 'bg-white/[0.08] font-medium text-foreground' : 'text-muted-foreground hover:bg-white/[0.04] hover:text-foreground',
  )
}

function RailLink({ item, active }: { item: RailItem; active: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={railItemClass(active)}
    >
      <RailIconMark item={item} />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.count !== null && <span className="shrink-0 text-[length:var(--fs-xs)] tabular-nums text-muted-foreground">{item.count}</span>}
    </Link>
  )
}

export function SectionLabel({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between px-2 pb-1 pt-3">
      <span className="text-[length:var(--fs-xs)] font-medium uppercase tracking-wide text-muted-foreground">{children}</span>
      {action}
    </div>
  )
}

export function BindersRail({ system, custom, isLoading }: { system: RailItem[]; custom: RailItem[]; isLoading: boolean }) {
  const pathname = usePathname()
  const router = useRouter()
  const active = activeRailKey(pathname)
  const [manageOpen, setManageOpen] = useState(false)
  const queryClient = useQueryClient()
  const all = [...system, ...custom]

  const openManage = () => setManageOpen(true)
  const onManageChange = (open: boolean) => {
    setManageOpen(open)
    if (!open) void queryClient.invalidateQueries({ queryKey: ['storage'] })
  }

  return (
    <>
      {/* Phone and small tablet: one dropdown instead of the rail */}
      <div className="flex items-center gap-2 border-b px-4 py-2 md:hidden" style={{ borderColor: 'var(--border-default)' }}>
        <select
          aria-label="Choose a binder"
          className="min-h-11 min-w-0 flex-1 rounded-md border border-[var(--border-default)] bg-card px-2 text-[length:var(--fs-sm)]"
          value={active ?? ''}
          onChange={(e) => {
            const item = all.find((i) => i.key === e.target.value)
            if (item) router.push(item.href)
          }}
        >
          {active === null && <option value="">Choose a binder…</option>}
          <optgroup label="System">
            {system.map((i) => <option key={i.key} value={i.key}>{i.label}{i.count !== null ? ` (${i.count})` : ''}</option>)}
          </optgroup>
          {custom.length > 0 && (
            <optgroup label="Your binders">
              {custom.map((i) => <option key={i.key} value={i.key}>{i.label} ({i.count})</option>)}
            </optgroup>
          )}
        </select>
        <button
          type="button"
          onClick={openManage}
          className="flex min-h-11 items-center justify-center rounded-md border border-[var(--border-default)] px-3 text-muted-foreground hover:text-foreground"
          aria-label="Manage binders"
        >
          <Settings2 className="size-4" aria-hidden="true" />
        </button>
      </div>

      {/* Desktop rail */}
      <nav
        aria-label="Binders"
        className="hidden w-60 shrink-0 flex-col border-r md:flex"
        style={{ borderColor: 'var(--border-default)' }}
      >
        <div className="shrink-0 px-2 pb-2" data-testid="rail-system">
          <SectionLabel>System</SectionLabel>
          {isLoading
            ? <Skeleton className="h-32 rounded-md" />
            : <div className="flex flex-col gap-0.5">{system.map((i) => <RailLink key={i.key} item={i} active={i.key === active} />)}</div>}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto border-t px-2 pb-2" style={{ borderColor: 'var(--border-default)' }} data-testid="rail-custom">
          <SectionLabel
            action={(
              <button
                type="button"
                onClick={openManage}
                className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"
                aria-label="New binder"
                title="New binder"
              >
                <Plus className="size-3.5" aria-hidden="true" />
              </button>
            )}
          >
            Your binders
          </SectionLabel>
          {isLoading ? (
            <Skeleton className="h-24 rounded-md" />
          ) : custom.length === 0 ? (
            <p className="px-2 py-1 text-[length:var(--fs-xs)] text-muted-foreground">No binders yet. Use + to make one.</p>
          ) : (
            <div className="flex flex-col gap-0.5">{custom.map((i) => <RailLink key={i.key} item={i} active={i.key === active} />)}</div>
          )}
        </div>

        <div className="shrink-0 border-t p-2" style={{ borderColor: 'var(--border-default)' }}>
          <button
            type="button"
            onClick={openManage}
            className="flex min-h-[var(--card-list-row-h)] w-full items-center gap-2 rounded-md px-2 text-[length:var(--fs-sm)] text-muted-foreground hover:bg-white/[0.04] hover:text-foreground"
          >
            <Settings2 className="size-3.5" aria-hidden="true" />
            Manage binders
          </button>
        </div>
      </nav>

      <Dialog open={manageOpen} onOpenChange={onManageChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Manage binders</DialogTitle>
          </DialogHeader>
          <StorageLocationsSettings />
        </DialogContent>
      </Dialog>
    </>
  )
}
