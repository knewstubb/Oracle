'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveUserRefresh } from '@/hooks/useLiveRefresh'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, ChevronDown, ChevronRight, Loader2, Plus, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { DeckImportButton } from '@/components/DeckImportButton'
import { useNewDeck } from '@/contexts/NewDeckContext'
import { CollectionImportButton, CollectionImportDialogHost } from '@/components/collection/CollectionImportButton'
import { DeckTile, StatusIcon, STATUS_BADGE } from '@/components/DeckTile'
import { DecksRail } from '@/components/decks/DecksRail'
import {
  DECK_GROUP_STORAGE_KEY, DECK_PRESETS, deckInGroup, folderCounts as countFolders, folderIdOf,
  parseSavedGroup, presetCounts as countPresets, type DeckGroup,
} from '@/lib/deck-library-groups'
import { BAR_CONTROL_CLASS } from '@/components/collection/CollectionToolbar'
import { PageBar, PageFooter } from '@/components/layout/PageRail'
import { moveInOrder } from '@/lib/deck-order'
import { useSaveDeckOrder } from '@/hooks/useSaveDeckOrder'

interface Deck {
  id: number
  name: string
  commander_name: string
  commander_scryfall_id: string
  colour_identity: string
  card_count: number
  deck_type: string | null
  status: 'brewing' | 'assembling' | 'playable' // Automatic, from the sleeved cards
  conflictCount?: number
  sleevedCount?: number
  format?: string | null
  pipDistribution?: Record<string, number> | null
  hasBrew?: boolean  // Has an active brew session
  folder_id?: number | null
}

interface DeckFolder {
  id: number
  name: string
  color: string | null
}

interface DecksResponse {
  decks: Deck[]
  folders: DeckFolder[]
  hasCollection: boolean
}

interface DeckDetailsResponse {
  pips: Record<string, Record<string, number>>
  sleeved?: Record<string, number>
  unresolved: Record<string, { availableCount: number; claimedCount: number; unownedCount: number; failed: boolean }>
}

function parseColourIdentity(ci: string | null | undefined): string[] {
  if (!ci) return []
  return ci.split(',').flatMap(s => s.trim().length === 1 ? [s.trim()] : s.trim().split(''))
}

/**
 * Deck grid track sizing.
 *
 * Tracks are counted from the deck tile's minimum width (DeckTile is
 * `aspect-[236/260]` and floors at 200px) and then grow with `1fr`, so:
 *   - the last column always ends flush with the content edge (a fixed max
 *     track size such as 280px leaves dead space on the right), and
 *   - tiles shrink rather than staying oversized when that shrink buys
 *     another column.
 *
 * `auto-fill` (not `auto-fit`) keeps tile size stable when a row is not full —
 * with fewer decks the empty tracks simply stay empty.
 */
const DECK_GRID_COLUMNS = 'repeat(auto-fill, minmax(min(100%, 200px), 1fr))'

/** How the deck list is grouped. Remembered between visits. */
type DeckGroupBy = 'none' | 'status'
const DECK_GROUP_KEY = 'oracle:decks:groupBy'
/** Section order when grouped by status. */
const STATUS_SECTION_ORDER = ['playable', 'assembling', 'brewing'] as const

function readGroupBy(): DeckGroupBy {
  if (typeof window === 'undefined') return 'none'
  try {
    return localStorage.getItem(DECK_GROUP_KEY) === 'status' ? 'status' : 'none'
  } catch {
    return 'none'
  }
}

const LIVE_KEYS = [['decks'], ['connector', 'pending-count']] as const
export default function DashboardPage() {
  // Deck list updates by itself when Claude creates or changes a deck.
  useLiveUserRefresh(LIVE_KEYS)

  const queryClient = useQueryClient()

  const { data, isLoading, error } = useQuery<DecksResponse>({
    queryKey: ['decks'],
    queryFn: () => fetch('/api/decks').then(r => {
      if (!r.ok) throw new Error('Failed to load decks')
      return r.json()
    }),
    staleTime: 5 * 60 * 1000, // 5 min — consider fresh
    gcTime: 60 * 60 * 1000, // 1 hour — keep in cache
    refetchOnWindowFocus: false, // Don't refetch on tab switch
  })

  // Colour pips and the available/claimed/unowned counts arrive after the
  // tiles: they need the slowest lookups, so they load separately and fill in.
  const { data: detailsData } = useQuery<DeckDetailsResponse>({
    queryKey: ['decks', 'details'],
    queryFn: () => fetch('/api/decks/details').then(r => {
      if (!r.ok) throw new Error('Failed to load deck details')
      return r.json()
    }),
    enabled: data !== undefined,
    staleTime: 5 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
  const decks = useMemo(
    () => data?.decks.map(d => {
      const pips = detailsData?.pips?.[d.id]
      // Once the details have arrived, a deck missing from `sleeved` has none sleeved.
      const sleevedCount = detailsData?.sleeved ? (detailsData.sleeved[d.id] ?? 0) : undefined
      if (!pips && sleevedCount === undefined) return d
      return {
        ...d,
        ...(sleevedCount !== undefined ? { sleevedCount } : {}),
        ...(pips ? { pipDistribution: pips } : {}),
      }
    }),
    [data, detailsData]
  )
  const folders = data?.folders ?? []
  const hasCollection = data?.hasCollection ?? false

  const total = decks?.length ?? 0

  // Don't show empty state until we've actually loaded data once
  // This prevents flashing empty state on refetch
  const hasNothingAtAll = !isLoading && data !== undefined && total === 0

  // Show loading state first
  if (isLoading) {
    return (
      <div className="flex h-full flex-col bg-[var(--bg-canvas)]">
        <div className="mx-auto flex h-full w-full max-w-[var(--content-max-width)] flex-col">
          <div className="flex-1 overflow-y-auto px-5 py-5">
            <div className="space-y-8">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-32 rounded-xl" />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Empty state
  if (hasNothingAtAll) {
    return (
      <div className="flex h-full flex-col bg-[var(--bg-canvas)]">
        <div className="mx-auto flex h-full w-full max-w-[var(--content-max-width)] flex-col">
          <div className="flex flex-1 flex-col items-center justify-center px-5 py-24 text-center">
            {hasCollection ? (
              // User has collection but no decks — focus on deck creation
              <>
                <h2 className="text-[length:var(--fs-xl)] font-medium text-foreground mb-2">
                  No decks yet
                </h2>
                <p className="mb-8 max-w-md text-[length:var(--fs-md)] text-muted-foreground">
                  Start building your first deck
                </p>
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <NewDeckButton variant="primary" />
                  <DeckImportButton variant="secondary" />
                </div>
              </>
            ) : (
              // New user — two ways in: import a collection or import a deck
              <>
                <h2 className="text-[length:var(--fs-xl)] font-medium text-foreground mb-2">
                  Welcome to The Oracle
                </h2>
                <p className="mb-6 max-w-md text-[length:var(--fs-md)] text-muted-foreground">
                  Track your physical MTG collection at the individual-card level. Import your collection or a deck to start.
                </p>
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <CollectionImportButton withDialog={false} label="Import collection" variant="default" />
                  <DeckImportButton variant="secondary" />
                </div>
                <p className="mt-2 text-[length:var(--fs-xs)] text-muted-foreground">
                  Import from Archidekt, Moxfield or ManaBox
                </p>
                <div className="mt-6 flex items-center gap-4 text-[length:var(--fs-sm)] text-muted-foreground">
                  <NewDeckButton />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col bg-[var(--bg-canvas)]">
      {error && (
        <div
          role="alert"
          className="mx-5 mt-5 flex items-center gap-2 rounded-lg bg-destructive/10 px-4 py-3 text-[length:var(--fs-md)] text-destructive"
        >
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">
            Couldn&apos;t load decks. {(error as Error).message}
          </span>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => queryClient.invalidateQueries({ queryKey: ['decks'] })}
          >
            <RefreshCw className="size-3.5" aria-hidden="true" data-icon="inline-start" />
            Retry
          </Button>
        </div>
      )}
      <div className="min-h-0 flex-1">
        <DecksSection
          decks={decks ?? []}
          folders={folders}
          actions={(
            <>
              <DeckImportButton />
              <NewDeckButton />
              <CollectionImportDialogHost />
            </>
          )}
        />
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// Decks Section (grouped grid)
// ═══════════════════════════════════════════════════════════════════════════════

/** Opens the shared New Deck modal (mounted in the app layout). */
function NewDeckButton({ variant = 'default', size, label = 'New Deck' }: { variant?: 'default' | 'primary'; size?: 'sm'; label?: string }) {
  const { openNewDeck } = useNewDeck()
  return (
    <Button type="button" size={size} variant={variant === 'primary' ? 'default' : 'outline'} className="gap-2" onClick={openNewDeck} aria-haspopup="dialog">
      <Plus className="size-4" aria-hidden="true" />
      {label}
    </Button>
  )
}

function DecksSection({ decks, folders, actions }: { decks: Deck[]; folders: DeckFolder[]; actions?: React.ReactNode }) {
  const [savedGroup, setSavedGroup] = useState<DeckGroup>(() => {
    try {
      return parseSavedGroup(localStorage.getItem(DECK_GROUP_STORAGE_KEY), folders.map(f => f.id))
    } catch {
      return 'all'
    }
  })
  // A folder deleted since the choice was made quietly falls back to All.
  const selectedGroup: DeckGroup = parseSavedGroup(savedGroup, folders.map(f => f.id))
  const selectedFolderId = folderIdOf(selectedGroup)
  const selectGroup = (group: DeckGroup) => {
    setSavedGroup(group)
    try {
      localStorage.setItem(DECK_GROUP_STORAGE_KEY, group)
    } catch {
      // localStorage unavailable: the choice just isn't remembered
    }
  }
  const [groupBy, setGroupBy] = useState<DeckGroupBy>(readGroupBy)
  const [collapsedStatuses, setCollapsedStatuses] = useState<Set<string>>(new Set())

  const changeGroupBy = (value: DeckGroupBy) => {
    setGroupBy(value)
    try {
      localStorage.setItem(DECK_GROUP_KEY, value)
    } catch {
      // localStorage unavailable: the choice just isn't remembered
    }
  }
  const toggleStatusSection = (status: string) =>
    setCollapsedStatuses(prev => {
      const next = new Set(prev)
      if (next.has(status)) next.delete(status)
      else next.add(status)
      return next
    })

  const filteredDecks = decks.filter(d => deckInGroup(d, selectedGroup))

  const total = filteredDecks.length
  const filterOn = selectedGroup !== 'all'
  const { saveOrder, saving } = useSaveDeckOrder()
  // Carrying a tile. `spot` is where a drop would land inside the carried deck's own group.
  const [drag, setDrag] = useState<{ id: number; group: string } | null>(null)
  const [spot, setSpot] = useState<{ group: string; beforeId: number | null } | null>(null)
  const [chipOver, setChipOver] = useState<string | null>(null) // name of the folder chip under the pointer
  const [refusal, setRefusal] = useState<{ kind: 'filter' } | { kind: 'group'; group: string } | null>(null)
  const labelRef = useRef<HTMLDivElement>(null)
  const nameOf = (id: number) => decks.find(d => d.id === id)?.name ?? 'deck'
  const groupKeyOf = (deck: Deck) => (groupBy === 'status' ? deck.status : 'all')
  const groupLabel = (g: string) => (g in STATUS_BADGE ? STATUS_BADGE[g as keyof typeof STATUS_BADGE].label : g)

  // The pointer label follows the carried tile.
  useEffect(() => {
    if (!drag) return
    const move = (e: DragEvent) => {
      const el = labelRef.current
      if (el) el.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 16}px)`
    }
    document.addEventListener('dragover', move)
    return () => document.removeEventListener('dragover', move)
  }, [drag])

  const dropLabel = !drag
    ? null
    : chipOver
      ? `File in ${chipOver}`
      : refusal?.kind === 'filter'
        ? `Reordering is off while ${selectedFolderId !== null ? 'a folder' : 'a group'} is open`
        : refusal?.kind === 'group'
          ? `Not in ${groupLabel(refusal.group)}: status comes from a deck's cards`
          : spot
            ? spot.beforeId === null ? 'Move to the end' : `Move before ${nameOf(spot.beforeId)}`
            : null

  const endDrag = (e: React.DragEvent) => {
    // A drop the screen refused ends with no drop effect: say why (a grey message, nothing failed).
    if (e.dataTransfer.dropEffect === 'none' && refusal) {
      toast.info(
        refusal.kind === 'filter'
          ? `Reordering is off while ${selectedFolderId !== null ? 'a folder' : 'a group'} is open. Show all decks to reorder.`
          : "Decks stay in their status group. Status comes from a deck's cards, so it can't be set by moving a tile.",
      )
    }
    setDrag(null)
    setSpot(null)
    setChipOver(null)
    setRefusal(null)
  }

  // Tiles of one group in the order shown, with the carried tile at the spot it would land in.
  const withSpot = (list: Deck[], group: string): Deck[] => {
    if (!drag || !spot || spot.group !== group || chipOver) return list
    const moved = list.find(d => d.id === drag.id)
    if (!moved) return list
    const rest = list.filter(d => d.id !== drag.id)
    const at = spot.beforeId === null ? rest.length : rest.findIndex(d => d.id === spot.beforeId)
    return at < 0 ? list : [...rest.slice(0, at), moved, ...rest.slice(at)]
  }

  const commitDrop = (list: Deck[]) => {
    if (!drag || !spot) return
    const next = moveInOrder(decks.map(d => d.id), list.map(d => d.id), drag.id, spot.beforeId)
    if (next) saveOrder(next)
  }

  // Drag handling for one group's tiles (the plain grid is one group).
  const zoneProps = (group: string, list: Deck[]) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!drag) return
      if (filterOn) return setRefusal({ kind: 'filter' })
      if (group !== drag.group) return setRefusal({ kind: 'group', group })
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      setRefusal(null)
      // Pointer below the last row, on the grid itself: the very end.
      const last = e.currentTarget.querySelector('[data-deck-slot]:last-of-type')
      if (e.target === e.currentTarget && last && e.clientY > last.getBoundingClientRect().bottom && spot?.beforeId !== null) {
        setSpot({ group, beforeId: null })
      }
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSpot(null)
    },
    onDrop: (e: React.DragEvent) => {
      if (!drag || filterOn || group !== drag.group) return
      e.preventDefault()
      commitDrop(list)
    },
  })

  const tileDragOver = (e: React.DragEvent, deck: Deck, group: string, list: Deck[]) => {
    if (!drag || filterOn || group !== drag.group) return // the zone refuses
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    e.stopPropagation()
    setRefusal(null)
    if (deck.id === drag.id) return
    const rect = e.currentTarget.getBoundingClientRect()
    const rest = list.filter(d => d.id !== drag.id)
    const i = rest.findIndex(d => d.id === deck.id)
    const beforeId = e.clientX < rect.left + rect.width / 2 ? deck.id : rest[i + 1]?.id ?? null
    if (spot?.group !== group || spot.beforeId !== beforeId) setSpot({ group, beforeId })
  }

  // Compute deck counts per folder
  const folderCountMap = countFolders(decks)
  const presetCountMap = countPresets(decks)
  const groupTitle = selectedFolderId !== null
    ? folders.find(f => f.id === selectedFolderId)?.name ?? 'Folder'
    : DECK_PRESETS.find(p => p.key === selectedGroup)?.label === 'All' ? 'All Decks' : DECK_PRESETS.find(p => p.key === selectedGroup)?.label

  const renderDeckGrid = (deckList: Deck[], group: string) => (
    <div
      className="grid gap-3 max-md:gap-2 max-md:!grid-cols-2"
      style={{ gridTemplateColumns: DECK_GRID_COLUMNS }}
      {...(groupBy === 'none' ? zoneProps(group, deckList) : {})}
    >
      {withSpot(deckList, group).map((deck) => {
        const carried = drag?.id === deck.id && !filterOn
        return (
          <div
            key={deck.id}
            data-deck-slot
            className="relative"
            onDragStart={() => setDrag({ id: deck.id, group: groupKeyOf(deck) })}
            onDragEnd={endDrag}
            onDragOver={(e) => tileDragOver(e, deck, group, deckList)}
          >
            <div className={carried ? 'opacity-0' : undefined} aria-hidden={carried || undefined}>
              <DeckTile
                id={deck.id}
                name={deck.name}
                commanderName={deck.commander_name}
                commanderScryfallId={deck.commander_scryfall_id}
                colourIdentity={parseColourIdentity(deck.colour_identity)}
                cardCount={deck.card_count}
                sleevedCount={deck.sleevedCount}
                status={deck.status}
                conflictCount={deck.conflictCount}
                format={deck.format}
                pipDistribution={deck.pipDistribution ?? undefined}
                hasBrew={deck.hasBrew}
                folderId={deck.folder_id}
                folders={folders}
                dragLocked={saving}
              />
            </div>
            {carried && (
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl border-2 border-dashed border-[var(--accent-primary-text)] bg-[var(--accent-primary)]/10 text-[length:var(--fs-sm)] text-[var(--accent-primary-text)]"
              >
                Drop here
              </div>
            )}
          </div>
        )
      })}
    </div>
  )

  return (
    <div className="flex h-full flex-col md:flex-row">
      <DecksRail
        selected={selectedGroup}
        onSelect={selectGroup}
        presetCounts={presetCountMap}
        folders={folders}
        folderCounts={folderCountMap}
        subtitle={`${decks.length} deck${decks.length === 1 ? '' : 's'}`}
        groupBy={groupBy}
        onGroupByChange={changeGroupBy}
        actions={actions}
        carrying={drag !== null}
        onDropTarget={(name) => {
          setChipOver(name)
          if (name) setRefusal(null)
        }}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <PageBar className="max-md:hidden">
        <span className="truncate text-[length:var(--fs-sm)] font-medium" data-testid="decks-group-title">{groupTitle}</span>
        {saving && (
          <span role="status" className="flex items-center gap-1.5 text-[length:var(--fs-xs)] text-[var(--text-secondary)]">
            <Loader2 className="size-3 animate-spin" aria-hidden="true" />
            Saving order…
          </span>
        )}
        <span className="flex-1" />
        {filterOn && (
          <span
            className="hidden text-[length:var(--fs-xs)] sm:inline"
            style={{ color: refusal?.kind === 'filter' ? 'var(--text-primary)' : 'var(--text-secondary)' }}
          >
            Reordering is off while {selectedFolderId !== null ? 'a folder' : 'a group'} is open. Dropping on a folder in the rail still files a deck.
          </span>
        )}
        {filterOn && (
          <button
            type="button"
            onClick={() => selectGroup('all')}
            className="text-[length:var(--fs-xs)] text-[var(--accent-primary-text)] hover:underline"
          >
            ← Show all decks
          </button>
        )}
        <select
          value={groupBy}
          onChange={(e) => changeGroupBy(e.target.value as DeckGroupBy)}
          className={BAR_CONTROL_CLASS}
          aria-label="Group by"
        >
          <option value="none">Group: None</option>
          <option value="status">Group: Status</option>
        </select>
        <div className="flex shrink-0 items-center gap-2 whitespace-nowrap" data-testid="decks-bar-actions">
          <NewDeckButton size="sm" label="New deck" variant="primary" />
          <DeckImportButton variant="secondary" className="h-7 px-2.5 text-[length:var(--fs-sm)]" />
          <CollectionImportDialogHost />
        </div>
      </PageBar>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
      <div className="mx-auto w-full max-w-[var(--content-max-width)]">

      {/* One grid in the saved deck order, or one section per status (Playable, Assembling, Brewing) */}
      {total > 0 && groupBy === 'none' && renderDeckGrid(filteredDecks, 'all')}
      {total > 0 && groupBy === 'status' && (
        <div className="space-y-6">
          {STATUS_SECTION_ORDER.map((status) => {
            const sectionDecks = filteredDecks.filter(d => d.status === status)
            if (sectionDecks.length === 0) return null
            const badge = STATUS_BADGE[status]
            const collapsed = collapsedStatuses.has(status)
            const dragging = drag !== null && !filterOn
            const own = dragging && drag.group === status
            const other = dragging && drag.group !== status
            return (
              <section
                key={status}
                aria-label={badge.label}
                className={other ? 'opacity-45' : undefined}
                style={refusal?.kind === 'group' && refusal.group === status ? { outline: '2px solid var(--signal-warning)', outlineOffset: 4, borderRadius: 8 } : undefined}
                {...zoneProps(status, sectionDecks)}
              >
                <button
                  type="button"
                  onClick={() => toggleStatusSection(status)}
                  className="mb-3 flex w-full items-center gap-2 border-b px-1 py-2 text-left hover:opacity-80"
                  style={{ borderColor: collapsed ? 'transparent' : 'var(--border-default)' }}
                  aria-expanded={!collapsed}
                >
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded-full"
                    style={{ backgroundColor: badge.colour }}
                    aria-hidden="true"
                  >
                    <StatusIcon status={status} />
                  </span>
                  <span className="text-[length:var(--fs-sm)] font-medium uppercase tracking-wide text-muted-foreground">
                    {badge.label} ({sectionDecks.length})
                  </span>
                  {own && <span className="text-[length:var(--fs-xs)] normal-case text-[var(--text-secondary)]">Moving within {badge.label}</span>}
                  {other && <span className="text-[length:var(--fs-xs)] normal-case text-[var(--text-secondary)]">Can&apos;t drop here: a deck&apos;s status comes from its cards</span>}
                  <span className="flex-1" />
                  {collapsed ? (
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  )}
                </button>
                {!collapsed && renderDeckGrid(sectionDecks, status)}
              </section>
            )
          })}
        </div>
      )}
      
      {total === 0 && filterOn && (
        <p className="text-[length:var(--fs-sm)] text-muted-foreground">
          {selectedFolderId !== null ? 'No decks in this folder yet.' : `No ${groupTitle?.toLowerCase()} decks right now.`}
        </p>
      )}

      {dropLabel && (
        <div
          ref={labelRef}
          role="presentation"
          className="pointer-events-none fixed left-0 top-0 z-50 max-w-xs rounded-md border border-[var(--border-emphasis)] bg-[var(--bg-card)] px-2 py-1 text-[length:var(--fs-xs)] text-foreground shadow-lg"
        >
          {dropLabel}
        </div>
      )}
      </div>
      </div>
      <PageFooter data-testid="decks-footer" className="max-md:hidden">
        Showing {total.toLocaleString()} of {decks.length.toLocaleString()} deck{decks.length === 1 ? '' : 's'}
      </PageFooter>
      </div>
    </div>
  )
}
