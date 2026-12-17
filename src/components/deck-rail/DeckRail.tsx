'use client'
import { useState } from 'react'
import { BarChart3, ChevronDown } from 'lucide-react'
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
  const [statsOpen, setStatsOpen] = useState(false)
  const [statsTab, setStatsTab] = useState<'overview' | 'health' | 'curve' | 'mana' | 'combos'>('overview')
  const renameDeck = useRenameDeck(deck.id)
  const { label, over } = cardCountView(totalCards, deckSize)
  const commanderNames = commanders.map((c) => c.name)
  const hasCommander = commanders.length > 0 && !!deck.commander_scryfall_id
  const secondArt = secondCommanderScryfallId && secondCommanderScryfallId !== deck.commander_scryfall_id ? secondCommanderScryfallId : null
  const companion = allCards?.find((c) => isCompanion(c))?.card_name ?? null
  const isPrecon = deck.is_precon_mod || deck.deck_type === 'Precon Mod'

  if (isPhone) {
    const tabs: Array<{ key: typeof statsTab; label: string }> = [
      { key: 'overview', label: 'Overview' },
      { key: 'health', label: 'Health' },
      { key: 'curve', label: 'Curve' },
      { key: 'mana', label: 'Mana' },
      { key: 'combos', label: 'Combos' },
    ]
    return (
      <aside aria-label="Deck summary" className="w-full shrink-0 border-b">
        <div className="flex min-h-12 items-center gap-2 px-3 py-1">
          {hasCommander && (
            <span className="h-9 w-9 shrink-0 overflow-hidden rounded">
              <CardImage scryfallId={deck.commander_scryfall_id!} alt="" width={36} height={36} artCrop noPreview className="h-9 w-9 object-cover" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="min-w-0">
              <InlineNameField name={deck.name} onSave={renameDeck} reach="page" textClassName="text-[length:var(--fs-lg)] font-semibold leading-tight" />
            </h1>
            <div className="truncate text-[length:var(--fs-sm)] text-muted-foreground">{label}{over > 0 ? ` · ${over} over` : ''}</div>
          </div>
          <button
            type="button"
            onClick={() => setStatsOpen(true)}
            className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-[length:var(--fs-sm)] font-medium text-foreground hover:bg-[var(--bg-surface-hover)] ${FOCUS_RING}`}
          >
            <BarChart3 className="size-3.5 text-muted-foreground" aria-hidden="true" />
            Stats
          </button>
          {menuSlot && <div className="shrink-0">{menuSlot}</div>}
        </div>
        <BottomSheet open={statsOpen} onOpenChange={setStatsOpen} title="Deck stats" tall>
          <div className="flex gap-1.5 overflow-x-auto pb-3 pt-1" role="tablist" aria-label="Deck stats">
            {tabs.map((tab) => {
              const active = statsTab === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatsTab(tab.key)}
                  className={cn(
                    'inline-flex min-h-10 shrink-0 items-center rounded-full border px-3.5 text-[length:var(--fs-sm)] font-medium transition-colors',
                    FOCUS_RING,
                    active
                      ? 'border-primary bg-primary/15 text-primary'
                      : 'border-[var(--border-default)] text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
          <div role="tabpanel" aria-label={tabs.find((t) => t.key === statsTab)?.label}>
            {statsTab === 'overview' && (
              <>
                <RailCommander commanders={commanders} companion={companion} />
                <RailCards deckId={deck.id} totalCards={totalCards} deckSize={deckSize} totalValue={totalValue} picklistActive={activeView === 'picklist'} />
                <div className="border-t border-[var(--border-subtle)] p-4">{strategySlot}</div>
              </>
            )}
            {statsTab === 'health' && <RailHealth deckId={deck.id} cards={cards} />}
            {statsTab === 'curve' && <RailCurve cards={cards} deckId={deck.id} analysisActive={activeView === 'analysis'} />}
            {statsTab === 'mana' && (
              <>
                <RailProduction cards={cards} colourIdentity={deck.colour_identity} library={Math.max(0, totalCards - commanders.length)} />
                <RailManaByTurn cards={cards} commanders={commanderNames} />
              </>
            )}
            {statsTab === 'combos' && <RailCombos deckId={deck.id} active={activeView === 'combos'} />}
          </div>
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
