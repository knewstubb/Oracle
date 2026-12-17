'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { AlertTriangle, ChevronUp, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { truncateName } from '@/lib/collection-printing-utils'
import { defaultColumnIds, cellText, columnById, type ColumnDef, type ColumnId } from '@/lib/collection-columns'
import type { PrintingRowResponse } from '@/lib/collection-printing-utils'
import type { PrintingSortField, SortDirection } from '@/lib/collection-filters'
import { useIsMobile } from '@/hooks/useIsMobile'
import { LIST_HEADER_BACKGROUND } from '@/lib/ui-tokens'
import { RollupCountCell } from './RollupCountCell'
import { rollupSummaryText, ShortTag } from './rollup-phone'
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
  /** Columns to show, in order (from the column manager). Defaults to the standard set. */
  columns?: readonly ColumnId[]
  /** Phones: the one extra column shown next to Qty and Name, and how to change it. */
  mobileColumn?: ColumnId
  onMobileColumnChange?: (id: ColumnId) => void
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
  /** Roll up: clicking a card opens its details rail. */
  onOpenRow?: (row: PrintingRowResponse) => void
  /** Roll up: the row whose rail is open. */
  activeKey?: string | null
}

/** Stable key for a list row (also the selection key). */
export function printingRowKey(row: PrintingRowResponse): string {
  return `${row.id}-${row.isFoil}-${row.isProxy}`
}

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

const DEFAULT_COLUMNS = defaultColumnIds()
const CHECKBOX_WIDTH = 24
const NAME_MIN = 220

function headerLabel(col: ColumnDef, rolledUp: boolean): string {
  if (col.id === 'price' && rolledUp) return 'Value'
  if (col.id === 'quantity') return 'Qty'
  if (col.id === 'price' && rolledUp) return 'Value'
  return col.label
}

/* ─── PrintingListView ──────────────────────────────────────────────── */

export function PrintingListView({
  rows,
  sortField,
  sortDirection,
  onSort,
  columns = DEFAULT_COLUMNS,
  mobileColumn = 'price',
  onMobileColumnChange,
  rolledUp = false,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  compact = false,
  selectedKeys,
  onToggleRow,
  onToggleAll,
  renderRowActions,
  onOpenRow,
  activeKey,
}: PrintingListViewProps) {
  const selectable = Boolean(onToggleRow)
  const selectedCount = selectedKeys?.size ?? 0
  const allSelected = selectable && rows.length > 0 && rows.every((r) => selectedKeys?.has(printingRowKey(r)))
  const nameText = compact ? 'text-[length:var(--fs-sm)]' : 'text-[length:var(--fs-base)]'
  const isMobile = useIsMobile()

  const shown = columns.map((id) => columnById(id)).filter((c): c is ColumnDef => Boolean(c))
  const template = [
    `${CHECKBOX_WIDTH}px`,
    ...shown.map((c) => (c.id === 'name' ? `minmax(${NAME_MIN}px, 1fr)` : `${c.width}px`)),
  ].join(' ')
  const minWidth = 32 + CHECKBOX_WIDTH + shown.reduce((sum, c) => sum + (c.id === 'name' ? NAME_MIN : c.width) + 24, 0)
  const mobileExtra = shown.find((c) => c.id === mobileColumn) ?? columnById(rolledUp ? 'short' : 'price')!
  const mobileExtras = shown.filter((c) => c.sort && c.id !== 'quantity' && c.id !== 'name' && !(rolledUp && c.id === 'owned'))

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
    estimateSize: () => (isMobile ? (rolledUp ? 60 : compact ? 40 : 48) : compact ? 32 : 44),
    overscan: 20,
  })
  useEffect(() => {
    rowVirtualizer.measure()
  }, [compact, isMobile, rolledUp, rowVirtualizer])

  const headerProps = { sortField, sortDirection, onSort }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className={cn('flex min-h-0 flex-1 flex-col', !isMobile && 'overflow-x-auto')}>
        <div className="flex min-h-0 flex-1 flex-col" style={isMobile ? undefined : { minWidth }}>
          {/* Table header: sorting lives here only */}
          <div
            className={cn(
              'shrink-0 items-center px-4 py-2 [scrollbar-gutter:stable] overflow-y-hidden',
              isMobile ? 'flex gap-3' : 'grid gap-x-6'
            )}
            data-testid="printing-list-header"
            style={{
              background: LIST_HEADER_BACKGROUND,
              borderBottom: '0.5px solid rgba(255,255,255,0.07)',
              ...(isMobile ? {} : { gridTemplateColumns: template }),
            }}
          >
            {isMobile ? (
              <>
                <SortableHeader label={rolledUp ? 'Own' : 'Qty'} field={rolledUp ? 'ownedCount' : 'quantity'} align="center" className="w-8 shrink-0" {...headerProps} />
                <SortableHeader label="Name" field="cardName" align="left" className="flex-1 min-w-0" shrink={false} {...headerProps} />
                <SortableHeader
                  label={headerLabel(mobileExtra, rolledUp)}
                  field={mobileExtra.sort}
                  align="right"
                  className="max-w-24 truncate"
                  {...headerProps}
                />
                {onMobileColumnChange && mobileExtras.length > 1 && (
                  <select
                    aria-label="Choose the extra column"
                    value={mobileExtra.id}
                    onChange={(e) => onMobileColumnChange(e.target.value as ColumnId)}
                    className="h-6 w-6 shrink-0 cursor-pointer appearance-none rounded-md bg-transparent text-transparent focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--accent-primary)]"
                    style={{ border: '0.5px solid rgba(255,255,255,0.1)', backgroundImage: 'linear-gradient(45deg, transparent 45%, rgba(255,255,255,0.5) 45%), linear-gradient(135deg, rgba(255,255,255,0.5) 55%, transparent 55%)', backgroundSize: '4px 4px', backgroundPosition: '6px 10px, 10px 10px', backgroundRepeat: 'no-repeat' }}
                  >
                    {mobileExtras.map((c) => (
                      <option key={c.id} value={c.id} className="text-black">{headerLabel(c, rolledUp)}</option>
                    ))}
                  </select>
                )}
                {renderRowActions && <span className="w-8 shrink-0" aria-hidden="true" />}
              </>
            ) : (
              <>
                <div className="flex items-center justify-center">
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
                {shown.map((c) =>
                  c.id === 'rowOptions' ? (
                    <span key={c.id} aria-hidden="true" />
                  ) : (
                    <SortableHeader
                      key={c.id}
                      label={headerLabel(c, rolledUp)}
                      field={c.sort}
                      align={c.align}
                      className="min-w-0 truncate"
                      shrink={false}
                      {...headerProps}
                    />
                  )
                )}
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
                  const rowStyle = {
                    height: `${virtualRow.size}px`,
                    top: `${virtualRow.start}px`,
                    borderBottom: '0.5px solid rgba(255,255,255,0.04)',
                    borderLeft: row.isProxy ? '2px dashed rgba(255,255,255,0.15)' : '2px solid transparent',
                  }

                  if (isMobile) {
                    const extra = cellText(mobileExtra.id, row)
                    const openRow = rolledUp && onOpenRow ? () => onOpenRow(row) : () => handleTap(row)
                    const shortAlert = rolledUp && (row.shortfall ?? 0) > 0
                    if (rolledUp) {
                      return (
                        <div
                          key={printingRowKey(row)}
                          data-testid="rollup-phone-row"
                          className="absolute left-0 flex w-full items-center gap-3 px-4 active:bg-[rgba(255,255,255,0.04)]"
                          style={rowStyle}
                          onClick={openRow}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => e.key === 'Enter' && openRow()}
                        >
                          <span className={cn('w-8 shrink-0 text-center tabular-nums', nameText)} style={{ color: 'rgba(255,255,255,0.5)' }} data-testid="rollup-phone-owned" aria-label={`${row.originalQty} owned`}>
                            {row.originalQty}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={cn('block truncate', nameText)} style={{ color: 'var(--color-primary-text)', fontWeight: 500 }}>{row.cardName}</span>
                            <span className="block truncate text-[length:var(--fs-xs)] text-muted-foreground">
                              {rollupSummaryText(row.proxyQty ?? 0, row.usedByCount ?? 0)}
                            </span>
                          </span>
                          <ShortTag shortfall={row.shortfall ?? 0} />
                        </div>
                      )
                    }
                    return (
                      <div
                        key={printingRowKey(row)}
                        className={cn(
                          'absolute left-0 flex w-full items-center gap-3 px-4 active:bg-[rgba(255,255,255,0.04)]',
                          row.isProxy && 'opacity-60'
                        )}
                        style={rowStyle}
                        onClick={openRow}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => e.key === 'Enter' && openRow()}
                      >
                        <span className={cn('w-8 shrink-0 text-center tabular-nums', nameText)} style={{ color: 'rgba(255,255,255,0.5)' }}>
                          {rolledUp ? row.originalQty : row.quantity}
                        </span>
                        <span className={cn('flex-1 min-w-0 truncate', nameText)}>
                          {shortAlert && <AlertTriangle className="mr-1 inline size-3.5 align-text-bottom" style={{ color: 'var(--status-over)' }} aria-label={`Short ${row.shortfall}`} />}
                          <span style={{ color: 'var(--color-primary-text)', fontWeight: 500 }}>{row.cardName}</span>
                          {row.isProxy && (
                            <span className="ml-1.5 text-[9px] uppercase" style={{ color: 'rgba(255,255,255,0.3)' }}>proxy</span>
                          )}
                        </span>
                        <span
                          className="max-w-24 shrink-0 truncate text-right text-[length:var(--fs-sm)] tabular-nums"
                          style={{ color: extra === null ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.5)' }}
                        >
                          {extra ?? '—'}
                        </span>
                        {renderRowActions && (
                          <span className="shrink-0" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                            {renderRowActions(row)}
                          </span>
                        )}
                      </div>
                    )
                  }

                  return (
                    <div
                      key={printingRowKey(row)}
                      data-selected={selectedKeys?.has(printingRowKey(row)) || undefined}
                      data-active={(activeKey != null && activeKey === printingRowKey(row)) || undefined}
                      className={cn(
                        'group absolute left-0 grid w-full items-center gap-x-6 px-4 transition-colors hover:bg-[rgba(255,255,255,0.02)] data-[selected]:bg-[rgba(113,56,204,0.08)] data-[active]:bg-[rgba(113,56,204,0.14)]',
                        row.isProxy && 'opacity-60',
                        rolledUp && onOpenRow && 'cursor-pointer'
                      )}
                      onClick={rolledUp && onOpenRow ? () => onOpenRow(row) : undefined}
                      style={{ ...rowStyle, gridTemplateColumns: template }}
                    >
                      <span className="flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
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
                      {shown.map((c) => (
                        <Cell
                          key={c.id}
                          col={c}
                          row={row}
                          nameText={nameText}
                          onEnter={handleMouseEnter}
                          onMove={handleMouseMove}
                          onLeave={handleMouseLeave}
                          renderRowActions={renderRowActions}
                        />
                      ))}
                    </div>
                  )
                })}
              </div>
            )}
            {rows.length > 0 && onLoadMore && (
              <LoadMoreSentinel hasMore={hasMore} loading={loadingMore} onLoadMore={() => void onLoadMore()} />
            )}
          </div>
        </div>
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

/* ─── Cell ──────────────────────────────────────────────────────────── */

function Cell({
  col,
  row,
  nameText,
  onEnter,
  onMove,
  onLeave,
  renderRowActions,
}: {
  col: ColumnDef
  row: PrintingRowResponse
  nameText: string
  onEnter: (e: React.MouseEvent, row: PrintingRowResponse) => void
  onMove: (e: React.MouseEvent) => void
  onLeave: () => void
  renderRowActions?: (row: PrintingRowResponse) => React.ReactNode
}) {
  const align = col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
  switch (col.id) {
    case 'quantity':
      return <span className={cn('tabular-nums', align, nameText)} style={{ color: 'rgba(255,255,255,0.5)' }}>{row.quantity}</span>
    case 'owned':
    case 'proxy':
    case 'allocated':
    case 'short':
      return <RollupCountCell kind={col.id} row={row} align={align} textClass={nameText} />
    case 'name':
      return (
        <span
          className={cn('min-w-0 truncate cursor-default', nameText)}
          title={row.cardName.length > 40 ? row.cardName : undefined}
          onMouseEnter={(e) => onEnter(e, row)}
          onMouseMove={onMove}
          onMouseLeave={onLeave}
        >
          <span style={{ color: 'var(--color-primary-text)', fontWeight: 500 }}>{truncateName(row.cardName)}</span>
          {row.isProxy && (
            <span className="ml-1.5 text-[9px] uppercase" style={{ color: 'rgba(255,255,255,0.3)' }}>proxy</span>
          )}
          {!row.isProxy && row.proxyQty > 0 && row.printingCount !== undefined && (
            <span className="ml-1.5 text-[9px] uppercase" style={{ color: 'rgba(255,255,255,0.3)' }}>incl. {row.proxyQty} proxy</span>
          )}
        </span>
      )
    case 'rarity':
      return (
        <span className="flex items-center justify-center">
          {row.setCode && (
            <i
              className={`ss ss-${row.setCode.toLowerCase()} ss-fw ss-${row.rarity || 'common'} ss-grad`}
              style={{ fontSize: '14px' }}
              aria-label={row.rarity || 'common'}
            />
          )}
        </span>
      )
    case 'rowOptions':
      return (
        <span className="flex items-center justify-end opacity-40 transition-opacity group-hover:opacity-100 focus-within:opacity-100" onClick={(e) => e.stopPropagation()}>
          {renderRowActions?.(row)}
        </span>
      )
    default: {
      const text = cellText(col.id, row)
      return (
        <span
          className={cn('min-w-0 truncate tabular-nums', align, nameText)}
          style={{ color: text === null ? 'rgba(255,255,255,0.2)' : col.id === 'price' ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.4)' }}
          title={col.id === 'types' ? row.typeLine || undefined : undefined}
        >
          {text ?? '—'}
        </span>
      )
    }
  }
}
