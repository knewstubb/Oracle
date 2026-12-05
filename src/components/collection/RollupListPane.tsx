'use client'

import { ChevronUp, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { BAR_CONTROL_CLASS } from './CollectionToolbar'
import { BarSearch, PageBar, PageFooter } from '@/components/layout/PageRail'
import type { RollupV2Row } from '@/app/api/collection/rollup-v2/route'
import { RollupRow } from './RollupRow'
import { useIsMobile } from '@/hooks/useIsMobile'

/* ─── Types ─────────────────────────────────────────────────────────── */

type RollupSortField = 'cardName' | 'ownedCount' | 'proxyCount' | 'allocatedCount' | 'shortfall'
type SortDirection = 'asc' | 'desc'

export interface RollupListPaneProps {
  rows: RollupV2Row[]
  isLoading: boolean
  error: Error | null
  searchQuery: string
  onSearchChange: (q: string) => void
  sortField: string
  sortDirection: SortDirection
  onSortFieldChange: (field: RollupSortField) => void
  onSortDirectionChange: (dir: SortDirection) => void
  basicLandFilter: boolean
  onBasicLandFilterChange: (v: boolean) => void
  selectedOracleId: string | null
  onRowClick: (oracleId: string) => void
  onCheckboxToggle: (oracleId: string) => void
  getTriState: (oracleId: string) => 'checked' | 'unchecked' | 'indeterminate'
  isPanelOpen: boolean
}

/* ─── Column Definitions ────────────────────────────────────────────── */

interface ColumnDef {
  key: RollupSortField | '__checkbox'
  label: string
  width: string
  sortable: boolean
  align?: 'left' | 'right'
}

const columns: ColumnDef[] = [
  { key: '__checkbox', label: '', width: '32px', sortable: false },
  { key: 'cardName', label: 'Name', width: '1fr', sortable: true, align: 'left' },
  { key: 'ownedCount', label: 'Owned', width: '70px', sortable: true, align: 'right' },
  { key: 'proxyCount', label: 'Proxy', width: '70px', sortable: true, align: 'right' },
  { key: 'allocatedCount', label: 'Alloc', width: '70px', sortable: true, align: 'right' },
  { key: 'shortfall', label: 'Short', width: '70px', sortable: true, align: 'right' },
]

/* ─── SortIndicator ─────────────────────────────────────────────────── */

function SortIndicator({ field, sortField, sortDirection }: {
  field: string
  sortField: string
  sortDirection: SortDirection
}) {
  if (field !== sortField) return null
  return sortDirection === 'asc'
    ? <ChevronUp className="ml-0.5 inline-block size-3" />
    : <ChevronDown className="ml-0.5 inline-block size-3" />
}

/* ─── RollupListPane ────────────────────────────────────────────────── */

export function RollupListPane({
  rows,
  isLoading,
  error,
  searchQuery,
  onSearchChange,
  sortField,
  sortDirection,
  onSortFieldChange,
  onSortDirectionChange,
  basicLandFilter,
  onBasicLandFilterChange,
  selectedOracleId,
  onRowClick,
  onCheckboxToggle,
  getTriState,
  isPanelOpen,
}: RollupListPaneProps) {
  const isPhone = useIsMobile(768)
  // ─── Sort toggle handler ───────────────────────────────────────
  const handleSort = (field: RollupSortField) => {
    if (field === sortField) {
      onSortDirectionChange(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      onSortFieldChange(field)
      onSortDirectionChange('asc')
    }
  }

  // ─── Loading state ─────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center overflow-hidden">
        <p className="text-[length:var(--fs-base)] text-[var(--text-tertiary)]">
          Loading rollup data…
        </p>
      </div>
    )
  }

  // ─── Error state ───────────────────────────────────────────────
  if (error) {
    return (
      <div className="flex flex-1 items-center justify-center overflow-hidden">
        <p className="text-[length:var(--fs-base)] text-[var(--text-secondary)]">
          Failed to load collection rollup.
        </p>
      </div>
    )
  }

  // ─── Grid template for columns ─────────────────────────────────
  const gridTemplate = columns.map((c) => c.width).join(' ') + ' var(--status-slot-width)'

  return (
    <div className="flex flex-1 flex-col min-h-0 overflow-hidden">
      <PageBar>
        <BarSearch value={searchQuery} onChange={onSearchChange} placeholder="Search cards…" label="Search cards by name" />
        <button
          type="button"
          onClick={() => onBasicLandFilterChange(!basicLandFilter)}
          className={cn(BAR_CONTROL_CLASS, basicLandFilter && 'border-[rgba(113,56,204,0.4)] bg-[rgba(113,56,204,0.1)] text-[var(--accent-primary-text)]')}
          aria-pressed={basicLandFilter}
          title={basicLandFilter ? 'Show basic lands' : 'Hide basic lands'}
        >
          Hide Basics
        </button>
      </PageBar>

      {isPhone ? (
        <div className="flex shrink-0 items-center gap-2 border-b border-[var(--border-subtle)] px-4 py-1.5">
          <label htmlFor="mgmt-sort" className="text-[length:var(--fs-xs)] uppercase tracking-wide text-[var(--text-tertiary)]">Sort</label>
          <select
            id="mgmt-sort"
            value={sortField}
            onChange={(e) => { onSortFieldChange(e.target.value as RollupSortField); onSortDirectionChange(e.target.value === 'cardName' ? 'asc' : 'desc') }}
            className="min-h-11 flex-1 rounded-md border border-[var(--border-default)] bg-transparent px-2 text-[length:var(--fs-sm)]"
          >
            <option value="cardName" className="text-black">Name</option>
            <option value="shortfall" className="text-black">Short (most first)</option>
            <option value="ownedCount" className="text-black">Owned</option>
            <option value="proxyCount" className="text-black">Proxy</option>
            <option value="allocatedCount" className="text-black">In decks</option>
          </select>
        </div>
      ) : (
      <div
        className="grid shrink-0 items-center overflow-y-hidden px-[var(--row-h-pad)] py-1.5 border-b border-[var(--border-subtle)] [scrollbar-gutter:stable]"
        style={{ gridTemplateColumns: gridTemplate }}
      >
        {columns.map((col) => {
          if (!col.sortable) {
            return <div key={col.key} />
          }
          return (
            <button
              key={col.key}
              type="button"
              onClick={() => handleSort(col.key as RollupSortField)}
              className={`flex w-full items-center text-[length:var(--fs-xs)] font-[number:var(--font-medium)] uppercase tracking-wide transition-colors hover:text-[var(--text-primary)] ${
                col.key === sortField
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-tertiary)]'
              } ${col.align === 'right' ? 'justify-end' : 'justify-start'}`}
            >
              {col.label}
              <SortIndicator
                field={col.key}
                sortField={sortField}
                sortDirection={sortDirection}
              />
            </button>
          )
        })}
        {/* Status slot spacer */}
        <div />
      </div>
      )}

      {/* ─── Scrollable Row List ────────────────────────────────── */}
      <div className="flex-1 min-h-0 overflow-y-auto [scrollbar-gutter:stable]">
        {rows.length === 0 ? (
          <div className="flex items-center justify-center py-12">
            <p className="text-[length:var(--fs-base)] text-[var(--text-tertiary)]">
              No cards match the current filters.
            </p>
          </div>
        ) : (
          rows.map((row, index) => (
            <RollupRow
              key={`${row.oracleId}-${index}`}
              oracleId={row.oracleId}
              cardName={row.cardName}
              ownedCount={row.ownedCount}
              proxyCount={row.proxyCount}
              allocatedCount={row.allocatedCount}
              shortfall={row.shortfall}
              isActive={row.oracleId === selectedOracleId}
              triState={getTriState(row.oracleId)}
              onRowClick={() => onRowClick(row.oracleId)}
              onCheckboxToggle={() => onCheckboxToggle(row.oracleId)}
            />
          ))
        )}
      </div>

      <PageFooter>
        {rows.length.toLocaleString()} cards
      </PageFooter>
    </div>
  )
}
