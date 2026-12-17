'use client'

/**
 * The shared card table used by the deck List view and the Binders page: a collapsible
 * section with an uppercase "TITLE (count)" header and compact rows. Row and header
 * heights come from the --card-list-row-h token so both screens line up exactly.
 */
import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { CARD_SURFACE_CLASS, CARD_SURFACE_STYLE } from '@/lib/ui-tokens'

/** Class for one card row. Every card-list row uses this so heights and dividers match. */
export const CARD_LIST_ROW_CLASS =
  'group relative flex min-h-[var(--card-list-row-h)] items-center gap-2 px-3 transition-colors hover:bg-white/[0.03] border-b border-[rgba(255,255,255,0.04)] last:border-b-0'

/** Class for the stack of sections. */
export const CARD_LIST_STACK_CLASS = 'flex flex-col gap-[var(--card-list-section-gap)]'

export const slugifyGroup = (name: string) => name.toLowerCase().replace(/\s+/g, '-')

export interface CardListSectionProps {
  title: string
  count: number
  /** Prefix for the section element ids: `${idPrefix}-${slug}` and `${idPrefix}-content-${slug}`. */
  idPrefix?: string
  defaultCollapsed?: boolean
  /** Extra controls on the right of the header, shown only while the section is open. */
  headerActions?: React.ReactNode
  /** Controls shown just left of the collapse caret (always visible, e.g. a switch). */
  headerControls?: React.ReactNode
  /** Phone only: drop the bottom border and the padding under the last row. */
  flushEndOnMobile?: boolean
  children: React.ReactNode
}

export function CardListSection({
  title,
  count,
  idPrefix = 'category',
  defaultCollapsed = false,
  headerActions,
  headerControls,
  flushEndOnMobile = false,
  children,
}: CardListSectionProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  const slug = slugifyGroup(title)
  const contentId = `${idPrefix}-content-${slug}`
  const caret = collapsed ? (
    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground max-md:size-3" aria-hidden="true" />
  ) : (
    <ChevronDown className="size-3.5 shrink-0 text-muted-foreground max-md:size-3" aria-hidden="true" />
  )

  return (
    <section id={`${idPrefix}-${slug}`} className={`${CARD_SURFACE_CLASS} max-md:rounded-none max-md:border-x-0${flushEndOnMobile ? ' max-md:border-b-0' : ''}`} style={CARD_SURFACE_STYLE}>
      <div
        className="flex min-h-[var(--card-list-row-h)] w-full items-center gap-2 border-b px-3 transition-colors"
        style={{ borderColor: collapsed ? 'transparent' : 'var(--border-default)' }}
      >
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="flex flex-1 items-center gap-2 text-left hover:opacity-80"
          aria-expanded={!collapsed}
          aria-controls={contentId}
        >
          <span className="text-[length:var(--fs-sm)] font-medium uppercase tracking-wide text-muted-foreground">
            {title} ({count})
          </span>
          <span className="flex-1" />
          {!headerControls && caret}
        </button>
        {headerControls && (
          <>
            {headerControls}
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => setCollapsed((v) => !v)}
              className="flex items-center self-stretch hover:opacity-80"
            >
              {caret}
            </button>
          </>
        )}
        {!collapsed && headerActions}
      </div>

      {!collapsed && (
        <div id={contentId} role="list" aria-label={`${title} cards`} className={`flex flex-col py-1${flushEndOnMobile ? ' max-md:pb-0' : ''}`}>
          {children}
        </div>
      )}
    </section>
  )
}
