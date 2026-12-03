'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDownAZ,
  ArrowUpAZ,
  ChevronDown,
  LayoutGrid,
  LayoutList,
  Search,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type {
  SortField,
  SortDirection,
  StatusFilter as StatusFilterType,
  ColorIdentityMode,
  PrintingSortField,
} from '@/lib/collection-filters'
import { DEFAULT_SORT_DIRECTIONS, DEFAULT_PRINTING_SORT_DIRECTIONS } from '@/lib/collection-filters'

/* ─── Constants ─────────────────────────────────────────────────────── */

export const VIEW_MODE_KEY = 'oracle:collection:viewMode'
/** Remembers the list view's Roll up toggle ('true' = one row per card). */
export const ROLLUP_KEY = 'oracle:collection:listRollup'

const SORT_FIELD_LABELS: Record<SortField, string> = {
  dateUpdated: 'Date Updated',
  dateAdded: 'Date Added',
  quantity: 'Quantity',
  cardName: 'Card Name',
  rarity: 'Rarity',
  price: 'Price',
}

const SORT_FIELDS: SortField[] = [
  'dateUpdated',
  'dateAdded',
  'quantity',
  'cardName',
  'rarity',
  'price',
]

const PRINTING_SORT_FIELD_LABELS: Record<PrintingSortField, string> = {
  cardName: 'Card Name',
  quantity: 'Quantity',
  setCode: 'Set',
  price: 'Price',
  usedByCount: 'Allocation',
  rarity: 'Rarity',
}

const PRINTING_SORT_FIELDS: PrintingSortField[] = [
  'cardName',
  'quantity',
  'setCode',
  'price',
  'usedByCount',
]

const STATUS_OPTIONS: { value: StatusFilterType; label: string }[] = [
  { value: 'fullyPlaced', label: 'All in deck' },
  { value: 'partiallyAvailable', label: 'Some in deck' },
  { value: 'unplaced', label: 'None in deck' },
  { value: 'overAllocated', label: 'Short' },
]

const COLOR_OPTIONS: { value: string; label: string; hex: string }[] = [
  { value: 'W', label: 'White', hex: 'var(--mana-white)' },
  { value: 'U', label: 'Blue', hex: 'var(--mana-blue)' },
  { value: 'B', label: 'Black', hex: 'var(--mana-black)' },
  { value: 'R', label: 'Red', hex: 'var(--mana-red)' },
  { value: 'G', label: 'Green', hex: 'var(--mana-green)' },
  { value: 'C', label: 'Colorless', hex: '#9CA3AF' },
]

/* ─── Types ─────────────────────────────────────────────────────────── */

export type ViewMode = 'list' | 'grid'

export interface CollectionToolbarProps {
  /** Current search query (controlled) */
  searchQuery: string
  /** Called when search query changes (debounced internally, but raw value exposed) */
  onSearchChange: (query: string) => void

  /** Current sort field */
  sortField: SortField | PrintingSortField
  /** Called when sort field changes */
  onSortFieldChange: (field: SortField | PrintingSortField) => void

  /** Current sort direction */
  sortDirection: SortDirection
  /** Called when sort direction changes */
  onSortDirectionChange: (direction: SortDirection) => void

  /** Current view mode */
  viewMode: ViewMode
  /** Called when view mode changes */
  onViewModeChange: (mode: ViewMode) => void

  /** Currently selected colors for filter */
  selectedColors: string[]
  /** Called when color selection changes */
  onColorsChange: (colors: string[]) => void

  /** Current color identity filter mode */
  colorMode: ColorIdentityMode
  /** Called when color mode changes */
  onColorModeChange: (mode: ColorIdentityMode) => void

  /** Currently active status filters */
  activeStatuses: StatusFilterType[]
  /** Called when status filter changes */
  onStatusChange: (statuses: StatusFilterType[]) => void

  /** Which sort field set to display — 'rollup' (default) or 'printing' */
  sortContext?: 'rollup' | 'printing'
  /** Show only Basic cards (the Basic supertype). The chip appears only when onBasicOnlyChange is given. */
  basicOnly?: boolean
  onBasicOnlyChange?: (basicOnly: boolean) => void
  /** The Tags button, shown at the right end of the filter row (collection Tag filter). */
  tagControl?: ReactNode
  /** List view Roll up: one row per card. The chip appears only when onRollupChange is given; the choice is remembered. */
  rollup?: boolean
  onRollupChange?: (rollup: boolean) => void
}

/* ─── Main Component ────────────────────────────────────────────────── */

export function CollectionToolbar({
  searchQuery,
  onSearchChange,
  sortField,
  onSortFieldChange,
  sortDirection,
  onSortDirectionChange,
  viewMode,
  onViewModeChange,
  selectedColors,
  onColorsChange,
  colorMode,
  onColorModeChange,
  activeStatuses,
  onStatusChange,
  sortContext = 'rollup',
  basicOnly = false,
  onBasicOnlyChange,
  tagControl,
  rollup = false,
  onRollupChange,
}: CollectionToolbarProps) {
  // ─── Internal debounced search ─────────────────────────────────
  const [localSearch, setLocalSearch] = useState(searchQuery)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Tracks the last value *we* told the parent about (via onSearchChange),
  // so a later prop update that merely echoes that same value back can be
  // told apart from a genuine external reset (e.g. a parent-initiated
  // clear). Starts at the initial prop since nothing has been committed yet.
  const lastCommittedRef = useRef(searchQuery)

  // Sync external value → local on prop change, but only for a genuine
  // external reset. If the incoming prop is just the parent acknowledging
  // a value we already committed, a newer local edit (typed since, still
  // pending its own debounce) must not be overwritten by that stale echo.
  useEffect(() => {
    if (searchQuery === lastCommittedRef.current) return
    lastCommittedRef.current = searchQuery
    setLocalSearch(searchQuery)
    if (debounceRef.current) {
      clearTimeout(debounceRef.current)
      debounceRef.current = null
    }
  }, [searchQuery])

  const handleSearchInput = useCallback(
    (value: string) => {
      setLocalSearch(value)
      if (debounceRef.current) clearTimeout(debounceRef.current)
      debounceRef.current = setTimeout(() => {
        lastCommittedRef.current = value
        onSearchChange(value)
      }, 300)
    },
    [onSearchChange]
  )

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  // ─── View mode persistence ─────────────────────────────────────
  const handleViewModeChange = useCallback(
    (mode: ViewMode) => {
      onViewModeChange(mode)
      try {
        localStorage.setItem(VIEW_MODE_KEY, mode)
      } catch {
        // localStorage unavailable — silently skip
      }
    },
    [onViewModeChange]
  )

  const handleRollupToggle = useCallback(() => {
    if (!onRollupChange) return
    const next = !rollup
    onRollupChange(next)
    try {
      localStorage.setItem(ROLLUP_KEY, String(next))
    } catch {
      // localStorage unavailable — silently skip
    }
  }, [rollup, onRollupChange])

  // ─── Sort field change (also sets default direction for that field) ─
  const handleSortFieldChange = useCallback(
    (field: SortField | PrintingSortField) => {
      onSortFieldChange(field)
      if (sortContext === 'printing') {
        onSortDirectionChange(DEFAULT_PRINTING_SORT_DIRECTIONS[field as PrintingSortField])
      } else {
        onSortDirectionChange(DEFAULT_SORT_DIRECTIONS[field as SortField])
      }
    },
    [onSortFieldChange, onSortDirectionChange, sortContext]
  )

  const toggleDirection = useCallback(() => {
    onSortDirectionChange(sortDirection === 'asc' ? 'desc' : 'asc')
  }, [sortDirection, onSortDirectionChange])

  return (
    <div
      className="flex flex-col gap-2 px-4 py-2.5"
      style={{ borderBottom: '0.5px solid rgba(255,255,255,0.06)' }}
    >
      {/* ─── Top Row: Search + Sort + View Toggle ─────────────── */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Search input — full width on mobile */}
        <div className="relative w-full flex-1 sm:max-w-[260px] sm:w-auto">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-[13px] -translate-y-1/2"
            style={{ color: 'rgba(255,255,255,0.25)' }}
            aria-hidden="true"
          />
          <input
            type="text"
            placeholder="Search cards..."
            value={localSearch}
            onChange={(e) => handleSearchInput(e.target.value)}
            className="w-full rounded-md px-2.5 py-1.5 pl-[30px] text-[length:var(--fs-sm)] text-white placeholder:text-[rgba(255,255,255,0.2)]"
            style={{
              background: 'rgba(255,255,255,0.05)',
              border: '0.5px solid rgba(255,255,255,0.1)',
            }}
            aria-label="Search cards by name"
          />
        </div>

        {/* Sort controls — wrap below search on mobile */}
        <div className="flex items-center gap-2">
          {/* Sort field selector */}
          <div className="relative">
            <select
              value={sortField}
              onChange={(e) => handleSortFieldChange(e.target.value as SortField | PrintingSortField)}
              className="appearance-none rounded-md py-1.5 pl-2.5 pr-7 text-[length:var(--fs-sm)] text-white"
              style={{
                background: 'rgba(255,255,255,0.05)',
                border: '0.5px solid rgba(255,255,255,0.1)',
              }}
              aria-label="Sort by field"
            >
              {sortContext === 'printing'
                ? PRINTING_SORT_FIELDS.map((field) => (
                    <option key={field} value={field} className="bg-[#1a1a1a] text-white">
                      {PRINTING_SORT_FIELD_LABELS[field]}
                    </option>
                  ))
                : SORT_FIELDS.map((field) => (
                    <option key={field} value={field} className="bg-[#1a1a1a] text-white">
                      {SORT_FIELD_LABELS[field]}
                    </option>
                  ))
              }
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2 top-1/2 size-3 -translate-y-1/2"
              style={{ color: 'rgba(255,255,255,0.3)' }}
              aria-hidden="true"
            />
          </div>

          {/* Sort direction toggle */}
          <button
            type="button"
            onClick={toggleDirection}
            className="rounded-md p-1.5 transition-colors hover:bg-[rgba(255,255,255,0.06)]"
            style={{
              background: 'rgba(255,255,255,0.04)',
              border: '0.5px solid rgba(255,255,255,0.1)',
            }}
            aria-label={`Sort direction: ${sortDirection === 'asc' ? 'ascending' : 'descending'}`}
            title={sortDirection === 'asc' ? 'Ascending' : 'Descending'}
          >
            {sortDirection === 'asc' ? (
              <ArrowUpAZ className="size-3.5" style={{ color: 'rgba(255,255,255,0.5)' }} />
            ) : (
              <ArrowDownAZ className="size-3.5" style={{ color: 'rgba(255,255,255,0.5)' }} />
            )}
          </button>
        </div>

        <div className="hidden flex-1 sm:block" />

        {onRollupChange && (
          <button
            type="button"
            onClick={handleRollupToggle}
            className={cn(
              'shrink-0 rounded-full px-2.5 py-[4px] text-[11px] transition-colors',
              rollup
                ? 'text-[var(--accent-primary-text)]'
                : 'text-[rgba(255,255,255,0.35)] hover:bg-[rgba(255,255,255,0.05)] hover:text-[rgba(255,255,255,0.5)]'
            )}
            style={{
              border: rollup
                ? '0.5px solid rgba(113,56,204,0.4)'
                : '0.5px solid rgba(255,255,255,0.1)',
              background: rollup ? 'rgba(113,56,204,0.1)' : undefined,
            }}
            aria-pressed={rollup}
            title={rollup ? 'Show one row per printing' : 'Combine every printing of a card into one row'}
          >
            Roll up
          </button>
        )}

        {/* View toggle (List/Grid) */}
        <div
          className="flex overflow-hidden rounded-md"
          style={{
            background: 'rgba(255,255,255,0.04)',
            border: '0.5px solid rgba(255,255,255,0.08)',
          }}
        >
          <button
            type="button"
            className={cn(
              'p-[5px] text-[13px]',
              viewMode === 'list' ? 'text-[var(--accent-primary-text)]' : 'text-[rgba(255,255,255,0.25)]'
            )}
            style={viewMode === 'list' ? { background: 'rgba(113,56,204,0.15)' } : undefined}
            onClick={() => handleViewModeChange('list')}
            aria-label="List view"
            aria-pressed={viewMode === 'list'}
          >
            <LayoutList className="size-4" />
          </button>
          <button
            type="button"
            className={cn(
              'p-[5px] text-[13px]',
              viewMode === 'grid' ? 'text-[var(--accent-primary-text)]' : 'text-[rgba(255,255,255,0.25)]'
            )}
            style={viewMode === 'grid' ? { background: 'rgba(113,56,204,0.15)' } : undefined}
            onClick={() => handleViewModeChange('grid')}
            aria-label="Grid view"
            aria-pressed={viewMode === 'grid'}
          >
            <LayoutGrid className="size-4" />
          </button>
        </div>
      </div>

      {/* ─── Bottom Row: Color Identity Filter + Status Filter ── */}
      {/* Horizontally scrollable on mobile */}
      <div className="-mx-4 -my-1 overflow-x-auto px-4 py-1 sm:-mx-1 sm:px-1">
        <div className="flex w-max items-center gap-3 sm:w-auto">
        <ColorIdentityFilter
          selectedColors={selectedColors}
          onColorsChange={onColorsChange}
          mode={colorMode}
          onModeChange={onColorModeChange}
        />

        <div
          className="h-4 w-px shrink-0"
          style={{ background: 'rgba(255,255,255,0.08)' }}
          aria-hidden="true"
        />

        <StatusFilterControl
          activeStatuses={activeStatuses}
          onStatusChange={onStatusChange}
        />
        {onBasicOnlyChange && (
          <button
            type="button"
            onClick={() => onBasicOnlyChange(!basicOnly)}
            className={cn(
              'shrink-0 rounded-full px-2.5 py-[4px] text-[11px] transition-colors',
              basicOnly
                ? 'text-[var(--accent-primary-text)]'
                : 'text-[rgba(255,255,255,0.35)] hover:bg-[rgba(255,255,255,0.05)] hover:text-[rgba(255,255,255,0.5)]'
            )}
            style={{
              border: basicOnly
                ? '0.5px solid rgba(113,56,204,0.4)'
                : '0.5px solid rgba(255,255,255,0.1)',
              background: basicOnly ? 'rgba(113,56,204,0.1)' : undefined,
            }}
            aria-label={`Basic${basicOnly ? ' (active)' : ''}`}
            aria-pressed={basicOnly}
            title={basicOnly ? 'Show all cards' : 'Show only Basic cards (Forest, Wastes, Snow-Covered Swamp)'}
          >
            Basic
          </button>
        )}
        {tagControl}
        </div>
      </div>
    </div>
  )
}

/* ─── ManaIcon Sub-component ─────────────────────────────────────────── */

/**
 * Mana symbol using official Scryfall SVGs.
 * - Selected: fully visible
 * - Unselected: 25% opacity, 75% on hover
 * - Hover: primary ring on parent button
 */
function ManaIcon({ color, isSelected }: { color: string; isSelected: boolean }) {
  const svgUrl = `https://svgs.scryfall.io/card-symbols/${color}.svg`
  
  return (
    <img
      src={svgUrl}
      alt={color}
      width={20}
      height={20}
      className={cn(
        'size-5 rounded-full transition-opacity',
        isSelected ? 'opacity-100' : 'opacity-25 group-hover:opacity-75'
      )}
    />
  )
}

/* ─── ColorIdentityFilter Sub-component ─────────────────────────────── */

interface ColorIdentityFilterProps {
  selectedColors: string[]
  onColorsChange: (colors: string[]) => void
  mode: ColorIdentityMode
  onModeChange: (mode: ColorIdentityMode) => void
}

function ColorIdentityFilter({
  selectedColors,
  onColorsChange,
  mode,
  onModeChange,
}: ColorIdentityFilterProps) {
  const toggleColor = useCallback(
    (color: string) => {
      if (selectedColors.includes(color)) {
        onColorsChange(selectedColors.filter((c) => c !== color))
      } else if (color === 'C') {
        // Colourless stands alone: a card cannot be colourless and coloured at once.
        onColorsChange(['C'])
      } else {
        onColorsChange([...selectedColors.filter((c) => c !== 'C'), color])
      }
    },
    [selectedColors, onColorsChange]
  )

  return (
    <div className="flex items-center gap-0" role="group" aria-label="Color identity filter">
      {/* Color buttons */}
      {COLOR_OPTIONS.map((color) => {
        const isSelected = selectedColors.includes(color.value)
        return (
          <button
            key={color.value}
            type="button"
            onClick={() => toggleColor(color.value)}
            className="group flex size-7 items-center justify-center rounded-full transition-all hover:ring-1 hover:ring-[var(--ring)]"
            aria-label={`${color.label}${isSelected ? ' (selected)' : ''}`}
            aria-pressed={isSelected}
            title={color.label}
          >
            <ManaIcon
              color={color.value}
              isSelected={isSelected}
            />
          </button>
        )
      })}

      {/* Mode toggle */}
      <div
        className="ml-1 flex overflow-hidden rounded text-[length:var(--fs-xs)]"
        style={{
          background: 'rgba(255,255,255,0.04)',
          border: '0.5px solid rgba(255,255,255,0.1)',
        }}
        role="radiogroup"
        aria-label="Color filter mode"
      >
        <button
          type="button"
          role="radio"
          aria-checked={mode === 'exact'}
          onClick={() => onModeChange('exact')}
          className={cn(
            'px-2 py-[3px] transition-colors',
            mode === 'exact'
              ? 'bg-[rgba(113,56,204,0.15)] text-[var(--accent-primary-text)]'
              : 'text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.5)]'
          )}
        >
          Exact
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={mode === 'includes'}
          onClick={() => onModeChange('includes')}
          className={cn(
            'px-2 py-[3px] transition-colors',
            mode === 'includes'
              ? 'bg-[rgba(113,56,204,0.15)] text-[var(--accent-primary-text)]'
              : 'text-[rgba(255,255,255,0.3)] hover:text-[rgba(255,255,255,0.5)]'
          )}
        >
          Includes
        </button>
      </div>
    </div>
  )
}

/* ─── StatusFilter Sub-component ────────────────────────────────────── */

interface StatusFilterControlProps {
  activeStatuses: StatusFilterType[]
  onStatusChange: (statuses: StatusFilterType[]) => void
}

function StatusFilterControl({
  activeStatuses,
  onStatusChange,
}: StatusFilterControlProps) {
  const toggleStatus = useCallback(
    (status: StatusFilterType) => {
      if (activeStatuses.includes(status)) {
        onStatusChange(activeStatuses.filter((s) => s !== status))
      } else {
        onStatusChange([...activeStatuses, status])
      }
    },
    [activeStatuses, onStatusChange]
  )

  return (
    <div className="flex items-center gap-1.5" role="group" aria-label="Status filter">
      {STATUS_OPTIONS.map((option) => {
        const isActive = activeStatuses.includes(option.value)
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => toggleStatus(option.value)}
            className={cn(
              'rounded-full px-2.5 py-[4px] text-[11px] transition-colors',
              isActive
                ? 'border-[rgba(113,56,204,0.4)] bg-[rgba(113,56,204,0.1)] text-[var(--accent-primary-text)]'
                : 'text-[rgba(255,255,255,0.35)] hover:bg-[rgba(255,255,255,0.05)] hover:text-[rgba(255,255,255,0.5)]'
            )}
            style={{
              border: isActive
                ? '0.5px solid rgba(113,56,204,0.4)'
                : '0.5px solid rgba(255,255,255,0.1)',
            }}
            aria-label={`${option.label}${isActive ? ' (active)' : ''}`}
            aria-pressed={isActive}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

/* ─── Hook: useViewMode ─────────────────────────────────────────────── */

/**
 * Hook to read the persisted view mode from localStorage on mount.
 * Returns the initial value to use for the viewMode state.
 *
 * Optionally accepts an already-observed raw stored value (or `null` for an
 * explicitly-absent key). When supplied, no additional storage read is
 * performed — the caller has already read `VIEW_MODE_KEY` once and is only
 * asking this helper to parse/validate that value. When omitted, the
 * original no-argument behaviour (including its own single storage read)
 * is preserved unchanged.
 */
export function getPersistedViewMode(rawStoredValue?: string | null): ViewMode {
  if (rawStoredValue !== undefined) {
    if (rawStoredValue === 'list' || rawStoredValue === 'grid') return rawStoredValue
    return 'grid'
  }
  if (typeof window === 'undefined') return 'grid'
  try {
    const stored = localStorage.getItem(VIEW_MODE_KEY)
    if (stored === 'list' || stored === 'grid') return stored
  } catch {
    // localStorage unavailable
  }
  return 'grid'
}
