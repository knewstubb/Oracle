'use client'

import { useState, useCallback, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useParams, useSearchParams } from 'next/navigation'
import { AlertCircle, ArrowLeft, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DeckViewSkeleton } from '@/components/DeckViewSkeleton'
import { deckDetailQueryOptions } from '@/lib/deck-detail-query'
import { cardStatusesQueryOptions } from '@/lib/deck-card-statuses-query'
import { commanderArtIds, findCommanderCards } from '@/lib/commander-card-flag'
import { LegalityBanner } from '@/components/LegalityBanner'
import { DeckRail } from '@/components/deck-rail/DeckRail'
import { DeckMenu } from '@/components/deck-rail/DeckMenu'
import { deckView, VIEW_TITLES } from '@/lib/deck-view'
import { CardsTab } from '@/components/CardsTab'
import { AnalysisTab } from '@/components/AnalysisTab'
import { CombosPanel } from '@/components/CombosPanel'
import { PicklistV2 } from '@/components/PicklistV2'
import { VersionHistoryPanel } from '@/components/VersionHistoryPanel'
import { StrategyBlock } from '@/components/deck-strategy/StrategyBlock'
import { DeckSettingsHost, fetchStrategy, strategyKey } from '@/components/deck-strategy/DeckSettingsHost'
import { legalityQueryOptions } from '@/lib/deck-legality-query'
import { deckHealthQueryOptions } from '@/hooks/useDeckHealth'
import { wishlistQueryOptions } from '@/hooks/useWishlist'
import { combosQueryOptions } from '@/components/CombosPanel'
import { picklistQueryOptions } from '@/components/PicklistV2'
import { LiveChangeNote } from '@/components/LiveChangeNote'
import { useLiveDeckRefresh } from '@/hooks/useLiveRefresh'
import { getFormatConfig } from '@/lib/format-config'
import type { DeckCard } from '@/components/CardGrid'
import { deckKeys, createDeckInvalidators } from '@/hooks/useDeckQueryKeys'
import { isSecondCommander, parseCommandZoneRole } from '@/lib/command-zone'
import type { RailCommanderRow } from '@/components/deck-rail/RailCommander'
import { ImportResultLine } from '@/components/manabox-import/ImportResult'
import { useIsMobile } from '@/hooks/useIsMobile'
import { getUncategorizedCards } from '@/lib/uncategorized-cards'

interface Deck {
  id: number
  name: string
  commander_name: string
  commander_scryfall_id: string
  commander_id: string | null
  build_id: string | null
  colour_identity: string
  card_count: number
  deck_type: string | null
  precon_url: string | null
  bracket: string | null
  last_synced_at: string | null
  raw_json: string | null
  format: string | null
  // Commander metadata from ref_commanders
  salt_score: number | null
  edhrec_rank: number | null
  edhrec_deck_count: number | null
}

interface DeckResponse {
  deck: Deck
  cards: DeckCard[]
  brewSessionId: number | null
}

function parsePrimaryCategory(raw: string | null | undefined): string {
  if (!raw) return 'Other'
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'string')
      return parsed[0].replace(/\(top\)|\(bottom\)/gi, '').trim()
  } catch { /* */ }
  return raw.split(',')[0]?.trim().replace(/\(top\)|\(bottom\)/gi, '') || 'Other'
}

export default function DeckViewPage() {
  const params = useParams<{ id: string }>()
  const searchParams = useSearchParams()
  const deckId = params.id

  // The Strategy window's "See in History" opens the same Version History window the History button opens.
  const [historyOpen, setHistoryOpen] = useState(false)
  const [autoCatOpen, setAutoCatOpen] = useState(false)
  const isPhone = useIsMobile(768)

  // Parallax scroll effect for commander art background
  const [parallaxOffset, setParallaxOffset] = useState(0)

  // Handle scroll on any tab content for parallax
  const handleContentScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    // Move background at 8% of scroll speed for very subtle continuous parallax
    // With scale(1.5), we have ~25% extra on each side = ~200px max shift
    const rawOffset = e.currentTarget.scrollTop * 0.08
    const maxOffset = 150 // Safe limit within the scaled image bounds
    setParallaxOffset(Math.min(rawOffset, maxOffset))
  }, [])

  // Picklist, Combos and Analysis are their own pages of the deck, opened from the rail (?view=...).
  // The old ?tab=picklist address still opens the Picklist.
  const view = deckView(searchParams.get('view') ?? searchParams.get('tab'))
  // Each view starts at the top with the art unshifted.
  const [prevView, setPrevView] = useState(view)
  if (view !== prevView) {
    setPrevView(view)
    setParallaxOffset(0)
  }

  const queryClient = useQueryClient()

  const { data, isLoading, error, refetch } = useQuery({
    ...deckDetailQueryOptions<DeckResponse>(deckId),
    enabled: !!deckId,
  })

  // Card statuses are prefetched in parallel with the deck (CardsTab reads the same cache
  // entry) so status icons and the progress bar render with real data on first paint.
  const { isLoading: isStatusLoading } = useQuery({
    ...cardStatusesQueryOptions(deckId),
    enabled: !!deckId,
  })

  // Start the deck's side requests now, in parallel with the deck itself, instead of after it
  // lands. Same query keys and freshness windows the panels use, so they pick these up from the
  // cache; prefetch skips anything already fresh, and edits still refresh through invalidation.
  useEffect(() => {
    if (!deckId) return
    const id = Number(deckId)
    void queryClient.prefetchQuery(legalityQueryOptions(id))
    void queryClient.prefetchQuery(deckHealthQueryOptions(id))
    void queryClient.prefetchQuery(wishlistQueryOptions())
    void queryClient.prefetchQuery(combosQueryOptions(id))
    void queryClient.prefetchQuery(picklistQueryOptions(id))
    void queryClient.prefetchQuery({
      queryKey: strategyKey(id),
      queryFn: () => fetchStrategy(id),
      staleTime: 60 * 1000,
    })
  }, [deckId, queryClient])

  // Live refresh: while this deck is open and the tab is visible, notice when Claude changed it and refetch quietly.
  const live = useLiveDeckRefresh(deckId ? Number(deckId) : undefined)

  // Fresh import: delayed refetch to pick up auto-assign results
  // Auto-assign runs fire-and-forget after import — this gives it time to complete
  useEffect(() => {
    const isFreshImport = searchParams.get('freshImport') === 'true'
    if (!isFreshImport) return

    const timer = setTimeout(() => {
      const { invalidateDeck } = createDeckInvalidators(queryClient)
      invalidateDeck(deckId)
    }, 3000)

    return () => clearTimeout(timer)
  }, [deckId, searchParams, queryClient])

  // Read import summary placed by the import flow before navigation.
  const [importSummary, setImportSummary] = useState<{
    inserted: number
    skipped: number
    basics: number
    proxies: number
    unsleeved: number
    unmatched: import('../../../../docs/oracle/contracts/manabox-import.types').ManaBoxUnmatchedLine[]
  } | null>(() => {
    if (typeof window === 'undefined') return null
    if (new URLSearchParams(window.location.search).get('freshImport') !== 'true') return null
    try {
      const raw = sessionStorage.getItem('manabox-import-summary')
      if (!raw) return null
      sessionStorage.removeItem('manabox-import-summary')
      return JSON.parse(raw)
    } catch {
      return null
    }
  })

  if (isLoading || (isStatusLoading && !error)) {
    return <DeckViewSkeleton />
  }

  if (error) {
    return (
      <div className="mx-auto max-w-[var(--content-max-width)] px-6 py-6">
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg bg-destructive/10 px-4 py-3 text-[length:var(--fs-md)] text-destructive"
        >
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span className="flex-1">
            Couldn&apos;t load deck. {(error as Error).message}
          </span>
          <Button variant="destructive" size="sm" onClick={() => refetch()}>
            <RefreshCw className="size-3.5" aria-hidden="true" data-icon="inline-start" />
            Retry
          </Button>
        </div>
      </div>
    )
  }

  if (!data) return null

  const { deck, cards, brewSessionId } = data
  const uncategorizedCount = getUncategorizedCards(cards).length

  // Filter out Maybeboard/Sideboard for counts
  const activeCards = cards.filter(c => {
    const primary = parsePrimaryCategory(c.categories)
    return primary !== 'Maybeboard' && primary !== 'Sideboard'
  })
  const totalCards = activeCards.reduce((sum, c) => sum + (c.quantity || 1), 0)
  const totalValue = activeCards.reduce((sum, c) => sum + ((c.price_usd ?? 0) * (c.quantity || 1)), 0)

  const commanderCards = findCommanderCards(cards, deck.commander_name)
  const artIds = commanderArtIds(cards, deck.commander_name, deck.commander_scryfall_id)
  const hasCommanderFormat = getFormatConfig(deck.format).hasCommander
  const commanders: RailCommanderRow[] = !hasCommanderFormat
    ? []
    : commanderCards.length > 0
      ? commanderCards.map((c) => ({
          name: c.card_name,
          // Per-commander identity from the card library; a lone commander falls back to the deck's stored identity.
          colourIdentity: c.color_identity ?? (commanderCards.length === 1 ? deck.colour_identity : null),
          role: isSecondCommander(c) ? parseCommandZoneRole(c.command_zone_role) : null,
        }))
      : deck.commander_name
        ? [{ name: deck.commander_name, colourIdentity: deck.colour_identity, role: null }]
        : []
  return (
    <div className="@container relative h-full overflow-y-auto @[800px]:overflow-hidden">
      {/* Blurred commander art background with parallax — hidden on mobile */}
      {artIds.primary && (
        <div
          className="pointer-events-none fixed inset-0 z-0 hidden overflow-hidden sm:block"
          aria-hidden="true"
          data-page-art
        >
          <img
            src={`https://cards.scryfall.io/art_crop/front/${artIds.primary.charAt(0)}/${artIds.primary.charAt(1)}/${artIds.primary}.jpg`}
            alt=""
            className="absolute inset-0 h-full w-full object-cover will-change-transform"
            style={{
              filter: 'blur(20px)',
              opacity: 0.4,
              transform: `scale(1.5) translateY(${parallaxOffset}px)`,
            }}
          />
          {/* Gradient fade — more visible at top, fades out toward bottom */}
          <div
            className="absolute inset-0"
            style={{
              background: 'linear-gradient(to bottom, transparent 30%, var(--bg-canvas) 90%)',
            }}
          />
        </div>
      )}

      {/* All page content — sits above the art layer. Narrow: one scrolling column. Wide: rail beside the workspace. */}
      <div className="relative z-10 flex min-h-full flex-col @[800px]:h-full @[800px]:flex-row @[800px]:gap-3 @[800px]:pl-6 @[800px]:pr-3 @[800px]:pt-6">
      <DeckSettingsHost deckId={deck.id} deckName={deck.name} cards={activeCards} showBuild={!deck.format || deck.format === 'commander'} onSeeHistory={() => setHistoryOpen(true)}>
      <DeckRail
        deck={{
          id: deck.id,
          name: deck.name,
          commander_scryfall_id: artIds.primary,
          colour_identity: deck.colour_identity,
          deck_type: deck.deck_type,
          is_precon_mod: deck.deck_type === 'Precon Mod',
        }}
        commanders={commanders}
        cards={activeCards}
        totalCards={totalCards}
        deckSize={getFormatConfig(deck.format).deckSize}
        allCards={cards}
        secondCommanderScryfallId={artIds.second}
        totalValue={totalValue}
        strategySlot={<StrategyBlock deckId={deck.id} />}
        menuSlot={
          <DeckMenu
            deckId={deck.id}
            deckName={deck.name}
            cards={cards}
            onOpenHistory={() => setHistoryOpen(true)}
            onAutoCategorize={isPhone && view === 'cards' ? () => setAutoCatOpen(true) : undefined}
            uncategorizedCount={isPhone && view === 'cards' ? uncategorizedCount : undefined}
          />
        }
        activeView={view}
      />
      </DeckSettingsHost>
      <div className="flex min-w-0 flex-1 flex-col @[800px]:min-h-0">
      {/* Fresh import result line */}
      {importSummary && (
        <div className="mx-auto max-w-[var(--content-max-width)] px-6 pt-2 @[800px]:px-0">
          <ImportResultLine
            inserted={importSummary.inserted}
            skipped={importSummary.skipped}
            basics={importSummary.basics}
            proxies={importSummary.proxies}
            unsleeved={importSummary.unsleeved}
            unmatched={importSummary.unmatched}
            onDismiss={() => setImportSummary(null)}
          />
        </div>
      )}

      {/* Legality Banner — shows if deck has illegal cards */}
      <LegalityBanner deckId={deck.id} />


      {/* Cards, or one of the deck's other pages (Picklist, Combos, Analysis) reached from the rail */}
      <div
        className={`min-h-0 flex-1 py-6 max-md:py-1 ${view === 'cards' ? 'px-0' : 'px-3'} @[800px]:overflow-y-scroll @[800px]:px-0 @[800px]:pr-1 @[800px]:pt-0 deck-hover-scrollbar`}
        onScroll={handleContentScroll}
        data-testid="deck-workspace"
        data-view={view}
      >
        <div className="mx-auto max-w-[var(--content-max-width)]">
          {view !== 'cards' && (
            <div className="mb-4 @[800px]:pt-4">
              <Link
                href={`/decks/${deck.id}`}
                scroll={false}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-[length:var(--fs-sm)] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white sm:min-h-8"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                Back to deck
              </Link>
              <h2 className="mt-1 text-[length:var(--fs-lg)] font-semibold">{VIEW_TITLES[view]}</h2>
            </div>
          )}
          {view === 'cards' && (
            <CardsTab
              cards={cards}
              deckId={deck.id}
              maxCopies={getFormatConfig(deck.deck_type).maxCopies}
              commanderName={deck.commander_name}
              showCommandZone={getFormatConfig(deck.format).hasCommander}
              deckTarget={getFormatConfig(deck.format).deckSize}
              autoCatOpen={autoCatOpen}
              onAutoCatOpenChange={setAutoCatOpen}
            />
          )}
          {view === 'picklist' && <PicklistV2 deckId={deck.id} />}
          {view === 'analysis' && <AnalysisTab cards={cards} deckId={deck.id} />}
          {view === 'combos' && <CombosPanel deckId={deck.id} />}
        </div>
      </div>

      </div>{/* end workspace */}
      <VersionHistoryPanel hideTrigger deckId={deck.id} deckName={deck.name} open={historyOpen} onOpenChange={setHistoryOpen} />
      <LiveChangeNote note={live.note} onSeeHistory={() => { live.dismissNote(); setHistoryOpen(true) }} />
      </div>{/* end content wrapper (z-10) */}
    </div>
  )
}
