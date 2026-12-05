'use client'
import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { CardImage } from '@/components/CardImage'
import { cardCountView, type RailCard } from '@/lib/deck-rail-stats'
import { FOCUS_RING } from '@/components/deck-strategy/focus'
import { cn } from '@/lib/utils'
import { RailCommander, type RailCommanderRow } from './RailCommander'
import { isCompanion } from '@/lib/command-zone'
import { RailCards } from './RailCards'
import { RailHealth } from './RailHealth'
import { RailCurve } from './RailCurve'
import { RailProduction } from './RailProduction'
import { RailManaByTurn } from './RailManaByTurn'
import { InlineNameField } from '@/components/InlineNameField'
import { useRenameDeck } from '@/hooks/useRenameDeck'
import { RailCombos } from './RailCombos'
import type { DeckView } from '@/lib/deck-view'
import { BottomSheet } from '@/components/layout/BottomSheet'
import { useIsMobile } from '@/hooks/useIsMobile'

export interface DeckRailProps {
  deck: {
    id: number
    name: string
    commander_scryfall_id: string | null
    colour_identity: string | null
    deck_type: string | null
    is_precon_mod?: boolean
  }
  /** Commanders in command-zone order (primary first; a companion is not one). Empty when no commander is chosen. */
  commanders: RailCommanderRow[]
  /** Main-deck cards (Maybeboard and Sideboard left out), for the curve and colour needs. */
  cards: RailCard[]
  totalCards: number
  deckSize: number | null
  /** Every deck row (Maybeboard and companion included); the companion row gives the companion line. */
  allCards?: Array<{ card_name: string; command_zone_role?: string | null }>
  /** Printing id of the second commander (partner or background), shown beside the first one's art. */
  secondCommanderScryfallId?: string | null
  totalValue?: number
  /** The Strategy block, mounted by the page. */
  strategySlot: React.ReactNode
  /** The deck's ⋯ menu (Deck settings, Export, History, Delete), shown beside the name. */
  menuSlot?: React.ReactNode
  /** Which deck page is open, so its rail link shows as current. */
  activeView?: DeckView
}

export function DeckRail({ deck, commanders, cards, totalCards, deckSize, allCards, secondCommanderScryfallId, totalValue, strategySlot, menuSlot, activeView = 'cards' }: DeckRailProps) {
  const [expanded, setExpanded] = useState(false)
  const isPhone = useIsMobile(768)
  const [sheet, setSheet] = useState<'overview' | 'health' | 'curve' | 'mana' | 'combos' | null>(null)
  const renameDeck = useRenameDeck(deck.id)
  const { label, over } = cardCountView(totalCards, deckSize)
  const commanderNames = commanders.map((c) => c.name)
  const hasCommander = commanders.length > 0 && !!deck.commander_scryfall_id
  const secondArt = secondCommanderScryfallId && secondCommanderScryfallId !== deck.commander_scryfall_id ? secondCommanderScryfallId : null
  const companion = allCards?.find((c) => isCompanion(c))?.card_name ?? null
  const isPrecon = deck.is_precon_mod || deck.deck_type === 'Precon Mod'

  if (isPhone) {
    const chips: Array<{ key: NonNullable<typeof sheet>; label: string }> = [
      { key: 'overview', label: 'Overview' },
      { key: 'health', label: 'Health' },
      { key: 'curve', label: 'Curve' },
      { key: 'mana', label: 'Mana' },
      { key: 'combos', label: 'Combos' },
    ]
    return (
      <aside aria-label="Deck summary" className="w-full shrink-0 border-b">
        <div className="flex min-h-14 items-center gap-3 px-4 py-2">
          {hasCommander && (
            <span className="h-10 w-10 shrink-0 overflow-hidden rounded">
              <CardImage scryfallId={deck.commander_scryfall_id!} alt="" width={40} height={40} artCrop noPreview className="h-10 w-10 object-cover" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="min-w-0">
              <InlineNameField name={deck.name} onSave={renameDeck} reach="page" textClassName="text-[length:var(--fs-lg)] font-semibold leading-tight" />
            </h1>
            <div className="truncate text-[length:var(--fs-sm)] text-muted-foreground">{label}{over > 0 ? ` · ${over} over` : ''}</div>
          </div>
          {menuSlot && <div className="shrink-0">{menuSlot}</div>}
        </div>
        <div className="flex gap-2 overflow-x-auto px-4 pb-2" role="group" aria-label="Deck stats">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setSheet(c.key)}
              className={`min-h-11 shrink-0 rounded-full border border-[var(--border-default)] px-4 text-[length:var(--fs-sm)] ${FOCUS_RING}`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <BottomSheet open={sheet === 'overview'} onOpenChange={(o) => !o && setSheet(null)} title="Overview" tall>
          <RailCommander commanders={commanders} companion={companion} />
          <RailCards deckId={deck.id} totalCards={totalCards} deckSize={deckSize} totalValue={totalValue} picklistActive={activeView === 'picklist'} />
          <div className="border-t border-[var(--border-subtle)] p-4">{strategySlot}</div>
        </BottomSheet>
        <BottomSheet open={sheet === 'health'} onOpenChange={(o) => !o && setSheet(null)} title="Deck health" tall>
          <RailHealth deckId={deck.id} cards={cards} />
        </BottomSheet>
        <BottomSheet open={sheet === 'curve'} onOpenChange={(o) => !o && setSheet(null)} title="Mana curve" tall>
          <RailCurve cards={cards} deckId={deck.id} analysisActive={activeView === 'analysis'} />
        </BottomSheet>
        <BottomSheet open={sheet === 'mana'} onOpenChange={(o) => !o && setSheet(null)} title="Mana" tall>
          <RailProduction cards={cards} colourIdentity={deck.colour_identity} library={Math.max(0, totalCards - commanders.length)} />
          <RailManaByTurn cards={cards} commanders={commanderNames} />
        </BottomSheet>
        <BottomSheet open={sheet === 'combos'} onOpenChange={(o) => !o && setSheet(null)} title="Combos" tall>
          <RailCombos deckId={deck.id} active={activeView === 'combos'} />
        </BottomSheet>
      </aside>
    )
  }

  return (
    <aside aria-label="Deck summary" className="w-full shrink-0 border-b @[800px]:h-full @[800px]:w-[292px] @[800px]:min-w-[292px] @[800px]:border-b-0">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls="deck-rail-body"
        onClick={() => setExpanded((v) => !v)}
        className={`flex h-16 w-full items-center gap-3 px-4 text-left @[800px]:hidden ${FOCUS_RING}`}
      >
        {hasCommander && (
          <span className="h-10 w-10 shrink-0 overflow-hidden rounded">
            <CardImage scryfallId={deck.commander_scryfall_id!} alt="" width={40} height={40} artCrop noPreview className="h-10 w-10 object-cover" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[length:var(--fs-md)] font-medium">{deck.name}</span>
          <span className="block text-[length:var(--fs-sm)] text-muted-foreground">
            {label}{over > 0 ? ` · ${over} over` : ''}
          </span>
        </span>
        <ChevronDown size={18} aria-hidden="true" className={expanded ? 'rotate-180' : ''} />
        <span className="sr-only">{expanded ? 'Hide deck summary' : 'Show deck summary'}</span>
      </button>
      <div id="deck-rail-body" className={`${expanded ? 'block' : 'hidden'} px-4 pb-4 @[800px]:block @[800px]:h-full @[800px]:overflow-x-hidden @[800px]:overflow-y-scroll @[800px]:p-0 @[800px]:pr-1 deck-hover-scrollbar`}>
        <div className="overflow-hidden rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] @[800px]:min-h-full" data-testid="rail-card">
          {hasCommander ? (
            <div className="flex h-[150px] w-full" data-testid="rail-art">
              <div className="min-w-0 flex-1">
                <CardImage scryfallId={deck.commander_scryfall_id!} alt={`${commanderNames[0]} card art`} width={secondArt ? 152 : 304} height={secondArt ? 111 : 222} artCrop noPreview className="block h-full w-full object-cover" />
              </div>
              {secondArt && (
                <div className="min-w-0 flex-1">
                  <CardImage scryfallId={secondArt} alt={`${commanderNames[1] ?? 'Partner'} card art`} width={152} height={111} artCrop noPreview className="block h-full w-full object-cover" />
                </div>
              )}
            </div>
          ) : null}
          <div className="space-y-2 p-4">
            <div className="flex items-start gap-1">
              <h1 className="min-w-0 flex-1">
                <InlineNameField
                  name={deck.name}
                  onSave={renameDeck}
                  reach="page"
                  textClassName="text-[length:var(--fs-xl)] font-semibold leading-tight"
                />
              </h1>
              {menuSlot && <div className="-mr-2 -mt-1 shrink-0">{menuSlot}</div>}
            </div>
            {isPrecon && (
              <span
                className="mt-1 inline-flex items-center rounded-full px-2 py-0.5 text-[length:var(--fs-sm)] font-medium"
                style={{ background: 'var(--signal-warning-bg)', color: 'var(--signal-warning)' }}
              >
                Precon mod
              </span>
            )}
            <RailCommander commanders={commanders} companion={companion} />
          </div>
          <RailCards deckId={deck.id} totalCards={totalCards} deckSize={deckSize} totalValue={totalValue} picklistActive={activeView === 'picklist'} />
          <div className="border-t border-[var(--border-subtle)] p-4">{strategySlot}</div>
          <RailHealth deckId={deck.id} cards={cards} />
          <RailCombos deckId={deck.id} active={activeView === 'combos'} />
          <RailCurve cards={cards} deckId={deck.id} analysisActive={activeView === 'analysis'} />
          <RailProduction cards={cards} colourIdentity={deck.colour_identity} library={Math.max(0, totalCards - commanders.length)} />
          <RailManaByTurn cards={cards} commanders={commanderNames} />
        </div>
      </div>
    </aside>
  )
}
