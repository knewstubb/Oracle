'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  LayoutGrid,
  LayoutList,
  Search,
  SlidersHorizontal,
  ChevronDown,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { PageBar } from '@/components/layout/PageRail'
import { BottomSheet, SheetLabel } from '@/components/layout/BottomSheet'
import { useIsMobile } from '@/hooks/useIsMobile'
import { Switch } from '@/components/ui/switch'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { StatusFilter as StatusFilterType, ColorIdentityMode } from '@/lib/collection-filters'

/* ─── Constants ─────────────────────────────────────────────────────── */

/** Look shared by every button-like control in the bar (Filters, Tags, Columns): same height, radius, border, hover and focus. */
export const BAR_CONTROL_CLASS =
  'flex h-7 shrink-0 items-center gap-1.5 rounded-md border-[0.5px] border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.04)] px-2.5 text-[length:var(--fs-sm)] text-[rgba(255,255,255,0.6)] transition-colors hover:bg-[rgba(255,255,255,0.06)] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--accent-primary)]'

export const VIEW_MODE_KEY = 'oracle:collection:viewMode'
/** Remembers the list view's Roll up toggle ('true' = one row per card). */
export const ROLLUP_KEY = 'oracle:collection:listRollup'
/** Remembers the Compact rows switch ('true' = shorter list rows). */
export const COMPACT_ROWS_KEY = 'oracle:collection:compactRows'

/** Reads the remembered Compact rows choice (off when nothing is stored). */
export function getPersistedCompactRows(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return localStorage.getItem(COMPACT_ROWS_KEY) === 'true'
  } catch {
    return false
  }
}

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

  /** Show only Basic cards (the Basic supertype). The chip appears only when onBasicOnlyChange is given. */
  basicOnly?: boolean
  onBasicOnlyChange?: (basicOnly: boolean) => void
  /** Roll up only: leave out Basic cards. The chip appears only when onHideBasicChange is given. */
  hideBasic?: boolean
  onHideBasicChange?: (hide: boolean) => void
  /** Roll up only: only cards with a copy in a deck. The chip appears only when onInDeckChange is given. */
  inDeck?: boolean
  onInDeckChange?: (inDeck: boolean) => void
  /** The Tags button, shown at the right end of the filter row (collection Tag filter). */
  tagControl?: ReactNode
  /** The Columns button (column manager), next to Tags. */
  columnsControl?: ReactNode
  /** List view Roll up: one row per card. The chip appears only when onRollupChange is given; the choice is remembered. */
  rollup?: boolean
  onRollupChange?: (rollup: boolean) => void
  /** What is being shown (name, count, value), at the left end of the bar. */
  context?: ReactNode
  /** Search box placeholder, e.g. "Search this binder…". */
  searchPlaceholder?: string
  /** Include proxies switch in the Filters popover (off by default); shown only when onIncludeProxiesChange is given. */
  includeProxies?: boolean
  onIncludeProxiesChange?: (include: boolean) => void
  /** Compact rows switch (list view). Shown only when onCompactChange is given; the choice is remembered. */
  compact?: boolean
  onCompactChange?: (compact: boolean) => void
  /** Phone only: page title and count shown at the left of the top row. */
  phoneTitle?: string
  phoneSubtitle?: string
  /** Phone only: what the menu button shows (the open binder, e.g. "Full collection"). */
  phoneMenuLabel?: string
  /** Phone only: the binder choice, shown at the top of the one menu that also holds the filters. */
  phoneMenuSection?: (close: () => void) => ReactNode
  /** Hide the List/Grid toggle (for example inside a binder, where only the list applies). */
  hideViewToggle?: boolean
}

/* ─── Main Component ────────────────────────────────────────────────── */

export function CollectionToolbar({
  searchQuery,
  onSearchChange,
  viewMode,
  onViewModeChange,
  selectedColors,
  onColorsChange,
  colorMode,
  onColorModeChange,
  activeStatuses,
  onStatusChange,
  basicOnly = false,
  onBasicOnlyChange,
  hideBasic = false,
  onHideBasicChange,
  inDeck = false,
  onInDeckChange,
  tagControl,
  columnsControl,
  rollup = false,
  onRollupChange,
  context,
  searchPlaceholder = 'Search cards…',
  includeProxies = false,
  onIncludeProxiesChange,
  compact = false,
  onCompactChange,
  hideViewToggle = false,
  phoneTitle = 'Collection',
  phoneSubtitle,
  phoneMenuLabel = 'Full collection',
  phoneMenuSection,
}: CollectionToolbarProps) {
  const isPhone = useIsMobile(768)
  const [filterSheetOpen, setFilterSheetOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(searchQuery !== '')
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

  // Closing the search also clears it, so no hidden search keeps filtering the list.
  const closeSearch = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = null
    setLocalSearch('')
    if (lastCommittedRef.current !== '') {
      lastCommittedRef.current = ''
      onSearchChange('')
    }
    setSearchOpen(false)
  }, [onSearchChange])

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

  const listModeControl = (buttonClass: string, wrapClass: string) => (
    <div role="group" aria-label="List rows" className={cn(wrapClass, 'shrink-0 overflow-hidden rounded-lg border border-[var(--border-default)]')}>
      {([['By printing', false], ['By card', true]] as const).map(([label, value]) => (
        <button
          key={label}
          type="button"
          aria-pressed={rollup === value}
          title={value ? 'Combine every printing of a card into one row' : 'Show a separate row for each printing'}
          onClick={() => { if (rollup !== value) handleRollupToggle() }}
          className={cn(buttonClass, rollup === value ? 'bg-primary/20 font-medium text-[var(--accent-primary-text)]' : 'text-muted-foreground')}
        >
          {label}
        </button>
      ))}
    </div>
  )

  const handleCompactToggle = useCallback(() => {
    if (!onCompactChange) return
    const next = !compact
    onCompactChange(next)
    try {
      localStorage.setItem(COMPACT_ROWS_KEY, String(next))
    } catch {
      // localStorage unavailable — silently skip
    }
  }, [compact, onCompactChange])

  const colorLabel = (v: string) => COLOR_OPTIONS.find((c) => c.value === v)?.label ?? v
  const chips: { key: string; label: string; onRemove: () => void }[] = []
  if (selectedColors.length > 0) {
    chips.push({
      key: 'colors',
      label: `${selectedColors.map(colorLabel).join(', ')}${colorMode === 'includes' ? ' (includes)' : ''}`,
      onRemove: () => onColorsChange([]),
    })
  }
  for (const s of activeStatuses) {
    const label = STATUS_OPTIONS.find((o) => o.value === s)?.label ?? s
    chips.push({ key: `status-${s}`, label, onRemove: () => onStatusChange(activeStatuses.filter((x) => x !== s)) })
  }
  if (basicOnly && onBasicOnlyChange) chips.push({ key: 'basic', label: 'Basic', onRemove: () => onBasicOnlyChange(false) })
  if (inDeck && onInDeckChange) chips.push({ key: 'in-deck', label: 'In a deck', onRemove: () => onInDeckChange(false) })
  if (hideBasic && onHideBasicChange) chips.push({ key: 'hide-basic', label: 'Basics hidden', onRemove: () => onHideBasicChange(false) })
  if (onIncludeProxiesChange && includeProxies) chips.push({ key: 'proxies', label: 'Proxies shown', onRemove: () => onIncludeProxiesChange(false) })
  const filterCount = chips.length

  const clearAll = () => {
    if (selectedColors.length > 0) onColorsChange([])
    if (activeStatuses.length > 0) onStatusChange([])
    if (basicOnly && onBasicOnlyChange) onBasicOnlyChange(false)
    if (inDeck && onInDeckChange) onInDeckChange(false)
    if (hideBasic && onHideBasicChange) onHideBasicChange(false)
    if (onIncludeProxiesChange && includeProxies) onIncludeProxiesChange(false)
  }

  if (isPhone) {
    return (
      <>
        {/* Row 1: title, Search button, and one menu (binder + filters). Searching swaps the row for the search box. */}
        {searchOpen ? (
          <PageBar className="flex-nowrap py-1" data-testid="phone-search-row">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[rgba(255,255,255,0.3)]" aria-hidden="true" />
              <input
                type="text"
                autoFocus
                placeholder={searchPlaceholder}
                value={localSearch}
                onChange={(e) => handleSearchInput(e.target.value)}
                className="h-11 w-full rounded-lg pl-9 pr-3 text-[length:var(--fs-md)] text-white placeholder:text-[rgba(255,255,255,0.3)]"
                style={{ background: 'rgba(255,255,255,0.05)', border: '0.5px solid rgba(255,255,255,0.1)' }}
                aria-label="Search cards by name"
              />
            </div>
            <button
              type="button"
              onClick={closeSearch}
              aria-label="Close search"
              className="flex h-11 shrink-0 items-center rounded-lg px-3 text-[length:var(--fs-sm)] text-muted-foreground hover:text-foreground"
            >
              Cancel
            </button>
          </PageBar>
        ) : (
          <PageBar className="flex-nowrap py-1" data-testid="phone-top-row">
            <div className="min-w-0 flex-1">
              <div className="truncate text-[length:var(--fs-lg)] font-semibold leading-tight">{phoneTitle}</div>
              {phoneSubtitle && <div className="truncate text-[length:var(--fs-xs)] text-muted-foreground">{phoneSubtitle}</div>}
            </div>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search"
              className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border-default)]"
            >
              <Search className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setFilterSheetOpen(true)}
              aria-label={filterCount > 0 ? `Binders and filters: ${phoneMenuLabel} (${filterCount} on)` : `Binders and filters: ${phoneMenuLabel}`}
              className={cn('flex h-11 min-w-0 max-w-[55%] items-center gap-1.5 rounded-lg border border-[var(--border-default)] px-3 text-[length:var(--fs-sm)]', filterCount > 0 && 'border-primary text-[var(--accent-primary-text)]')}
            >
              <SlidersHorizontal className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{phoneMenuLabel}</span>
              {filterCount > 0 && <span className="rounded-full bg-primary/30 px-1.5 text-[10px] tabular-nums" aria-hidden="true">{filterCount}</span>}
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          </PageBar>
        )}
        {onRollupChange && (
          <div className="flex px-4 pb-2">
            {listModeControl('min-h-11 flex-1 text-[length:var(--fs-sm)]', 'flex w-full')}
          </div>
        )}
        <BottomSheet
          open={filterSheetOpen}
          onOpenChange={setFilterSheetOpen}
          title="Binders and filters"
          tall
          footer={(
            <div className="flex gap-2">
              {filterCount > 0 && <button type="button" onClick={clearAll} className="min-h-11 rounded-lg border border-[var(--border-default)] px-4 text-[length:var(--fs-sm)]">Clear</button>}
              <button type="button" onClick={() => setFilterSheetOpen(false)} className="min-h-11 flex-1 rounded-lg bg-primary text-[length:var(--fs-sm)] font-medium text-primary-foreground">Done</button>
            </div>
          )}
        >
          {phoneMenuSection?.(() => setFilterSheetOpen(false))}
          <SheetLabel>Colour</SheetLabel>
          <ColorIdentityFilter selectedColors={selectedColors} onColorsChange={onColorsChange} mode={colorMode} onModeChange={onColorModeChange} />
          <SheetLabel>In decks</SheetLabel>
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusFilterControl activeStatuses={activeStatuses} onStatusChange={onStatusChange} />
            {onBasicOnlyChange && (
              <button
                type="button"
                onClick={() => onBasicOnlyChange(!basicOnly)}
                aria-label={`Basic${basicOnly ? ' (active)' : ''}`}
                aria-pressed={basicOnly}
                className={cn('min-h-11 rounded-full border px-3.5 text-[length:var(--fs-sm)]', basicOnly ? 'border-primary bg-primary/15 text-primary' : 'border-[var(--border-default)]')}
              >
                Basic
              </button>
            )}
            {onInDeckChange && (
              <button
                type="button"
                onClick={() => onInDeckChange(!inDeck)}
                aria-label={`In a deck${inDeck ? ' (active)' : ''}`}
                aria-pressed={inDeck}
                className={cn('min-h-11 rounded-full border px-3.5 text-[length:var(--fs-sm)]', inDeck ? 'border-primary bg-primary/15 text-primary' : 'border-[var(--border-default)]')}
              >
                In a deck
              </button>
            )}
            {onHideBasicChange && (
              <button
                type="button"
                onClick={() => onHideBasicChange(!hideBasic)}
                aria-label={`Hide basics${hideBasic ? ' (active)' : ''}`}
                aria-pressed={hideBasic}
                className={cn('min-h-11 rounded-full border px-3.5 text-[length:var(--fs-sm)]', hideBasic ? 'border-primary bg-primary/15 text-primary' : 'border-[var(--border-default)]')}
              >
                Hide basics
              </button>
            )}
          </div>
          {onIncludeProxiesChange && (
            <>
              <SheetLabel>Show</SheetLabel>
              <label className="flex min-h-11 items-center justify-between text-[length:var(--fs-md)]">
                Include proxies
                <Switch checked={includeProxies} onCheckedChange={() => onIncludeProxiesChange(!includeProxies)} />
              </label>
            </>
          )}
          {onCompactChange && (
            <label className="flex min-h-11 items-center justify-between text-[length:var(--fs-md)]">
              Compact rows
              <Switch checked={compact} onCheckedChange={handleCompactToggle} />
            </label>
          )}
          {tagControl && (<><SheetLabel>Tags</SheetLabel><div className="flex">{tagControl}</div></>)}
          {context && (<><SheetLabel>This list</SheetLabel><div className="flex items-center gap-2">{context}</div></>)}
        </BottomSheet>
      </>
    )
  }

  return (
    <PageBar>
      {context && <div className="flex min-w-0 shrink-0 items-center gap-2">{context}</div>}

      {/* Search — full width on phones */}
      <div className="relative w-full flex-1 sm:w-auto sm:max-w-[240px]">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 size-[13px] -translate-y-1/2"
          style={{ color: 'rgba(255,255,255,0.25)' }}
          aria-hidden="true"
        />
        <input
          type="text"
          placeholder={searchPlaceholder}
          value={localSearch}
          onChange={(e) => handleSearchInput(e.target.value)}
          className="h-7 w-full rounded-md px-2.5 pl-[30px] text-[length:var(--fs-sm)] text-white placeholder:text-[rgba(255,255,255,0.2)]"
          style={{
            background: 'rgba(255,255,255,0.05)',
            border: '0.5px solid rgba(255,255,255,0.1)',
          }}
          aria-label="Search cards by name"
        />
      </div>

      {/* Filters popover */}
      <Popover>
        <PopoverTrigger
          className={cn(BAR_CONTROL_CLASS, filterCount > 0 && 'text-[var(--accent-primary-text)]')}
          aria-label={filterCount > 0 ? `Filters (${filterCount} on)` : 'Filters'}
        >
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          Filters
          {filterCount > 0 && (
            <span className="rounded-full bg-[rgba(113,56,204,0.3)] px-1.5 text-[10px] tabular-nums" aria-hidden="true">{filterCount}</span>
          )}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[22rem] gap-3 p-3">
          <FilterSection label="Colour">
            <ColorIdentityFilter
              selectedColors={selectedColors}
              onColorsChange={onColorsChange}
              mode={colorMode}
              onModeChange={onColorModeChange}
            />
          </FilterSection>
          <FilterSection label="Status">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusFilterControl activeStatuses={activeStatuses} onStatusChange={onStatusChange} />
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
                    border: basicOnly ? '0.5px solid rgba(113,56,204,0.4)' : '0.5px solid rgba(255,255,255,0.1)',
                    background: basicOnly ? 'rgba(113,56,204,0.1)' : undefined,
                  }}
                  aria-label={`Basic${basicOnly ? ' (active)' : ''}`}
                  aria-pressed={basicOnly}
                  title={basicOnly ? 'Show all cards' : 'Show only Basic cards (Forest, Wastes, Snow-Covered Swamp)'}
                >
                  Basic
                </button>
              )}
              {onInDeckChange && (
                <button
                  type="button"
                  onClick={() => onInDeckChange(!inDeck)}
                  className={cn(
                    'shrink-0 rounded-full px-2.5 py-[4px] text-[11px] transition-colors',
                    inDeck
                      ? 'text-[var(--accent-primary-text)]'
                      : 'text-[rgba(255,255,255,0.35)] hover:bg-[rgba(255,255,255,0.05)] hover:text-[rgba(255,255,255,0.5)]'
                  )}
                  style={{
                    border: inDeck ? '0.5px solid rgba(113,56,204,0.4)' : '0.5px solid rgba(255,255,255,0.1)',
                    background: inDeck ? 'rgba(113,56,204,0.1)' : undefined,
                  }}
                  aria-label={`In a deck${inDeck ? ' (active)' : ''}`}
                  aria-pressed={inDeck}
                  title="Only cards with a copy in a deck"
                >
                  In a deck
                </button>
              )}
              {onHideBasicChange && (
                <button
                  type="button"
                  onClick={() => onHideBasicChange(!hideBasic)}
                  className={cn(
                    'shrink-0 rounded-full px-2.5 py-[4px] text-[11px] transition-colors',
                    hideBasic
                      ? 'text-[var(--accent-primary-text)]'
                      : 'text-[rgba(255,255,255,0.35)] hover:bg-[rgba(255,255,255,0.05)] hover:text-[rgba(255,255,255,0.5)]'
                  )}
                  style={{
                    border: hideBasic ? '0.5px solid rgba(113,56,204,0.4)' : '0.5px solid rgba(255,255,255,0.1)',
                    background: hideBasic ? 'rgba(113,56,204,0.1)' : undefined,
                  }}
                  aria-label={`Hide basics${hideBasic ? ' (active)' : ''}`}
                  aria-pressed={hideBasic}
                  title="Leave out basic lands"
                >
                  Hide basics
                </button>
              )}
            </div>
          </FilterSection>
          {onIncludeProxiesChange && (
            <FilterSection label="Show">
              <div className="flex flex-wrap items-center gap-4">
                {onIncludeProxiesChange && (
                  <label className="flex cursor-pointer items-center gap-2 text-[length:var(--fs-xs)] text-[rgba(255,255,255,0.7)]">
                    <Switch size="sm" checked={includeProxies} onCheckedChange={() => onIncludeProxiesChange(!includeProxies)} />
                    Include proxies
                  </label>
                )}
              </div>
            </FilterSection>
          )}
          {filterCount > 0 && (
            <button
              type="button"
              onClick={clearAll}
              className="self-start text-[length:var(--fs-xs)] text-[rgba(255,255,255,0.5)] underline hover:text-white"
            >
              Clear all filters
            </button>
          )}
        </PopoverContent>
      </Popover>

      {tagControl}
      {columnsControl}

      {/* Active filter chips */}
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="flex h-6 shrink-0 items-center gap-1 rounded-full pl-2.5 pr-1 text-[11px] text-[var(--accent-primary-text)]"
          style={{ border: '0.5px solid rgba(113,56,204,0.4)', background: 'rgba(113,56,204,0.1)' }}
        >
          {chip.label}
          <button
            type="button"
            onClick={chip.onRemove}
            className="flex size-4 items-center justify-center rounded-full hover:bg-[rgba(255,255,255,0.1)]"
            aria-label={`Remove filter: ${chip.label}`}
          >
            <X className="size-3" aria-hidden="true" />
          </button>
        </span>
      ))}

      <div className="hidden flex-1 sm:block" />

      {/* By printing / By card selector */}
      {onRollupChange && listModeControl('px-3 py-1 text-[length:var(--fs-xs)]', 'flex')}

      {/* Compact rows (list only) */}
      {onCompactChange && (
        <label
          className={cn(
            'flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] transition-colors',
            compact ? 'text-[var(--accent-primary-text)]' : 'text-[rgba(255,255,255,0.35)]'
          )}
          title={compact ? 'Show taller rows' : 'Fit more rows on screen'}
        >
          <Switch size="sm" checked={compact} onCheckedChange={handleCompactToggle} />
          Compact
        </label>
      )}

      {/* View toggle (List/Grid) */}
      {!hideViewToggle && (
        <div
          className="flex overflow-hidden rounded-md"
          style={{ background: 'rgba(255,255,255,0.04)', border: '0.5px solid rgba(255,255,255,0.08)' }}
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
      )}
    </PageBar>
  )
}

function FilterSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[10px] font-medium uppercase tracking-wide text-[rgba(255,255,255,0.4)]">{label}</span>
      {children}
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
