'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Construction, ExternalLink, Trash2, FlaskConical, FolderInput, TextCursorInput } from 'lucide-react'
import { toast } from 'sonner'
import { CardImage } from '@/components/CardImage'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { validateDeckCount } from '@/lib/format-config'
import { cn } from '@/lib/utils'
import { useAwaitingFreshData } from '@/lib/persisted-cache'
import { deckDetailQueryOptions } from '@/lib/deck-detail-query'
import { cardStatusesQueryOptions } from '@/lib/deck-card-statuses-query'
import { useDeleteDeck } from '@/hooks/useDeleteDeck'
import { useRenameDeck } from '@/hooks/useRenameDeck'
import { BottomSheet, SheetChip, SheetLabel, SheetRow } from '@/components/layout/BottomSheet'
import { useIsMobile } from '@/hooks/useIsMobile'
import { InlineNameField, type InlineNameFieldHandle } from '@/components/InlineNameField'

export type HealthPipStatus = 'ok' | 'warn' | 'crit'
/** Automatic deck status (see docs/oracle/specs/vocabulary.md, Deck status). */
/** Thin dark outline around the corner badges so they stand out from any commander art. */
const BADGE_OUTLINE = '0 0 0 1px rgba(0, 0, 0, 0.85)'

export type DeckStatus = 'brewing' | 'assembling' | 'playable'

export interface DeckFolder {
  id: number
  name: string
  color: string | null
}

export interface DeckTileProps {
  id: number
  name: string
  commanderName: string
  commanderScryfallId: string
  colourIdentity: string[]
  cardCount?: number
  /** Cards physically in the deck. Undefined until the details request answers. */
  sleevedCount?: number
  deckType?: string | null
  format?: string | null
  healthStatus?: Array<HealthPipStatus>
  proxyCount?: number
  /** Automatic status from the sleeved cards. Undefined renders no badge. */
  status?: DeckStatus
  /** Unresolved import conflicts left standing after "Go to Decks" (amber badge). */
  conflictCount?: number
  pipDistribution?: Record<string, number>
  hasBrew?: boolean  // Has an active brew session
  folderId?: number | null
  folders?: DeckFolder[]  // Available folders for context menu
  /** True while a saved-order change is being written: the tile cannot be picked up for a moment. */
  dragLocked?: boolean
}

const COLOUR_BAR_MAP: Record<string, { hex: string; label: string }> = {
  W: { hex: 'var(--mana-white)', label: 'White' },
  U: { hex: 'var(--mana-blue)', label: 'Blue' },
  B: { hex: 'var(--mana-black)', label: 'Black' },
  R: { hex: 'var(--mana-red)', label: 'Red' },
  G: { hex: 'var(--mana-green)', label: 'Green' },
}

const COLOUR_ORDER = ['W', 'U', 'B', 'R', 'G']

// Status badge: icon, colour and label (icon plus word, never colour alone: D-012)
export const STATUS_BADGE: Record<DeckStatus, { label: string; colour: string }> = {
  brewing: { label: 'Brewing', colour: '#8F51D5' },
  assembling: { label: 'Assembling', colour: 'var(--signal-warning)' },
  playable: { label: 'Playable', colour: 'var(--signal-success)' },
}

export function StatusIcon({ status }: { status: DeckStatus }) {
  if (status === 'brewing') return <FlaskConical className="size-3.5 text-black" strokeWidth={2.5} />
  if (status === 'assembling') return <Construction className="size-3.5 text-black" strokeWidth={2.5} />
  return <Check className="size-4 text-black" strokeWidth={3} />
}

export function DeckTile({
  id,
  name,
  commanderName,
  commanderScryfallId,
  colourIdentity,
  cardCount,
  sleevedCount,
  format,
  status,
  conflictCount,
  pipDistribution,
  hasBrew,
  folderId,
  folders = [],
  dragLocked: dragLockedProp = false,
}: DeckTileProps) {
  // Tiles drawn from the saved copy cannot be edited until fresh data arrives.
  const awaitingFresh = useAwaitingFreshData()
  const dragLocked = dragLockedProp || awaitingFresh
  const sorted = COLOUR_ORDER.filter((c) => colourIdentity.includes(c))
  const colourLabel = sorted.map((c) => COLOUR_BAR_MAP[c]?.label).filter(Boolean).join(', ')
  
  const isPlayable = status === 'playable'
  const badge = status ? STATUS_BADGE[status] : null

  // Card count display
  const validation = cardCount !== undefined ? validateDeckCount(cardCount, format) : null
  const required = validation?.required ?? 100
  
  // "55/100 (14 sleeved)": cards on the list, target size, cards physically in the deck.
  // Formats with no target size read "55 cards". The bracket fills in once the details arrive.
  const listed = cardCount ?? 0
  const countText = required > 0 ? `${listed}/${required}` : `${listed} cards`
  // A Playable deck is fully sleeved, so the bracket is dropped and the count shows in green.
  const sleevedText = !isPlayable && sleevedCount !== undefined ? ` (${sleevedCount} sleeved)` : ''
  // Context menu and delete state
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const queryClient = useQueryClient()

  const deleteMutation = useDeleteDeck({ id, name })
  const renameDeck = useRenameDeck(id)
  const nameField = useRef<InlineNameFieldHandle>(null)
  // While the name field is open the rest of the tile is inert: a click there only ends the edit.
  const [renaming, setRenaming] = useState(false)
  const moveMutation = useMutation({
    mutationFn: async (targetFolderId: number | null) => {
      const res = await fetch(`/api/decks/${id}/folder`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderId: targetFolderId }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Failed to move deck')
      }
      return res.json()
    },
    onSuccess: (_, targetFolderId) => {
      queryClient.invalidateQueries({ queryKey: ['decks'] })
      const folderName = targetFolderId 
        ? folders.find(f => f.id === targetFolderId)?.name ?? 'folder'
        : 'no folder'
      toast.success(`Moved to ${folderName}`)
      setContextMenuPos(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const [showMoveSubmenu, setShowMoveSubmenu] = useState(false)

  // Hover, keyboard focus or a press starts loading the deck so it is often ready on open.
  // Fresh data is skipped, and edits refresh the same entries.
  const prefetchDeck = () => {
    void queryClient.prefetchQuery(deckDetailQueryOptions(id))
    void queryClient.prefetchQuery(cardStatusesQueryOptions(id))
  }

  // Phones: press and hold (or the long-press context menu) opens a bottom sheet instead of the floating menu.
  const isPhone = useIsMobile(768)
  const [sheetOpen, setSheetOpen] = useState(false)
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const held = useRef(false)
  const startHold = (e: React.PointerEvent) => {
    if (!isPhone || e.pointerType !== 'touch' || awaitingFresh) return
    held.current = false
    holdTimer.current = setTimeout(() => { held.current = true; setSheetOpen(true) }, 500)
  }
  const cancelHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current)
    holdTimer.current = null
  }

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    if (awaitingFresh) return
    if (isPhone) { setSheetOpen(true); return }
    setContextMenuPos({ x: e.clientX, y: e.clientY })
    setShowMoveSubmenu(false)
  }

  const handleDeleteClick = () => {
    setContextMenuPos(null)
    setDeleteDialogOpen(true)
  }

  const handleMoveClick = (targetFolderId: number | null) => {
    moveMutation.mutate(targetFolderId)
  }

  // Drag handlers for folder drag-and-drop
  const handleDragStart = (e: React.DragEvent) => {
    e.dataTransfer.setData('application/x-deck-id', String(id))
    e.dataTransfer.setData('application/x-deck-folder', folderId == null ? '' : String(folderId))
    e.dataTransfer.setData('text/plain', name)
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleRenameClick = () => {
    if (awaitingFresh) return
    setContextMenuPos(null)
    nameField.current?.startEditing()
  }
  return (
    <>
      <div
        data-testid="deck-tile"
        draggable={!renaming && !dragLocked}
        onDragStart={handleDragStart}
        className={cn(
          'group relative block w-full aspect-[236/260] max-md:aspect-[626/457] min-w-[200px] max-md:min-w-0 overflow-hidden rounded-2xl max-md:rounded-lg',
          '[box-shadow:0px_1px_3px_rgba(0,0,0,0.4),0px_4px_8px_3px_rgba(0,0,0,0.2)]',
          'transition-all duration-200 ease-out',
          'hover:-translate-y-1 hover:[box-shadow:0px_4px_8px_3px_rgba(0,0,0,0.4),0px_1px_3px_rgba(0,0,0,0.5)]',
          'motion-reduce:transition-none motion-reduce:hover:translate-y-0',
          !isPlayable && 'opacity-80',
        )}
        style={{
          backgroundColor: '#1A1A1A',
          border: '1px solid rgba(255, 255, 255, 0.1)',
        }}
        onContextMenu={handleContextMenu}
        onPointerEnter={prefetchDeck}
        onFocus={prefetchDeck}
        onPointerDown={(e) => { prefetchDeck(); startHold(e) }}
        onPointerMove={cancelHold}
        onPointerUp={cancelHold}
        onPointerCancel={cancelHold}
        onClickCapture={(e) => { if (held.current) { e.preventDefault(); e.stopPropagation(); held.current = false } }}
      >
      {/* The whole tile opens the deck. The name control sits above this link, so it is not nested inside it. */}
      <Link
        href={`/decks/${id}`}
        aria-label={`${name} — ${commanderName}`}
        draggable={false}
        onKeyDown={(e) => {
          if (e.key === 'F2' && !awaitingFresh) {
            e.preventDefault()
            nameField.current?.startEditing()
          }
        }}
        className={cn(
          'absolute inset-0 z-[1] rounded-2xl max-md:rounded-lg',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
          renaming && 'pointer-events-none',
        )}
      />
      {/* Commander art — 60% of card height */}
      <div className="relative h-[60%] overflow-hidden max-md:absolute max-md:inset-0 max-md:h-full">
        <CardImage
          scryfallId={commanderScryfallId}
          alt={`${commanderName} card art`}
          width={480}
          height={322}
          artCrop
          noPreview
          className="h-full w-full object-cover brightness-[0.7] transition-all duration-200 ease-out group-hover:brightness-100 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
        
        {/* Automatic deck status badge: top right corner */}
        {status && badge && (
          <div
            data-testid="deck-tile-status"
            className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full max-md:top-1.5 max-md:right-1.5 max-md:size-4 max-md:[&_svg]:size-2.5"
            style={{ backgroundColor: badge.colour, boxShadow: BADGE_OUTLINE }}
            role="img"
            aria-label={badge.label}
            title={badge.label}
          >
            <StatusIcon status={status} />
          </div>
        )}
        {/* Unresolved import conflicts — top-left (top-right holds the status badge).
            Set when the user finished an import with conflicts left unresolved:
            the deck still asserts real copies that do not exist. */}
        {conflictCount != null && conflictCount > 0 && (
          <div
            className="absolute top-2 left-2 flex min-w-6 items-center justify-center rounded-full px-1.5 py-0.5 max-md:top-1.5 max-md:left-1.5 max-md:min-w-4 max-md:px-1 max-md:py-px"
            style={{ backgroundColor: 'var(--signal-warning)', boxShadow: BADGE_OUTLINE }}
            title={`${conflictCount} card${conflictCount === 1 ? '' : 's'} need${conflictCount === 1 ? 's' : ''} a copy you don't have`}
            aria-label={`${conflictCount} unresolved ${conflictCount === 1 ? 'conflict' : 'conflicts'}`}
          >
            <span className="text-[11px] font-semibold leading-none text-black tabular-nums max-md:text-[9px]">
              {conflictCount > 99 ? '99+' : conflictCount}
            </span>
          </div>
        )}
      </div>

      {/* Dark footer section — 40% of card height */}
      <div data-testid="deck-tile-overlay" className="flex h-[40%] flex-col justify-between bg-[#1A1A1A] px-3 pt-3 pb-2 max-md:absolute max-md:inset-x-0 max-md:bottom-0 max-md:h-auto max-md:bg-transparent max-md:bg-gradient-to-b max-md:from-black/50 max-md:to-black max-md:px-2 max-md:pt-1.5 max-md:pb-1.5">
        {/* Text content */}
        <div>
          {/* Deck name */}
          <h3>
            <InlineNameField
              ref={nameField}
              name={name}
              onSave={renameDeck}
              onEditingChange={setRenaming}
              locked={awaitingFresh}
              textClassName="text-[14px] font-semibold text-white leading-[18px] max-md:text-[13px] max-md:leading-[16px]"
            />
          </h3>
          
          {/* Commander name — muted gray */}
          <p className="mt-0.5 truncate text-[12px] max-md:hidden text-[#808080] leading-[15px] max-md:text-[11px]">
            {commanderName}
          </p>

          {/* Card count: neutral grey, green when the deck is Playable */}
          <p
            className="mt-2 max-md:hidden truncate whitespace-nowrap text-[12px] leading-[15px] max-md:text-[11px]"
            style={{ color: isPlayable ? 'var(--signal-success)' : '#808080' }}
          >
            {countText}{sleevedText}
          </p>
        </div>

        {/* Colour identity bar — at bottom */}
        {sorted.length > 0 && (
          <div
            className="flex h-1 gap-0.5 max-md:hidden rounded-full overflow-hidden"
            role="img"
            aria-label={colourLabel || 'Colourless'}
          >
            {sorted.map((c) => {
              const colour = COLOUR_BAR_MAP[c]
              if (!colour) return null
              const totalPips = pipDistribution
                ? Object.values(pipDistribution).reduce((a, b) => a + b, 0)
                : 0
              const weight = pipDistribution && totalPips > 0
                ? (pipDistribution[c] ?? 0) / totalPips
                : 1 / sorted.length
              return (
                <div
                  key={c}
                  className="h-full"
                  style={{
                    backgroundColor: colour.hex,
                    flex: `${weight} 0 0%`,
                  }}
                  aria-hidden="true"
                />
              )
            })}
          </div>
        )}
      </div>
    </div>

    {/* Right-click context menu */}
    {contextMenuPos && (
      <div
        className="fixed z-50 min-w-[160px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 shadow-lg"
        style={{ top: contextMenuPos.y, left: contextMenuPos.x }}
        onMouseLeave={() => {
          setContextMenuPos(null)
          setShowMoveSubmenu(false)
        }}
      >
        <button
          type="button"
          onClick={handleRenameClick}
          className="flex w-full items-center gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] text-foreground transition-colors hover:bg-[var(--bg-surface-hover)]"
        >
          <TextCursorInput className="size-3" />
          Rename
        </button>
        {/* Move to folder option */}
        <div 
          className="relative"
          onMouseEnter={() => setShowMoveSubmenu(true)}
        >
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] text-foreground transition-colors hover:bg-[var(--bg-surface-hover)]"
          >
            <span className="flex items-center gap-2">
              <FolderInput className="size-3" />
              Move to folder
            </span>
            <span className="text-muted-foreground">›</span>
          </button>
          
          {/* Submenu */}
          {showMoveSubmenu && (
            <div 
              className="absolute left-full top-0 ml-1 min-w-[140px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 shadow-lg"
            >
              {/* Remove from folder option */}
              {folderId !== null && (
                <button
                  type="button"
                  onClick={() => handleMoveClick(null)}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] text-muted-foreground transition-colors hover:bg-[var(--bg-surface-hover)]"
                >
                  No folder
                </button>
              )}
              
              {/* Folder options */}
              {folders.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => handleMoveClick(folder.id)}
                  disabled={folder.id === folderId}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] text-foreground transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-50 disabled:cursor-default"
                >
                  <span 
                    className="size-2 rounded-full" 
                    style={{ backgroundColor: folder.color ?? 'var(--text-muted)' }}
                  />
                  {folder.name}
                  {folder.id === folderId && <span className="ml-auto text-muted-foreground">✓</span>}
                </button>
              ))}
              
              {folders.length === 0 && (
                <span className="block px-3 py-1.5 text-[length:var(--fs-xs)] text-muted-foreground">
                  No folders yet
                </span>
              )}
            </div>
          )}
        </div>

        <div className="my-1 border-t border-[var(--border-subtle)]" />
        
        <button
          type="button"
          onClick={handleDeleteClick}
          className="flex w-full items-center gap-2 px-3 py-1.5 text-[length:var(--fs-xs)] transition-colors hover:bg-[rgba(226,75,74,0.1)]"
          style={{ color: 'rgba(226,75,74,0.9)' }}
        >
          <Trash2 className="size-3" />
          Delete deck
        </button>
      </div>
    )}

    <BottomSheet open={sheetOpen} onOpenChange={setSheetOpen} title={name}>
      <p className="mb-2 text-[length:var(--fs-sm)] text-muted-foreground">{commanderName} · {countText}{sleevedText}</p>
      <Link href={`/decks/${id}`} className="flex min-h-12 items-center gap-3 border-b border-[var(--border-default)] px-1 text-[length:var(--fs-md)]">
        <ExternalLink className="size-4 text-muted-foreground" aria-hidden="true" />Open deck
      </Link>
      <SheetRow icon={<TextCursorInput className="size-4" />} onClick={() => { setSheetOpen(false); setTimeout(() => nameField.current?.startEditing(), 200) }}>Rename</SheetRow>
      <SheetLabel>Move to folder</SheetLabel>
      <div className="flex flex-wrap gap-2 pb-2">
        <SheetChip active={folderId == null} onClick={() => { handleMoveClick(null); setSheetOpen(false) }}>No folder</SheetChip>
        {folders.map((f) => (
          <SheetChip key={f.id} active={folderId === f.id} onClick={() => { handleMoveClick(f.id); setSheetOpen(false) }}>{f.name}</SheetChip>
        ))}
      </div>
      <SheetRow danger icon={<Trash2 className="size-4" />} onClick={() => { setSheetOpen(false); setDeleteDialogOpen(true) }}>Delete deck</SheetRow>
    </BottomSheet>

    {/* Delete confirmation dialog */}
    <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
      <DialogContent className="sm:max-w-[400px]" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Delete deck?</DialogTitle>
          <DialogDescription>
            Are you sure you want to delete <strong>{name}</strong>? All allocated cards will be returned to storage.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            Cancel
          </DialogClose>
          <Button
            variant="destructive"
            onClick={() => {
              deleteMutation.mutate()
              setDeleteDialogOpen(false)
            }}
          >
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  )
}
