'use client'

/**
 * Left rail on the Collection page (Binders were merged in). A header with the collection totals and
 * the Add button sits on top, then Full collection, then one Binders list (system binders, a thin line, then the user's binders). On small screens the rail becomes a single dropdown.
 */
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { Layers, Plus, Settings2 } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { StorageLocationsSettings } from '@/components/settings/storage-locations-settings'
import { cn } from '@/lib/utils'
import { BottomSheet, SheetLabel, SheetRow } from '@/components/layout/BottomSheet'
import { PhoneHeader } from '@/components/layout/PageRail'
import { intentHandlers } from '@/lib/prefetch-intent'
import { binderHref, type RailItem } from './binder-rail-items'

const FULL_KEY = '__full__'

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

function RailLink({ item, active, onIntent }: { item: RailItem; active: boolean; onIntent?: (key: string | null) => void }) {
  return (
    <Link
      href={item.href}
      {...intentHandlers(onIntent && !active ? () => onIntent(item.key) : undefined)}
      scroll={false}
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

export function ManageBindersDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient()
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) void queryClient.invalidateQueries({ queryKey: ['storage'] })
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Manage binders</DialogTitle>
        </DialogHeader>
        <StorageLocationsSettings />
      </DialogContent>
    </Dialog>
  )
}

/**
 * Phone: the binder choice (Full collection, each binder with its card count, Manage binders) as one
 * block for the Collection menu sheet. Each row stacks the name and the count apart so neither runs into the other.
 */
export function BinderMenuSection({ system, custom, activeKey, fullCount, onNavigate, onManage, onIntent }: {
  system: RailItem[]
  custom: RailItem[]
  activeKey: string | null
  fullCount: number | null
  /** Called after a binder is chosen (closes the sheet). */
  onNavigate?: () => void
  /** Opens the Manage binders window (kept by the page, since this block closes with the sheet). */
  onManage: () => void
  /** Called when a binder row is pressed, hovered or focused (starts loading its rows). */
  onIntent?: (key: string | null) => void
}) {
  const router = useRouter()
  const go = (href: string) => { onNavigate?.(); router.push(href, { scroll: false }) }
  const countOf = (n: number | null) => (n !== null ? <span className="text-muted-foreground tabular-nums">{n.toLocaleString()}</span> : undefined)
  return (
    <div data-testid="binder-menu-section">
      <SheetLabel>Binder</SheetLabel>
      <SheetRow
        onClick={() => go(binderHref(null))}
        {...intentHandlers(onIntent && activeKey !== null ? () => onIntent(null) : undefined)}
        icon={<Layers className="size-4" />}
        trailing={countOf(fullCount)}
        aria-current={activeKey === null ? 'true' : undefined}
        className={activeKey === null ? 'font-semibold text-primary' : undefined}
      >
        Full collection
      </SheetRow>
      {[...system, ...custom].map((i) => (
        <SheetRow
          key={i.key}
          onClick={() => go(i.href)}
          {...intentHandlers(onIntent && i.key !== activeKey ? () => onIntent(i.key) : undefined)}
          icon={<RailIconMark item={i} />}
          trailing={countOf(i.count)}
          aria-current={i.key === activeKey ? 'true' : undefined}
          className={i.key === activeKey ? 'font-semibold text-primary' : undefined}
        >
          {i.label}
        </SheetRow>
      ))}
      <SheetRow
        onClick={() => { onNavigate?.(); onManage() }}
        icon={<Settings2 className="size-4" />}
      >
        Manage binders
      </SheetRow>
    </div>
  )
}

export function BindersRail({
  system,
  custom,
  isLoading,
  activeKey,
  fullCount,
  header,
  mobileActions,
  hidePhoneHeader = false,
  onIntent,
}: {
  system: RailItem[]
  custom: RailItem[]
  isLoading: boolean
  /** The open binder's key; null = Full collection. */
  activeKey: string | null
  /** Card count shown next to Full collection (null while unknown). */
  fullCount: number | null
  /** Rail header: title, totals and the Add button (desktop only). */
  header?: React.ReactNode
  /** Extra buttons beside the phone dropdown (Add). */
  mobileActions?: React.ReactNode
  /** The page draws its own phone header and binder menu (BinderMenuSection), so skip this one. */
  hidePhoneHeader?: boolean
  /** Called when a binder link is hovered, focused or pressed (starts loading its rows). */
  onIntent?: (key: string | null) => void
}) {
  const router = useRouter()
  const active = activeKey
  const [manageOpen, setManageOpen] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const go = (href: string) => { setSheetOpen(false); router.push(href, { scroll: false }) }
  const all = [...system, ...custom]

  const openManage = () => setManageOpen(true)

  return (
    <>
      {!hidePhoneHeader && (
        <>
      {/* Phone and small tablet: title + one binder button that opens a bottom sheet */}
      <PhoneHeader
        title="Collection"
        subtitle={fullCount !== null ? `${fullCount.toLocaleString()} cards` : undefined}
        filterLabel={all.find((i) => i.key === (active ?? FULL_KEY))?.label ?? 'Full collection'}
        filterAriaLabel="Choose a binder"
        onFilter={() => setSheetOpen(true)}
        actions={mobileActions}
      />
      <BottomSheet open={sheetOpen} onOpenChange={setSheetOpen} title="Binders" tall>
        <SheetRow
          onClick={() => go(binderHref(null))}
          trailing={<span className="text-muted-foreground tabular-nums">{fullCount?.toLocaleString()}</span>}
          aria-current={active === null ? 'true' : undefined}
          className={active === null ? 'font-semibold text-primary' : undefined}
        >
          Full collection
        </SheetRow>
        {[...system, ...custom].map((i) => (
          <SheetRow
            key={i.key}
            onClick={() => go(i.href)}
            icon={<RailIconMark item={i} />}
            trailing={i.count !== null ? <span className="text-muted-foreground tabular-nums">{i.count}</span> : undefined}
            aria-current={i.key === active ? 'true' : undefined}
            className={i.key === active ? 'font-semibold text-primary' : undefined}
          >
            {i.label}
          </SheetRow>
        ))}
        <SheetRow onClick={() => { setSheetOpen(false); openManage() }} icon={<Settings2 className="size-4" />} aria-label="Manage binders">Manage binders</SheetRow>
      </BottomSheet>
        </>
      )}

      {/* Desktop rail */}
      <nav
        aria-label="Collection and binders"
        className="hidden w-60 shrink-0 flex-col border-r md:flex"
        style={{ borderColor: 'var(--border-default)' }}
      >
        {header}
        <div className="shrink-0 px-2 pt-2">
          <Link
            href={binderHref(null)}
            scroll={false}
            {...intentHandlers(onIntent && active !== null ? () => onIntent(null) : undefined)}
            aria-current={active === null ? 'page' : undefined}
            className={cn(railItemClass(active === null), 'min-h-9')}
          >
            <Layers className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">Full collection</span>
            {fullCount !== null && <span className="shrink-0 text-[length:var(--fs-xs)] tabular-nums text-muted-foreground">{fullCount.toLocaleString()}</span>}
          </Link>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2" data-testid="rail-binders">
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
            Binders
          </SectionLabel>
          {isLoading ? (
            <Skeleton className="h-40 rounded-md" />
          ) : (
            <div className="flex flex-col gap-0.5">
              {system.map((i) => <RailLink key={i.key} item={i} active={i.key === active} onIntent={onIntent} />)}
              {custom.length > 0 && <div role="separator" className="my-1 border-t border-white/[0.07]" />}
              {custom.map((i) => <RailLink key={i.key} item={i} active={i.key === active} onIntent={onIntent} />)}
              {custom.length === 0 && (
                <p className="px-2 py-1 text-[length:var(--fs-xs)] text-muted-foreground">No binders of your own yet. Use + to make one.</p>
              )}
            </div>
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

      <ManageBindersDialog open={manageOpen} onOpenChange={setManageOpen} />
    </>
  )
}
