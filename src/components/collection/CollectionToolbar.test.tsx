import { render, screen, fireEvent, act } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CollectionToolbar, getPersistedViewMode } from './CollectionToolbar'
import type { CollectionToolbarProps } from './CollectionToolbar'

/* ─── localStorage mock ─────────────────────────────────────────────── */

const localStorageMock = (() => {
  let store: Record<string, string> = {}
  return {
    getItem: vi.fn((key: string): string | null => store[key] ?? null),
    setItem: vi.fn((key: string, value: string) => { store[key] = value }),
    removeItem: vi.fn((key: string) => { delete store[key] }),
    clear: vi.fn(() => { store = {} }),
    get length() { return Object.keys(store).length },
    key: vi.fn((i: number): string | null => Object.keys(store)[i] ?? null),
  }
})()
Object.defineProperty(window, 'localStorage', { value: localStorageMock, writable: true })

/* ─── Helpers ───────────────────────────────────────────────────────── */

function renderToolbar(overrides: Partial<CollectionToolbarProps> = {}) {
  const defaults: CollectionToolbarProps = {
    searchQuery: '',
    onSearchChange: vi.fn(),
    viewMode: 'list',
    onViewModeChange: vi.fn(),
    selectedColors: [],
    onColorsChange: vi.fn(),
    colorMode: 'exact',
    onColorModeChange: vi.fn(),
    activeStatuses: [],
    onStatusChange: vi.fn(),
    ...overrides,
  }
  const result = render(<CollectionToolbar {...defaults} />)
  // Colour, status, Basic and Roll up live behind the Filters button.
  fireEvent.click(screen.getByRole('button', { name: /^Filters/ }))
  return { ...result, props: defaults }
}

/* ─── Tests ─────────────────────────────────────────────────────────── */

describe('CollectionToolbar', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorageMock.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('Search input', () => {
    it('renders a search input', () => {
      renderToolbar()
      expect(screen.getByLabelText('Search cards by name')).toBeInTheDocument()
    })

    it('debounces search by 300ms', () => {
      const onSearchChange = vi.fn()
      renderToolbar({ onSearchChange })

      const input = screen.getByLabelText('Search cards by name')
      fireEvent.change(input, { target: { value: 'sol' } })

      // Not called yet
      expect(onSearchChange).not.toHaveBeenCalled()

      // Advance 299ms — still not called
      act(() => { vi.advanceTimersByTime(299) })
      expect(onSearchChange).not.toHaveBeenCalled()

      // Advance 1ms more (total 300ms) — now called
      act(() => { vi.advanceTimersByTime(1) })
      expect(onSearchChange).toHaveBeenCalledWith('sol')
      expect(onSearchChange).toHaveBeenCalledTimes(1)
    })

    it('displays the current search query', () => {
      renderToolbar({ searchQuery: 'existing' })
      const input = screen.getByLabelText('Search cards by name') as HTMLInputElement
      expect(input.value).toBe('existing')
    })
  })

  describe('R1: prop-sync race (newer input vs. an older acknowledgement, and genuine external resets)', () => {
    it('preserves a newer keystroke when the parent later echoes back an older value the toolbar itself already committed', () => {
      const onSearchChange = vi.fn()
      const { rerender, props } = renderToolbar({ searchQuery: '', onSearchChange })
      const input = screen.getByLabelText('Search cards by name') as HTMLInputElement

      fireEvent.change(input, { target: { value: 'Sol' } })
      act(() => { vi.advanceTimersByTime(300) })
      expect(onSearchChange).toHaveBeenCalledWith('Sol')
      expect(onSearchChange).toHaveBeenCalledTimes(1)

      fireEvent.change(input, { target: { value: 'Sol Ring' } })
      // The parent hasn't re-rendered with the new value yet — it echoes
      // back the older value the toolbar itself just committed.
      rerender(<CollectionToolbar {...props} searchQuery="Sol" />)
      expect(input.value).toBe('Sol Ring')

      act(() => { vi.advanceTimersByTime(300) })
      expect(onSearchChange).toHaveBeenCalledWith('Sol Ring')
      expect(onSearchChange.mock.calls.filter((c) => c[0] === 'Sol Ring')).toHaveLength(1)
    })

    it('adopts a genuine external reset and cancels its own obsolete pending commit', () => {
      const onSearchChange = vi.fn()
      const { rerender, props } = renderToolbar({ searchQuery: 'Sol', onSearchChange })
      const input = screen.getByLabelText('Search cards by name') as HTMLInputElement

      fireEvent.change(input, { target: { value: 'Sol Ring' } })
      // A genuine external reset (e.g. a parent-initiated clear), not an
      // echo of anything the toolbar itself committed.
      rerender(<CollectionToolbar {...props} searchQuery="" />)
      expect(input.value).toBe('')

      act(() => { vi.advanceTimersByTime(300) })
      expect(onSearchChange).not.toHaveBeenCalled()
    })

    it('commits an empty string exactly once, 300ms after a clear that follows further typing', () => {
      const onSearchChange = vi.fn()
      renderToolbar({ searchQuery: 'Sol', onSearchChange })
      const input = screen.getByLabelText('Search cards by name') as HTMLInputElement

      fireEvent.change(input, { target: { value: 'Sol Ring' } })
      act(() => { vi.advanceTimersByTime(100) })
      fireEvent.change(input, { target: { value: '' } })

      act(() => { vi.advanceTimersByTime(299) })
      expect(onSearchChange).not.toHaveBeenCalled()

      act(() => { vi.advanceTimersByTime(1) })
      expect(onSearchChange).toHaveBeenCalledTimes(1)
      expect(onSearchChange).toHaveBeenCalledWith('')
    })
  })

  describe('Sorting', () => {
    it('has no sort menu or direction button (sorting is on the column headers)', () => {
      renderToolbar()
      expect(screen.queryByLabelText('Sort by field')).toBeNull()
      expect(screen.queryByTitle('Descending')).toBeNull()
    })
  })

  describe('View toggle', () => {
    it('renders list and grid buttons', () => {
      renderToolbar()
      expect(screen.getByLabelText('List view')).toBeInTheDocument()
      expect(screen.getByLabelText('Grid view')).toBeInTheDocument()
    })

    it('calls onViewModeChange and persists to localStorage', () => {
      const onViewModeChange = vi.fn()
      renderToolbar({ onViewModeChange })

      fireEvent.click(screen.getByLabelText('Grid view'))

      expect(onViewModeChange).toHaveBeenCalledWith('grid')
      expect(localStorageMock.setItem).toHaveBeenCalledWith('oracle:collection:viewMode', 'grid')
    })

    it('highlights the active view mode', () => {
      renderToolbar({ viewMode: 'grid' })
      const gridBtn = screen.getByLabelText('Grid view')
      expect(gridBtn).toHaveAttribute('aria-pressed', 'true')
    })
  })

  describe('By printing / By card selector', () => {
    it('is hidden when the page does not offer it', () => {
      renderToolbar()
      expect(screen.queryByRole('button', { name: 'By card' })).not.toBeInTheDocument()
    })

    it('shows both labelled options on the desktop bar, outside the Filters dropdown', () => {
      const { container } = renderToolbar({ rollup: false, onRollupChange: vi.fn() })
      expect(screen.getByRole('button', { name: 'By printing' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByRole('button', { name: 'By card' })).toHaveAttribute('aria-pressed', 'false')
      expect(screen.queryByRole('switch', { name: 'Roll up' })).not.toBeInTheDocument()
      expect(screen.queryByText('Roll up')).not.toBeInTheDocument()
      expect(container.querySelector('[data-slot="popover-content"] [aria-label="List rows"]')).toBeNull()
    })

    it('choosing By card turns roll up on and remembers it', () => {
      const onRollupChange = vi.fn()
      renderToolbar({ rollup: false, onRollupChange })
      fireEvent.click(screen.getByRole('button', { name: 'By card' }))
      expect(onRollupChange).toHaveBeenCalledWith(true)
      expect(localStorageMock.setItem).toHaveBeenCalledWith('oracle:collection:listRollup', 'true')
    })

    it('choosing By printing turns roll up off, and the active option does nothing', () => {
      const onRollupChange = vi.fn()
      renderToolbar({ rollup: true, onRollupChange })
      expect(screen.getByRole('button', { name: 'By card' })).toHaveAttribute('aria-pressed', 'true')
      fireEvent.click(screen.getByRole('button', { name: 'By card' }))
      expect(onRollupChange).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole('button', { name: 'By printing' }))
      expect(onRollupChange).toHaveBeenCalledWith(false)
      expect(localStorageMock.setItem).toHaveBeenCalledWith('oracle:collection:listRollup', 'false')
    })

    it('shows the same labels on mobile', () => {
      const original = window.matchMedia
      window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as unknown as typeof window.matchMedia
      try {
        render(<CollectionToolbar {...({ searchQuery: '', onSearchChange: vi.fn(), viewMode: 'list', onViewModeChange: vi.fn(), selectedColors: [], onColorsChange: vi.fn(), colorMode: 'exact', onColorModeChange: vi.fn(), activeStatuses: [], onStatusChange: vi.fn(), rollup: true, onRollupChange: vi.fn() } as CollectionToolbarProps)} />)
        expect(screen.getByRole('button', { name: 'By printing' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'By card' })).toHaveAttribute('aria-pressed', 'true')
        expect(screen.queryByText('Roll up')).not.toBeInTheDocument()
      } finally {
        window.matchMedia = original
      }
    })
  })

  describe('Color identity filter', () => {
    it('colourless replaces any chosen colours', () => {
      const onColorsChange = vi.fn()
      renderToolbar({ selectedColors: ['R', 'G'], onColorsChange })
      fireEvent.click(screen.getByLabelText('Colorless'))
      expect(onColorsChange).toHaveBeenCalledWith(['C'])
    })

    it('choosing a colour clears colourless', () => {
      const onColorsChange = vi.fn()
      renderToolbar({ selectedColors: ['C'], onColorsChange })
      fireEvent.click(screen.getByLabelText('Red'))
      expect(onColorsChange).toHaveBeenCalledWith(['R'])
    })

    it('renders WUBRG + Colorless buttons', () => {
      renderToolbar()
      expect(screen.getByLabelText('White')).toBeInTheDocument()
      expect(screen.getByLabelText('Blue')).toBeInTheDocument()
      expect(screen.getByLabelText('Black')).toBeInTheDocument()
      expect(screen.getByLabelText('Red')).toBeInTheDocument()
      expect(screen.getByLabelText('Green')).toBeInTheDocument()
      expect(screen.getByLabelText('Colorless')).toBeInTheDocument()
    })

    it('toggles a color on click', () => {
      const onColorsChange = vi.fn()
      renderToolbar({ selectedColors: ['W'], onColorsChange })

      // Add a color
      fireEvent.click(screen.getByLabelText('Blue'))
      expect(onColorsChange).toHaveBeenCalledWith(['W', 'U'])
    })

    it('removes a color on click when already selected', () => {
      const onColorsChange = vi.fn()
      renderToolbar({ selectedColors: ['W', 'U'], onColorsChange })

      fireEvent.click(screen.getByLabelText('White (selected)'))
      expect(onColorsChange).toHaveBeenCalledWith(['U'])
    })

    it('switches between Exact and Includes modes', () => {
      const onColorModeChange = vi.fn()
      renderToolbar({ colorMode: 'exact', onColorModeChange })

      fireEvent.click(screen.getByText('Includes'))
      expect(onColorModeChange).toHaveBeenCalledWith('includes')
    })
  })

  describe('Status filter', () => {
    it('renders all status options', () => {
      renderToolbar()
      expect(screen.getByText('All in deck')).toBeInTheDocument()
      expect(screen.getByText('Some in deck')).toBeInTheDocument()
      expect(screen.getByText('None in deck')).toBeInTheDocument()
      expect(screen.getByText('Short')).toBeInTheDocument()
    })

    it('toggles status on click', () => {
      const onStatusChange = vi.fn()
      renderToolbar({ activeStatuses: [], onStatusChange })

      fireEvent.click(screen.getByText('None in deck'))
      expect(onStatusChange).toHaveBeenCalledWith(['unplaced'])
    })

    it('removes status on click when already active', () => {
      const onStatusChange = vi.fn()
      renderToolbar({ activeStatuses: ['fullyPlaced', 'unplaced'], onStatusChange })

      fireEvent.click(screen.getByLabelText('All in deck (active)'))
      expect(onStatusChange).toHaveBeenCalledWith(['unplaced'])
    })
  })
})

describe('getPersistedViewMode', () => {
  beforeEach(() => {
    localStorageMock.clear()
    vi.clearAllMocks()
  })

  it('returns "grid" when nothing stored', () => {
    localStorageMock.getItem.mockReturnValue(null)
    expect(getPersistedViewMode()).toBe('grid')
  })

  it('returns stored value when valid', () => {
    localStorageMock.getItem.mockReturnValue('grid')
    expect(getPersistedViewMode()).toBe('grid')
  })

  it('returns "grid" when stored value is invalid', () => {
    localStorageMock.getItem.mockReturnValue('cards')
    expect(getPersistedViewMode()).toBe('grid')
  })
  describe('Filters bar', () => {
    it('counts active filters on the Filters button and shows a removable chip for each', () => {
      const onStatusChange = vi.fn()
      const onColorsChange = vi.fn()
      renderToolbar({ activeStatuses: ['unplaced'], onStatusChange, selectedColors: ['R'], onColorsChange })
      expect(screen.getByRole('button', { name: 'Filters (2 on)' })).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Remove filter: None in deck' }))
      expect(onStatusChange).toHaveBeenCalledWith([])
      fireEvent.click(screen.getByRole('button', { name: 'Remove filter: Red' }))
      expect(onColorsChange).toHaveBeenCalledWith([])
    })

    it('clears every filter at once', () => {
      const onStatusChange = vi.fn()
      const onBasicOnlyChange = vi.fn()
      renderToolbar({ activeStatuses: ['overAllocated'], onStatusChange, basicOnly: true, onBasicOnlyChange })
      fireEvent.click(screen.getByRole('button', { name: 'Clear all filters' }))
      expect(onStatusChange).toHaveBeenCalledWith([])
      expect(onBasicOnlyChange).toHaveBeenCalledWith(false)
    })

    it('remembers the Compact rows switch', () => {
      const onCompactChange = vi.fn()
      renderToolbar({ compact: false, onCompactChange })
      fireEvent.click(screen.getByRole('switch', { name: 'Compact' }))
      expect(onCompactChange).toHaveBeenCalledWith(true)
      expect(localStorageMock.setItem).toHaveBeenCalledWith('oracle:collection:compactRows', 'true')
    })

    it('can hide the List/Grid toggle', () => {
      renderToolbar({ hideViewToggle: true })
      expect(screen.queryByLabelText('Grid view')).not.toBeInTheDocument()
    })
  })

  describe('Basic filter', () => {
    it('is not shown unless the page supplies a handler', () => {
      renderToolbar()
      expect(screen.queryByRole('button', { name: /^Basic/ })).not.toBeInTheDocument()
    })
    it('toggles through onBasicOnlyChange and shows its pressed state', () => {
      const onBasicOnlyChange = vi.fn()
      renderToolbar({ basicOnly: false, onBasicOnlyChange })
      const btn = screen.getByRole('button', { name: 'Basic' })
      expect(btn).toHaveAttribute('aria-pressed', 'false')
      fireEvent.click(btn)
      expect(onBasicOnlyChange).toHaveBeenCalledWith(true)
    })
  })
})
