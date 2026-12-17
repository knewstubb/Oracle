'use client'

import { useState, useRef, useCallback, useEffect, type ComponentType, type ComponentProps } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Loader2, Bookmark, Crown, Check, X } from 'lucide-react'
import { toast } from 'sonner'
import { Switch } from '@/components/ui/switch'
import { createDeckInvalidators } from '@/hooks/useDeckQueryKeys'

// lucide-react forwards an SVG `title` attribute at runtime (it is part of the
// icon's accessibility handling) but the published prop types omit it. Widen
// just the two icons we pass a tooltip to, so `title` is typed.
type IconWithTitle = ComponentType<ComponentProps<typeof Crown> & { title?: string }>
const CrownIcon = Crown as IconWithTitle
const CheckIcon = Check as IconWithTitle

interface AddCardSearchProps {
  deckId: number
  /** Generic basics already in the deck, by name. Typing a basic's name offers "add a generic one". */
  genericBasicCounts?: Map<string, number>
  /** 'inline' renders the compact desktop bar control; 'sheet' renders a full-width mobile sheet stack. */
  layout?: 'inline' | 'sheet'
  /** Auto-focus the search input when mounted (used inside the mobile Add card sheet). */
  autoFocus?: boolean
}

/** Basic lands that can be added as a generic (untracked) slot. */
export const ADDABLE_GENERIC_BASICS = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Wastes'] as const

/** The generic basics whose name starts with what was typed (none in maybeboard mode or under 2 letters). */
export function matchGenericBasics(query: string): string[] {
  const q = query.trim().toLowerCase()
  if (q.length < 2) return []
  return ADDABLE_GENERIC_BASICS.filter((n) => n.toLowerCase().startsWith(q))
}

type Option = { kind: 'generic'; name: string } | { kind: 'card'; card: CardSuggestion }

interface CardSuggestion {
  name: string
  owned: boolean
  isCommander: boolean
}

/**
 * Smart autocomplete search input for adding a card to a deck.
 * Uses /api/cards/search which queries local database first (with ranking),
 * then supplements with Scryfall for cards not in our database.
 * 
 * Features:
 * - Prioritizes commanders, owned cards, and deck color identity matches
 * - Shows ownership and commander indicators
 * - Supports adding cards directly to Maybeboard via toggle
 */
export function AddCardSearch({ deckId, genericBasicCounts, layout = 'inline', autoFocus = false }: AddCardSearchProps) {
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<CardSuggestion[]>([])
  const [showDropdown, setShowDropdown] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(-1)
  const [addToMaybeboard, setAddToMaybeboard] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const queryClient = useQueryClient()

  // Fetch suggestions from smart search endpoint
  const fetchSuggestions = useCallback(async (q: string) => {
    // Cancel any in-flight request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }

    if (q.length < 2) {
      setSuggestions([])
      setShowDropdown(false)
      setIsLoading(false)
      return
    }

    // Create new abort controller for this request
    const controller = new AbortController()
    abortControllerRef.current = controller
    setIsLoading(true)

    try {
      // Use smart search endpoint with deck context for better ranking
      const res = await fetch(
        `/api/cards/search?q=${encodeURIComponent(q)}&deckId=${deckId}`,
        { signal: controller.signal }
      )
      const json = await res.json()
      
      // Only update state if this request wasn't aborted
      if (!controller.signal.aborted) {
        const data: CardSuggestion[] = json.data ?? []
        setSuggestions(data)
        setShowDropdown(data.length > 0 || matchGenericBasics(q).length > 0)
        setHighlightedIndex(-1)
        setIsLoading(false)
      }
    } catch (err) {
      // Ignore abort errors, handle other errors
      if (err instanceof Error && err.name === 'AbortError') {
        return
      }
      if (!controller.signal.aborted) {
        setSuggestions([])
        setShowDropdown(false)
        setIsLoading(false)
      }
    }
  }, [deckId])

  // Debounced input handler
  const handleInputChange = useCallback((value: string) => {
    setQuery(value)
    
    // Clear pending debounce
    if (debounceRef.current) clearTimeout(debounceRef.current)
    
    // Show loading state immediately for better feedback
    if (value.length >= 2) {
      setIsLoading(true)
      if (matchGenericBasics(value).length > 0) setShowDropdown(true)
    } else {
      setIsLoading(false)
      setSuggestions([])
      setShowDropdown(false)
    }
    
    // Debounce the actual fetch
    debounceRef.current = setTimeout(() => fetchSuggestions(value), 150)
  }, [fetchSuggestions])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
      if (abortControllerRef.current) abortControllerRef.current.abort()
    }
  }, [])

  // Add card mutation
  const addCardMutation = useMutation({
    mutationFn: async (cardName: string) => {
      const body: { cardName: string; category?: string } = { cardName }
      if (addToMaybeboard) {
        body.category = 'Maybeboard'
      }
      const res = await fetch(`/api/decks/${deckId}/cards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'Failed to add card')
      }
      return res.json()
    },
    onMutate: async (cardName) => {
      // Show toast immediately for snappy feedback
      toast.success(addToMaybeboard ? `Added ${cardName} to Maybeboard` : `Added ${cardName}`)
      
      // Clear UI immediately
      setQuery('')
      setSuggestions([])
      setShowDropdown(false)
      
      // Return context for potential rollback (card name for error message)
      return { cardName }
    },
    onSuccess: () => {
      // Trigger background refetch to sync with server
      const { invalidateDeck } = createDeckInvalidators(queryClient)
      invalidateDeck(deckId)
    },
    onError: (err, _cardName, context) => {
      toast.error(err.message || `Failed to add ${context?.cardName}`)
    },
  })

  const addGenericMutation = useMutation({
    mutationFn: async (name: string) => {
      const res = await fetch(`/api/decks/${deckId}/generic-basics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cardName: name, count: (genericBasicCounts?.get(name) ?? 0) + 1 }),
      })
      if (!res.ok) throw new Error(`Couldn't add a generic ${name}`)
      return res.json()
    },
    onMutate: (name) => {
      setQuery('')
      setSuggestions([])
      setShowDropdown(false)
      return { name }
    },
    onSuccess: (_d, name) => {
      toast.success(`Added a generic ${name}`)
      const { invalidateDeck } = createDeckInvalidators(queryClient)
      invalidateDeck(deckId)
    },
    onError: (err) => toast.error(err.message),
  })

  const genericMatches = addToMaybeboard ? [] : matchGenericBasics(query)
  const options: Option[] = [
    ...genericMatches.map((name) => ({ kind: 'generic' as const, name })),
    ...suggestions.map((card) => ({ kind: 'card' as const, card })),
  ]
  const dropdownOpen = showDropdown && options.length > 0

  // Select a suggestion
  const selectOption = useCallback((option: Option) => {
    if (option.kind === 'generic') addGenericMutation.mutate(option.name)
    else addCardMutation.mutate(option.card.name)
    if (layout === 'sheet') inputRef.current?.focus()
  }, [addCardMutation, addGenericMutation, layout])

  // Keyboard navigation
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (!dropdownOpen) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightedIndex((prev) => Math.min(prev + 1, options.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightedIndex((prev) => Math.max(prev - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (highlightedIndex >= 0 && highlightedIndex < options.length) {
        selectOption(options[highlightedIndex])
      }
    } else if (e.key === 'Escape') {
      setShowDropdown(false)
      setHighlightedIndex(-1)
    }
  }, [dropdownOpen, options, highlightedIndex, selectOption])

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current && !dropdownRef.current.contains(e.target as Node) &&
        inputRef.current && !inputRef.current.contains(e.target as Node)
      ) {
        setShowDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  if (layout === 'sheet') {
    const trimmed = query.trim()
    return (
      <div className="space-y-3 pt-1">
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2">
            {addCardMutation.isPending || addGenericMutation.isPending || isLoading ? (
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
            ) : (
              <Plus className="size-4 text-muted-foreground" />
            )}
          </span>
          <input
            ref={inputRef}
            type="text"
            autoFocus={autoFocus}
            value={query}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={addToMaybeboard ? 'Search card for Maybeboard…' : 'Search card to add…'}
            disabled={addCardMutation.isPending || addGenericMutation.isPending}
            className={`h-11 w-full rounded-lg border bg-[var(--bg-surface)] pl-9 pr-9 text-[length:var(--fs-md)] text-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-50 ${
              addToMaybeboard
                ? 'border-amber-500/60 focus:border-amber-500'
                : 'border-[var(--border-default)] focus:border-[var(--accent-primary)]'
            }`}
            aria-label={addToMaybeboard ? 'Search for a card to add to maybeboard' : 'Search for a card to add'}
            aria-expanded={trimmed.length >= 2 && options.length > 0}
            aria-autocomplete="list"
            role="combobox"
          />
          {query.length > 0 && (
            <button
              type="button"
              onClick={() => handleInputChange('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex min-h-11 items-center justify-between rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-[length:var(--fs-sm)]">
          <label
            htmlFor="add-to-maybeboard-switch"
            className={`flex flex-1 cursor-pointer items-center gap-2 py-2 ${addToMaybeboard ? 'font-medium text-amber-500' : 'text-foreground'}`}
          >
            <Bookmark className={`size-4 ${addToMaybeboard ? 'fill-current' : 'text-muted-foreground'}`} aria-hidden="true" />
            Add to Maybeboard
          </label>
          <Switch
            id="add-to-maybeboard-switch"
            checked={addToMaybeboard}
            onCheckedChange={setAddToMaybeboard}
            aria-label="Add to Maybeboard"
          />
        </div>

        {trimmed.length >= 2 && options.length > 0 && (
          <div
            ref={dropdownRef}
            className="overflow-hidden rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)]"
            role="listbox"
          >
            {options.map((option, idx) => option.kind === 'generic' ? (
              <button
                key={`generic-${option.name}`}
                type="button"
                role="option"
                aria-selected={idx === highlightedIndex}
                onClick={() => selectOption(option)}
                className={`flex min-h-11 w-full items-center gap-2 border-b border-[var(--border-subtle)] px-3 text-left text-[length:var(--fs-sm)] last:border-b-0 transition-colors ${
                  idx === highlightedIndex
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'text-foreground hover:bg-white/[0.05]'
                }`}
              >
                <span className="flex-1 truncate">{option.name}</span>
                <span className={`shrink-0 text-[length:var(--fs-xs)] ${idx === highlightedIndex ? 'text-white/80' : 'text-muted-foreground'}`}>
                  Generic basic
                </span>
              </button>
            ) : (() => { const suggestion = option.card; return (
              <button
                key={suggestion.name}
                type="button"
                role="option"
                aria-selected={idx === highlightedIndex}
                onClick={() => selectOption(option)}
                className={`flex min-h-11 w-full items-center gap-2 border-b border-[var(--border-subtle)] px-3 text-left text-[length:var(--fs-sm)] last:border-b-0 transition-colors ${
                  idx === highlightedIndex
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'text-foreground hover:bg-white/[0.05]'
                }`}
              >
                <span className="flex-1 truncate">{suggestion.name}</span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {suggestion.isCommander && (
                    <CrownIcon
                      className={`size-3.5 ${idx === highlightedIndex ? 'text-amber-200' : 'text-amber-500'}`}
                      title="Commander"
                    />
                  )}
                  {suggestion.owned && (
                    <CheckIcon
                      className={`size-3.5 ${idx === highlightedIndex ? 'text-emerald-200' : 'text-emerald-500'}`}
                      title="Owned"
                    />
                  )}
                </span>
              </button>
            ) })())}
          </div>
        )}

        {trimmed.length >= 2 && !isLoading && options.length === 0 && (
          <p className="py-3 text-center text-[length:var(--fs-sm)] text-muted-foreground">
            No matching cards found.
          </p>
        )}

        {trimmed.length < 2 && (
          <p className="py-2 text-center text-[length:var(--fs-xs)] text-muted-foreground">
            Type at least 2 letters to search for a card.
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="relative flex items-center gap-1">
      {/* Maybeboard toggle */}
      <button
        type="button"
        onClick={() => setAddToMaybeboard(!addToMaybeboard)}
        className={`flex h-8 items-center justify-center rounded-lg border px-2 transition-colors ${
          addToMaybeboard
            ? 'border-amber-500/50 bg-amber-500/10 text-amber-500'
            : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-muted-foreground hover:text-foreground'
        }`}
        title={addToMaybeboard ? 'Adding to Maybeboard (click to add to deck)' : 'Click to add to Maybeboard instead'}
        aria-pressed={addToMaybeboard}
        aria-label={addToMaybeboard ? 'Adding to Maybeboard' : 'Add to Maybeboard'}
      >
        <Bookmark className={`size-3.5 ${addToMaybeboard ? 'fill-current' : ''}`} />
      </button>

      <div className="relative">
        {/* Search/loading icon inside the field */}
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2">
          {addCardMutation.isPending || addGenericMutation.isPending || isLoading ? (
            <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
          ) : (
            <Plus className="size-3.5 text-muted-foreground" />
          )}
        </span>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => handleInputChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => { if (options.length > 0) setShowDropdown(true) }}
          placeholder={addToMaybeboard ? 'Add to maybeboard...' : 'Add card...'}
          disabled={addCardMutation.isPending || addGenericMutation.isPending}
          className={`h-8 w-48 rounded-lg border bg-[var(--bg-surface)] pl-8 pr-3 text-[length:var(--fs-sm)] text-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-50 ${
            addToMaybeboard
              ? 'border-amber-500/50 focus:border-amber-500'
              : 'border-[var(--border-default)] focus:border-[var(--accent-primary)]'
          }`}
          aria-label={addToMaybeboard ? 'Search for a card to add to maybeboard' : 'Search for a card to add'}
          aria-expanded={dropdownOpen}
          aria-autocomplete="list"
          role="combobox"
        />
      </div>

      {/* Autocomplete dropdown */}
      {dropdownOpen && (
        <div
          ref={dropdownRef}
          className="absolute left-0 top-full z-50 mt-1 max-h-[240px] w-72 overflow-y-auto rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-lg"
          role="listbox"
        >
          {options.map((option, idx) => option.kind === 'generic' ? (
            <button
              key={`generic-${option.name}`}
              type="button"
              role="option"
              aria-selected={idx === highlightedIndex}
              onClick={() => selectOption(option)}
              className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-[length:var(--fs-sm)] transition-colors ${
                idx === highlightedIndex
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-foreground hover:bg-white/[0.05]'
              }`}
            >
              <span className="flex-1 truncate">{option.name}</span>
              <span className={`shrink-0 text-[length:var(--fs-xs)] ${idx === highlightedIndex ? 'text-white/80' : 'text-muted-foreground'}`}>
                Generic basic
              </span>
            </button>
          ) : (() => { const suggestion = option.card; return (
            <button
              key={suggestion.name}
              type="button"
              role="option"
              aria-selected={idx === highlightedIndex}
              onClick={() => selectOption(option)}
              className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-[length:var(--fs-sm)] transition-colors ${
                idx === highlightedIndex
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-foreground hover:bg-white/[0.05]'
              }`}
            >
              <span className="flex-1 truncate">{suggestion.name}</span>
              {/* Indicators */}
              <span className="flex shrink-0 items-center gap-1">
                {suggestion.isCommander && (
                  <CrownIcon
                    className={`size-3 ${idx === highlightedIndex ? 'text-amber-200' : 'text-amber-500'}`}
                    title="Commander"
                  />
                )}
                {suggestion.owned && (
                  <CheckIcon
                    className={`size-3 ${idx === highlightedIndex ? 'text-emerald-200' : 'text-emerald-500'}`}
                    title="Owned"
                  />
                )}
              </span>
            </button>
          ) })())}
        </div>
      )}
    </div>
  )
}
