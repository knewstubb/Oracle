'use client'

/**
 * The standard page layout shared by every page: a side rail (title at the top, lined up with the nav logo,
 * then the page's groups/sections) beside the main area. On phones the rail becomes one dropdown.
 * Also holds the shared compact control bar, search box and sticky footer so pages look and size alike.
 */
import { Fragment } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Search } from 'lucide-react'
import { PendingChip } from '@/components/connector/PendingChip'
import { SectionLabel, railItemClass } from '@/components/storage/BindersRail'
import { cn } from '@/lib/utils'

export interface PageRailItem {
  key: string
  label: string
  count?: number | null
  icon?: React.ReactNode
  /** Navigates to another address; without it the item calls onSelect. */
  href?: string
}

export interface PageRailGroup {
  label?: string
  items: PageRailItem[]
}

/** Title block at the top of the rail. Sits on the same line as the nav logo (--rail-top). */
export function RailHeader({ title, subtitle, actions, subtitleTestId }: {
  title: string
  subtitle?: React.ReactNode
  actions?: React.ReactNode
  subtitleTestId?: string
}) {
  return (
    <div className="px-2 pb-3 pt-[var(--rail-top)]">
      <div className="flex h-8 items-center">
        <h1 className="text-[length:var(--fs-lg)] font-semibold">{title}</h1>
      </div>
      {subtitle && (
        <p className="mt-0.5 text-[length:var(--fs-xs)] text-muted-foreground" data-testid={subtitleTestId}>{subtitle}</p>
      )}
      {actions && <div className="mt-2 flex flex-wrap gap-1.5">{actions}</div>}
      <div className="mt-2 min-w-0 empty:hidden"><PendingChip /></div>
    </div>
  )
}

export function PageRail({
  title,
  subtitle,
  subtitleTestId,
  actions,
  groups,
  activeKey,
  onSelect,
  ariaLabel,
  mobileActions,
  children,
}: {
  title: string
  subtitle?: React.ReactNode
  subtitleTestId?: string
  actions?: React.ReactNode
  groups: PageRailGroup[]
  activeKey: string | null
  onSelect?: (key: string) => void
  ariaLabel: string
  /** Extra buttons beside the phone dropdown. */
  mobileActions?: React.ReactNode
  /** Extra rail content below the groups (desktop only). */
  children?: React.ReactNode
}) {
  const router = useRouter()
  const all = groups.flatMap((g) => g.items)

  const choose = (key: string) => {
    const item = all.find((i) => i.key === key)
    if (!item) return
    if (item.href) router.push(item.href, { scroll: false })
    else onSelect?.(key)
  }

  return (
    <>
      {/* Phone and small tablet: one dropdown instead of the rail */}
      <div className="flex items-center gap-2 border-b px-4 py-2 md:hidden" style={{ borderColor: 'var(--border-default)' }}>
        <select
          aria-label={`Choose: ${title}`}
          className="min-h-11 min-w-0 flex-1 rounded-md border border-[var(--border-default)] bg-card px-2 text-[length:var(--fs-sm)]"
          value={activeKey ?? ''}
          onChange={(e) => choose(e.target.value)}
        >
          {groups.map((g, gi) => {
            const options = g.items.map((i) => (
              <option key={i.key} value={i.key}>{i.label}{typeof i.count === 'number' ? ` (${i.count.toLocaleString()})` : ''}</option>
            ))
            return g.label ? <optgroup key={gi} label={g.label}>{options}</optgroup> : <Fragment key={gi}>{options}</Fragment>
          })}
        </select>
        {mobileActions}
      </div>

      <nav aria-label={ariaLabel} className="hidden w-60 shrink-0 flex-col border-r md:flex" style={{ borderColor: 'var(--border-default)' }}>
        <RailHeader title={title} subtitle={subtitle} subtitleTestId={subtitleTestId} actions={actions} />
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {groups.map((g, gi) => (
            <div key={gi}>
              {g.label ? <SectionLabel>{g.label}</SectionLabel> : <div className="pt-1" />}
              <div className="flex flex-col gap-0.5">
                {g.items.map((i) => {
                  const active = i.key === activeKey
                  const body = (
                    <>
                      {i.icon}
                      <span className="min-w-0 flex-1 truncate">{i.label}</span>
                      {typeof i.count === 'number' && (
                        <span className="shrink-0 text-[length:var(--fs-xs)] tabular-nums text-muted-foreground">{i.count.toLocaleString()}</span>
                      )}
                    </>
                  )
                  return i.href ? (
                    <Link key={i.key} href={i.href} scroll={false} aria-current={active ? 'page' : undefined} className={railItemClass(active)}>{body}</Link>
                  ) : (
                    <button
                      key={i.key}
                      type="button"
                      aria-current={active ? 'true' : undefined}
                      onClick={() => onSelect?.(i.key)}
                      className={cn(railItemClass(active), 'w-full text-left')}
                    >
                      {body}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
          {children}
        </div>
      </nav>
    </>
  )
}

/** Rail on the left, page content on the right (stacked on phones). Fills the area beside the icon nav. */
export function PageShell({ rail, children }: { rail: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--bg-canvas)] md:flex-row">
      {rail}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
    </div>
  )
}

/** The one compact control bar. */
export function PageBar({ children, className, ...rest }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex min-h-10 shrink-0 flex-wrap items-center gap-2 px-4 py-1.5', className)}
      style={{ borderBottom: '0.5px solid rgba(255,255,255,0.06)' }}
      {...rest}
    >
      {children}
    </div>
  )
}

/** Search box sized and styled like the Collection bar's. */
export function BarSearch({ value, onChange, placeholder = 'Search…', label }: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  label: string
}) {
  return (
    <div className="relative w-full flex-1 sm:w-auto sm:max-w-[240px]">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-[13px] -translate-y-1/2" style={{ color: 'rgba(255,255,255,0.25)' }} aria-hidden="true" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="h-7 w-full rounded-md px-2.5 pl-[30px] text-[length:var(--fs-sm)] text-white placeholder:text-[rgba(255,255,255,0.2)]"
        style={{ background: 'rgba(255,255,255,0.05)', border: '0.5px solid rgba(255,255,255,0.1)' }}
      />
    </div>
  )
}

/** Sticky footer line at the bottom of the main area (counts, totals). */
export function PageFooter({ children, ...rest }: React.ComponentProps<'div'>) {
  return (
    <div
      className="flex shrink-0 items-center gap-2 border-t px-4 py-1.5 text-[length:var(--fs-xs)] tabular-nums text-muted-foreground"
      style={{ borderColor: 'var(--border-default)' }}
      {...rest}
    >
      {children}
    </div>
  )
}
