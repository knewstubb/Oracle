'use client'

/**
 * Left rail on the Decks page, styled like the Binders rail. Presets (All, Playable, Assembling,
 * Brewing) are pinned at the top; the user's folders scroll underneath. On small screens the rail
 * becomes a single dropdown.
 */
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Folder, Plus, Settings2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { SectionLabel, railItemClass } from '@/components/storage/BindersRail'
import { BottomSheet, SheetChip, SheetLabel } from '@/components/layout/BottomSheet'
import { PhoneHeader, RailHeader } from '@/components/layout/PageRail'
import { CreateFolderModal } from '@/components/CreateFolderModal'
import { cn } from '@/lib/utils'
import {
  DECK_PRESETS,
  folderGroup,
  type DeckGroup,
  type DeckPreset,
} from '@/lib/deck-library-groups'

export interface RailFolder {
  id: number
  name: string
  color: string | null
}

interface DecksRailProps {
  selected: DeckGroup
  onSelect: (group: DeckGroup) => void
  presetCounts: Record<DeckPreset, number>
  folders: RailFolder[]
  folderCounts: Map<number, number>
  /** A deck tile is being carried: folders show they accept a drop. */
  carrying?: boolean
  /** Name of the folder under the carried tile, or null when it leaves or drops. */
  onDropTarget?: (folderName: string | null) => void
  /** Rail header line under the title, e.g. the deck count. */
  subtitle?: React.ReactNode
  /** Import / New deck buttons: in the rail header on desktop, under the dropdown on phones. */
  actions?: React.ReactNode
  /** Phone Filter sheet: how the grid is grouped. */
  groupBy?: 'none' | 'status'
  onGroupByChange?: (value: 'none' | 'status') => void
}

function RailButton({
  active, label, count, mark, className, ...rest
}: {
  active: boolean
  label: string
  count: number
  mark: React.ReactNode
} & React.ComponentProps<'button'>) {
  return (
    <button
      type="button"
      aria-current={active ? 'true' : undefined}
      aria-label={`${label} ${count}`}
      className={cn(railItemClass(active), 'w-full text-left', className)}
      {...rest}
    >
      {mark}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="shrink-0 text-[length:var(--fs-xs)] tabular-nums text-muted-foreground">{count}</span>
    </button>
  )
}

function FolderRailItem({
  folder, count, active, carrying, onSelect, onDropTarget,
}: {
  folder: RailFolder
  count: number
  active: boolean
  carrying?: boolean
  onSelect: () => void
  onDropTarget?: (folderName: string | null) => void
}) {
  const [over, setOver] = useState(false)
  const queryClient = useQueryClient()
  const move = useMutation({
    mutationFn: async (deckId: number) => {
      const res = await fetch(`/api/decks/${deckId}/folder`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderId: folder.id }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Failed to move deck')
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['decks'] })
      toast.success(`Moved to ${folder.name}`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <RailButton
      active={active}
      onClick={onSelect}
      label={folder.name}
      count={count}
      mark={<Folder className="size-3.5 shrink-0" style={{ color: folder.color ?? 'var(--text-muted)' }} aria-hidden="true" />}
      className={cn(carrying && !over && 'ring-1 ring-[var(--accent-primary-text)]/50', over && 'bg-[var(--accent-primary)]/20 ring-2 ring-[var(--accent-primary-text)]')}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('application/x-deck-id')) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        if (!over) onDropTarget?.(folder.name)
        setOver(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
        setOver(false)
        onDropTarget?.(null)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        onDropTarget?.(null)
        const deckId = e.dataTransfer.getData('application/x-deck-id')
        if (!deckId) return
        if (e.dataTransfer.getData('application/x-deck-folder') === String(folder.id)) {
          toast.info(`${e.dataTransfer.getData('text/plain') || 'This deck'} is already in ${folder.name}.`)
          return
        }
        move.mutate(parseInt(deckId, 10))
      }}
    />
  )
}

function ManageFolderRow({ folder }: { folder: RailFolder }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(folder.name)
  const [confirming, setConfirming] = useState(false)

  const call = useMutation({
    mutationFn: async (action: 'rename' | 'delete') => {
      const res = await fetch(`/api/folders/${folder.id}`, action === 'rename'
        ? { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) }
        : { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || `Couldn't ${action} the folder`)
      }
      return action
    },
    onSuccess: (action) => {
      queryClient.invalidateQueries({ queryKey: ['decks'] })
      toast.success(action === 'rename' ? `Renamed to "${name.trim()}"` : `Deleted "${folder.name}"`)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  return (
    <li className="space-y-2 rounded-md border border-[var(--border-default)] p-2">
      <div className="flex items-center gap-2">
        <Input aria-label={`Name of folder ${folder.name}`} value={name} onChange={(e) => setName(e.target.value)} />
        <Button
          type="button"
          size="sm"
          disabled={!name.trim() || name.trim() === folder.name || call.isPending}
          onClick={() => call.mutate('rename')}
        >
          Rename
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label={`Delete folder ${folder.name}`}
          disabled={call.isPending}
          onClick={() => setConfirming(true)}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
      {confirming && (
        <div className="flex flex-wrap items-center gap-2 text-[length:var(--fs-sm)]">
          <span className="flex-1 text-muted-foreground">Delete this folder? Its decks stay in All, they just aren&apos;t filed.</span>
          <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(false)}>Keep</Button>
          <Button type="button" size="sm" variant="destructive" disabled={call.isPending} onClick={() => call.mutate('delete')}>
            Delete folder
          </Button>
        </div>
      )}
    </li>
  )
}

export function DecksRail({ selected, onSelect, presetCounts, folders, folderCounts, carrying, onDropTarget, subtitle, actions, groupBy, onGroupByChange }: DecksRailProps) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const selectedFolder = folders.find((f) => folderGroup(f.id) === selected)
  const selectedLabel = selectedFolder?.name ?? DECK_PRESETS.find((p) => p.key === selected)?.label ?? 'All'
  const [createOpen, setCreateOpen] = useState(false)
  const [manageOpen, setManageOpen] = useState(false)

  return (
    <>
      {/* Phone and small tablet: title + one Filter button; the sheet holds groups, folders, group by and Import / New deck */}
      <PhoneHeader
        title="Decks"
        subtitle={subtitle}
        filterLabel={selectedLabel}
        filterAriaLabel="Choose a deck group"
        onFilter={() => setSheetOpen(true)}
        activeCount={groupBy && groupBy !== 'none' ? 1 : undefined}
      />
      <BottomSheet open={sheetOpen} onOpenChange={setSheetOpen} title="Filter and sort decks" tall>
        <SheetLabel>Show</SheetLabel>
        <div className="flex flex-wrap gap-2">
          {DECK_PRESETS.map((p) => (
            <SheetChip key={p.key} active={selected === p.key} onClick={() => { onSelect(p.key); setSheetOpen(false) }}>
              {p.label}<span className="tabular-nums text-muted-foreground">{presetCounts[p.key]}</span>
            </SheetChip>
          ))}
        </div>
        <SheetLabel>Folders</SheetLabel>
        <div className="flex flex-wrap gap-2">
          {folders.map((f) => (
            <SheetChip key={f.id} active={selected === folderGroup(f.id)} onClick={() => { onSelect(folderGroup(f.id)); setSheetOpen(false) }}>
              <Folder className="size-3.5" aria-hidden="true" />{f.name}<span className="tabular-nums text-muted-foreground">{folderCounts.get(f.id) ?? 0}</span>
            </SheetChip>
          ))}
          <SheetChip onClick={() => { setSheetOpen(false); setCreateOpen(true) }} aria-label="New folder (phone)"><Plus className="size-3.5" aria-hidden="true" />New folder</SheetChip>
          {folders.length > 0 && (
            <SheetChip onClick={() => { setSheetOpen(false); setManageOpen(true) }} aria-label="Manage folders (phone)"><Settings2 className="size-3.5" aria-hidden="true" />Manage</SheetChip>
          )}
        </div>
        {onGroupByChange && (
          <>
            <SheetLabel>Group by</SheetLabel>
            <div className="flex flex-wrap gap-2">
              <SheetChip active={groupBy === 'none'} onClick={() => onGroupByChange('none')}>None</SheetChip>
              <SheetChip active={groupBy === 'status'} onClick={() => onGroupByChange('status')}>Status</SheetChip>
            </div>
          </>
        )}
        {actions && (
          <>
            <SheetLabel>Add decks</SheetLabel>
            <div className="flex flex-wrap items-center gap-2 [&_button]:min-h-11">{actions}</div>
          </>
        )}
      </BottomSheet>

      {/* Desktop rail */}
      <nav aria-label="Deck groups" className="hidden w-60 shrink-0 flex-col border-r md:flex" style={{ borderColor: 'var(--border-default)' }}>
        <RailHeader title="Decks" subtitle={subtitle} actions={actions} />
        <div className="shrink-0 px-2 pb-2" data-testid="rail-presets">
          <SectionLabel>Decks</SectionLabel>
          <div className="flex flex-col gap-0.5">
            {DECK_PRESETS.map((p) => (
              <RailButton
                key={p.key}
                active={selected === p.key}
                onClick={() => onSelect(p.key)}
                label={p.label}
                count={presetCounts[p.key]}
                mark={<span className="size-3 shrink-0 rounded-full border border-muted-foreground" aria-hidden="true" />}
              />
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto border-t px-2 pb-2" style={{ borderColor: 'var(--border-default)' }} data-testid="rail-folders">
          <SectionLabel
            action={(
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"
                aria-label="New folder"
                title="New folder"
              >
                <Plus className="size-3.5" aria-hidden="true" />
              </button>
            )}
          >
            Folders
          </SectionLabel>
          {folders.length === 0 ? (
            <p className="px-2 py-1 text-[length:var(--fs-xs)] text-muted-foreground">No folders yet. Use + to make one.</p>
          ) : (
            <div className="flex flex-col gap-0.5">
              {folders.map((f) => (
                <FolderRailItem
                  key={f.id}
                  folder={f}
                  count={folderCounts.get(f.id) ?? 0}
                  active={selected === folderGroup(f.id)}
                  carrying={carrying}
                  onSelect={() => onSelect(folderGroup(f.id))}
                  onDropTarget={onDropTarget}
                />
              ))}
            </div>
          )}
        </div>

        <div className="shrink-0 border-t p-2" style={{ borderColor: 'var(--border-default)' }}>
          <button
            type="button"
            onClick={() => setManageOpen(true)}
            className="flex min-h-[var(--card-list-row-h)] w-full items-center gap-2 rounded-md px-2 text-[length:var(--fs-sm)] text-muted-foreground hover:bg-white/[0.04] hover:text-foreground"
          >
            <Settings2 className="size-3.5" aria-hidden="true" />
            Manage folders
          </button>
        </div>
      </nav>

      <CreateFolderModal open={createOpen} onOpenChange={setCreateOpen} />
      <Dialog open={manageOpen} onOpenChange={setManageOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Manage folders</DialogTitle>
          </DialogHeader>
          {folders.length === 0 ? (
            <p className="text-[length:var(--fs-sm)] text-muted-foreground">No folders yet.</p>
          ) : (
            <ul className="space-y-2">
              {folders.map((f) => <ManageFolderRow key={`${f.id}:${f.name}`} folder={f} />)}
            </ul>
          )}
          <p className="text-[length:var(--fs-xs)] text-muted-foreground">
            To put a deck in a folder, drag its tile onto the folder, or use the tile&apos;s menu: Move to folder.
          </p>
        </DialogContent>
      </Dialog>
    </>
  )
}
