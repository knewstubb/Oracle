'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { ChevronUp, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { truncateName, formatPrice } from '@/lib/collection-printing-utils'
import { frontFace, parseTypeLine } from '@/lib/type-line'
import type { PrintingRowResponse } from '@/lib/collection-printing-utils'
import type { PrintingSortField, SortDirection } from '@/lib/collection-filters'
import { useIsMobile } from '@/hooks/useIsMobile'
import { LIST_HEADER_BACKGROUND } from '@/lib/ui-tokens'
import { LoadMoreSentinel } from '@/components/LoadMoreSentinel'
import { MobileCardPreview } from '@/components/MobileCardPreview'
import {
  showCardPreview,
  updateCardPreviewPosition,
  hideCardPreview,
} from '@/components/CardHoverPreview'

/* ─── Types ─────────────────────────────────────────────────────────── */

export interface PrintingListViewProps {
  rows: PrintingRowResponse[]
  sortField: PrintingSortField
  sortDirection: SortDirection
  onSort: (field: PrintingSortField) => void
  /** Roll up on: each row is one card (all printings combined) and the price column is the total value. */
  rolledUp?: boolean
  /** Lazy loading: more rows exist on the server; the sentinel under the list asks for the next batch near the bottom. */
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => unknown
  /** Compact rows: shorter rows so more fit on screen. */
  compact?: boolean
  /** Ticked rows (keys from printingRowKey). Checkboxes work only when onToggleRow is given. */
  selectedKeys?: ReadonlySet<string>
  onToggleRow?: (row: PrintingRowResponse) => void
  /** Header checkbox: tick or untick every loaded row. */
  onToggleAll?: () => void
  /** The row's actions menu (shown at the right end of each row). */
  renderRowActions?: (row: PrintingRowResponse) => React.ReactNode
}

/** Stable key for a list row (also the selection key). */
export function printingRowKey(row: PrintingRowResponse): string {
  return `${row.id}-${row.isFoil}-${row.isProxy}`
}

/* ─── Column Widths ─────────────────────────────────────────────────── */

// Name has priority: group 1 keeps a minimum width (NAME_GROUP) and takes 3x the
// spare space; every other column shrinks, truncates or hides first.
// Group 1: Checkbox + Qty + Name (flex-[3], min width, inner gap-4)
// Group 2: Rarity + Set (flex-1, shrinks and truncates)
// Type: 120px, hidden below xl
// Group 3: Price + Added (Added hidden below lg)
// Actions: 40px standalone
// Outer gap between groups: gap-6 = 24px
const COL = {
  checkbox: 'w-6',      // 24px
  qty: 'w-6',           // 24px
  rarity: 'w-10',       // 40px
  type: 'w-[120px]',    // 120px
  price: 'w-12',        // 48px
  added: 'w-20',        // 80px
  actions: 'w-10',      // 40px
} as const
const NAME_GROUP = 'min-w-[260px]' // checkbox 24 + qty 24 + gaps 32 + name >= 180
/* ─── SortableHeader ────────────────────────────────────────────────── */

function SortableHeader({
  label,
  field,
  align,
  className,
  shrink = true,
  sortField,
  sortDirection,
  onSort,
  suffix,
}: {
  label: string
  field: PrintingSortField | null
  align: 'left' | 'center' | 'right'
  className: string
  shrink?: boolean
  sortField: PrintingSortField
  sortDirection: SortDirection
  onSort: (field: PrintingSortField) => void
  suffix?: React.ReactNode
}) {
  const isSortable = field !== null
  const isActive = isSortable && field === sortField

  const content = (
    <span className={cn('inline-flex items-center gap-0.5', align === 'right' && 'justify-end', align === 'center' && 'justify-center')}>
      {label}
      {isActive && (
        sortDirection === 'asc' ? (
          <ChevronUp className="size-3" aria-label="Sorted ascending" />
        ) : (
          <ChevronDown className="size-3" aria-label="Sorted descending" />
        )
      )}
      {suffix}
    </span>
  )

  const baseClasses = cn(
    className,
    shrink && 'shrink-0',
    'text-[length:var(--fs-xs)] font-medium uppercase tracking-wider',
    align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'
  )

  if (!isSortable) {
    return (
      <span className={baseClasses} style={{ color: 'rgba(255,255,255,0.25)' }}>
        {label}
      </span>
    )
  }

  return (
    <button
      type="button"
      onClick={() => onSort(field!)}
      className={cn(baseClasses, 'cursor-pointer transition-colors hover:text-white/50')}
      style={{ color: isActive ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.25)' }}
      aria-label={`Sort by ${label}${isActive ? `, currently ${sortDirection === 'asc' ? 'ascending' : 'descending'}` : ''}`}
    >
      {content}
    </button>
  )
}

/**
 * Formats a date as short date with year (e.g. "Jul 15, 2024")
 */
function formatShortDate(iso: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (isNaN(date.getTime())) return '—'
  const month = date.toLocaleString('en-US', { month: 'short' })
  const day = date.getDate()
  const year = date.getFullYear()
  return `${month} ${day}, ${year}`
}

/**
 * Extracts a short type from a full type line.
 * E.g. "Legendary Creature — Human Wizard" → "Creature"
 *      "Instant" → "Instant"
 *      "Artifact Creature — Golem" → "Artifact Creature" (all front-face card types)
 */
function shortType(typeLine: string | null): string {
  if (!typeLine) return '—'
  // Every card type of the front face, in rules order ("Artifact Creature"), subtypes left out
  const types = frontFace(parseTypeLine(typeLine)).cardTypes
  return types.length > 0 ? types.join(' ') : '—'
}

/* ─── PrintingListView ──────────────────────────────────────────────── */

export function PrintingListView({
  rows,
  sortField,
  sortDirection,
  onSort,
  rolledUp = false,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  compact = false,
  selectedKeys,
  onToggleRow,
  onToggleAll,
  renderRowActions,
}: PrintingListViewProps) {
  const selectable = Boolean(onToggleRow)
  const selectedCount = selectedKeys?.size ?? 0
  const allSelected = selectable && rows.length > 0 && rows.every((r) => selectedKeys?.has(printingRowKey(r)))
  const nameText = compact ? 'text-[length:var(--fs-sm)]' : 'text-[length:var(--fs-base)]'
  const priceLabel = rolledUp ? 'Value' : 'Price'
  const isMobile = useIsMobile()
  
  // Mobile preview state
  const [previewCard, setPreviewCard] = useState<{ name: string; scryfallId: string | null } | null>(null)
  
  // Track active hover state via ref (no React state = no rerenders)
  const activeHoverRef = useRef<string | null>(null)

  const handleMouseEnter = useCallback((e: React.MouseEvent, row: PrintingRowResponse) => {
    if (row.scryfallPrintingId) {
      activeHoverRef.current = row.scryfallPrintingId
      showCardPreview(row.scryfallPrintingId, row.cardName, e.clientX, e.clientY)
    }
  }, [])

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (activeHoverRef.current) {
      updateCardPreviewPosition(e.clientX, e.clientY)
    }
  }, [])

  const handleMouseLeave = useCallback(() => {
    activeHoverRef.current = null
    hideCardPreview()
  }, [])
  
  // Mobile tap handler
  const handleTap = useCallback((row: PrintingRowResponse) => {
    setPreviewCard({
      name: row.cardName,
      scryfallId: row.scryfallPrintingId,
    })
  }, [])

  // Virtualization
  const parentRef = useRef<HTMLDivElement>(null)
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (isMobile ? (compact ? 40 : 48) : compact ? 32 : 44),
    overscan: 20,
  })
  useEffect(() => {
    rowVirtualizer.measure()
  }, [compact, isMobile, rowVirtualizer])

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Table header */}
      <div
        className={cn(
          "flex shrink-0 items-center px-4 py-2 [scrollbar-gutter:stable] overflow-y-hidden",
          isMobile ? "gap-3" : "gap-6"
        )}
        data-testid="printing-list-header"
        style={{ background: LIST_HEADER_BACKGROUND, borderBottom: '0.5px solid rgba(255,255,255,0.07)' }}
      >
        {isMobile ? (
          /* Mobile header: QTY | NAME | PRICE */
          <>
            <SortableHeader label="Qty" field="quantity" align="center" className="w-8 shrink-0" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <SortableHeader label="Name" field="cardName" align="left" className="flex-1 min-w-0" shrink={false} sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <SortableHeader label={priceLabel} field="price" align="right" className="w-14 shrink-0" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
          </>
        ) : (
          /* Desktop header: full layout */
          <>
            {/* Group 1: Checkbox + Qty + Name (FLEX) */}
            <div className={cn('flex flex-[3] items-center gap-4', NAME_GROUP)}>
              <div className={cn(COL.checkbox, 'shrink-0 flex items-center justify-center')}>
                {selectable && (
                  <input
                    type="checkbox"
                    className="size-3.5 rounded border-[rgba(255,255,255,0.1)] bg-transparent opacity-30 checked:opacity-100 hover:opacity-60 transition-opacity accent-[var(--accent-primary)]"
                    aria-label="Select all"
                    checked={allSelected}
                    ref={(el) => { if (el) el.indeterminate = !allSelected && selectedCount > 0 }}
                    onChange={() => onToggleAll?.()}
                  />
                )}
              </div>
              <SortableHeader label="Qty" field="quantity" align="center" className={COL.qty} sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
              <SortableHeader label="Name" field="cardName" align="left" className="flex-1 min-w-0" shrink={false} sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            </div>

            {/* Group 2: Rarity + Set (FLEX) */}
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <SortableHeader label="Rarity" field="rarity" align="center" className={COL.rarity} sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
              <SortableHeader label="Set" field="setCode" align="left" className="flex-1 min-w-0" shrink={false} sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            </div>

            {/* Type (hidden below xl) */}
            <div className="hidden w-[120px] shrink-0 xl:block">
              <SortableHeader label="Type" field={null} align="left" className={COL.type} sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            </div>
            {/* Group 3: Price + Added (Added hidden below lg) */}
            <div className="flex shrink-0 items-center gap-6">
              <SortableHeader label={priceLabel} field="price" align="right" className={COL.price} sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
              <div className="hidden w-20 shrink-0 lg:block">
                <SortableHeader label="Added" field={null} align="left" className={COL.added} sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
              </div>
            </div>
            {/* Actions (standalone 40px) */}
            <div className={cn(COL.actions, 'shrink-0')} aria-hidden="true" />
          </>
        )}
      </div>

      {/* Virtualized rows */}
      <div ref={parentRef} className="min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        {rows.length === 0 ? (
          <div className="flex items-center justify-center py-16 text-[length:var(--fs-sm)]" style={{ color: 'rgba(255,255,255,0.25)' }}>
            No cards match your filters.
          </div>
        ) : (
          <div style={{ height: `${rowVirtualizer.getTotalSize()}px`, width: '100%', position: 'relative' }}>
            {rowVirtualizer.getVirtualItems().map((virtualRow) => {
              const row = rows[virtualRow.index]
              
              if (isMobile) {
                // Mobile row: QTY | NAME (tappable) | PRICE
                return (
                  <div
                    key={printingRowKey(row)}
                    className={cn(
                      'absolute left-0 flex w-full items-center gap-3 px-4 active:bg-[rgba(255,255,255,0.04)]',
                      row.isProxy && 'opacity-60'
                    )}
                    style={{
                      height: `${virtualRow.size}px`,
                      top: `${virtualRow.start}px`,
                      borderBottom: '0.5px solid rgba(255,255,255,0.04)',
                      borderLeft: row.isProxy ? '2px dashed rgba(255,255,255,0.15)' : '2px solid transparent',
                    }}
                    onClick={() => handleTap(row)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && handleTap(row)}
                  >
                    {/* Quantity */}
                    <span className={cn('w-8 shrink-0 text-center tabular-nums', nameText)} style={{ color: 'rgba(255,255,255,0.5)' }}>
                      {row.quantity}
                    </span>

                    {/* Name (full width, truncated) */}
                    <span className={cn('flex-1 min-w-0 truncate', nameText)}>
                      <span style={{ color: 'var(--color-primary-text)', fontWeight: 500 }}>
                        {row.cardName}
                      </span>
                      {row.isProxy && (
                        <span className="ml-1.5 text-[9px] uppercase" style={{ color: 'rgba(255,255,255,0.3)' }}>proxy</span>
                      )}
                    </span>

                    {/* Price */}
                    <span
                      className="w-14 shrink-0 text-right text-[length:var(--fs-sm)] tabular-nums"
                      style={{ color: row.price === null ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.5)' }}
                    >
                      {formatPrice(row.price)}
                    </span>
                    {renderRowActions && (
                      <span className="shrink-0" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                        {renderRowActions(row)}
                      </span>
                    )}
                  </div>
                )
              }
              
              // Desktop row: full layout
              return (
                <div
                  key={printingRowKey(row)}
                  data-selected={selectedKeys?.has(printingRowKey(row)) || undefined}
                  className={cn(
                    'group absolute left-0 flex w-full items-center gap-6 px-4 transition-colors hover:bg-[rgba(255,255,255,0.02)] data-[selected]:bg-[rgba(113,56,204,0.08)]',
                    row.isProxy && 'opacity-60'
                  )}
                  style={{
                    height: `${virtualRow.size}px`,
                    top: `${virtualRow.start}px`,
                    borderBottom: '0.5px solid rgba(255,255,255,0.04)',
                    borderLeft: row.isProxy ? '2px dashed rgba(255,255,255,0.15)' : '2px solid transparent',
                  }}
                >
                  {/* Group 1: Checkbox + Qty + Name (FLEX) */}
                  <div className={cn('flex flex-[3] items-center gap-4', NAME_GROUP)}>
                    <span className={cn(COL.checkbox, 'shrink-0 flex items-center justify-center')}>
                      {selectable && (
                        <input
                          type="checkbox"
                          className="size-3.5 rounded border-[rgba(255,255,255,0.1)] bg-transparent opacity-30 checked:opacity-100 hover:opacity-60 transition-opacity accent-[var(--accent-primary)]"
                          aria-label={`Select ${row.cardName}`}
                          checked={selectedKeys?.has(printingRowKey(row)) ?? false}
                          onChange={() => onToggleRow?.(row)}
                        />
                      )}
                    </span>

                    <span className={cn(COL.qty, 'shrink-0 text-center tabular-nums', nameText)} style={{ color: 'rgba(255,255,255,0.5)' }}>
                      {row.quantity}
                    </span>

                    <span
                      className={cn('flex-1 min-w-0 truncate cursor-default', nameText)}
                      title={row.cardName.length > 40 ? row.cardName : undefined}
                      onMouseEnter={(e) => handleMouseEnter(e, row)}
                      onMouseMove={handleMouseMove}
                      onMouseLeave={handleMouseLeave}
                    >
                      <span style={{ color: 'var(--color-primary-text)', fontWeight: 500 }}>
                        {truncateName(row.cardName)}
                      </span>
                      {row.collectorNumber && (
                        <span className="ml-1.5 tabular-nums" style={{ color: 'rgba(255,255,255,0.35)' }}>#{row.collectorNumber}</span>
                      )}
                      {row.isProxy && (
                        <span className="ml-1.5 text-[9px] uppercase" style={{ color: 'rgba(255,255,255,0.3)' }}>proxy</span>
                      )}
                      {!row.isProxy && row.proxyQty > 0 && row.printingCount !== undefined && (
                        <span className="ml-1.5 text-[9px] uppercase" style={{ color: 'rgba(255,255,255,0.3)' }}>incl. {row.proxyQty} proxy</span>
                      )}
                    </span>
                  </div>

                  {/* Group 2: Rarity + Set (FLEX) */}
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    <span className={cn(COL.rarity, 'shrink-0 flex items-center justify-center')}>
                      {row.setCode && (
                        <i
                          className={`ss ss-${row.setCode.toLowerCase()} ss-fw ss-${row.rarity || 'common'} ss-grad`}
                          style={{ fontSize: '14px' }}
                          aria-label={row.rarity || 'common'}
                        />
                      )}
                    </span>

                    <span className={cn('flex-1 min-w-0 truncate', nameText)} style={{ color: 'rgba(255,255,255,0.4)' }}>
                      {row.setName}
                    </span>
                  </div>

                  {/* Type (hidden below xl) */}
                  <span
                    className={cn(COL.type, 'hidden shrink-0 truncate xl:block', nameText)}
                    style={{ color: 'rgba(255,255,255,0.4)' }}
                    title={row.typeLine || undefined}
                  >
                    {shortType(row.typeLine)}
                  </span>
                  {/* Group 3: Price + Added (Added hidden below lg) */}
                  <div className="flex shrink-0 items-center gap-6">
                    <span
                      className={cn(COL.price, 'shrink-0 text-right tabular-nums', nameText)}
                      style={{ color: row.price === null ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.5)' }}
                    >
                      {formatPrice(row.price)}
                    </span>
                    <span
                      className={cn(COL.added, 'hidden shrink-0 text-[length:var(--fs-sm)] lg:block')}
                      style={{ color: 'rgba(255,255,255,0.35)' }}
                    >
                      {formatShortDate(row.addedAt)}
                    </span>
                  </div>
                  {/* Actions (standalone 40px) */}
                  <span className={cn(COL.actions, 'shrink-0 flex items-center justify-end opacity-40 transition-opacity group-hover:opacity-100 focus-within:opacity-100')}>
                    {renderRowActions?.(row)}
                  </span>
                </div>
              )
            })}
          </div>
        )}
        {rows.length > 0 && onLoadMore && (
          <LoadMoreSentinel hasMore={hasMore} loading={loadingMore} onLoadMore={() => void onLoadMore()} />
        )}
      </div>
      
      {/* Mobile card preview modal */}
      {previewCard && (
        <MobileCardPreview
          cardName={previewCard.name}
          scryfallId={previewCard.scryfallId}
          isOpen={true}
          onClose={() => setPreviewCard(null)}
        />
      )}
    </div>
  )
}
