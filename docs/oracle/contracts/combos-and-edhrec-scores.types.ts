// Reference types for combos and EDHREC card scores (types only, no handlers). Gate 4 input; nothing here is built yet.
// Contracts: combos-tab.md, edhrec-card-scores.md, claude-connector-combos-and-edhrec-scores.md. Brief: docs/oracle/briefs/combos-and-edhrec-scores.md
// Identifiers (D-003): combo cards are identified by `oracleId` (Commander Spellbook gives oracle ids). EDHREC cards are identified by
// NAME only (EDHREC supplies no id); matching to the owner's cards is by the existing name lookup. Never a scryfall_id in this file.

// ---------- Shared ----------
/** Free-text fields from outside sources are cut at 300 characters (existing MAX_STRING_CHARS). Card names are never cut. */
export const COMBO_LIMITS = {
  /** Saved list cap per section (stored in deck_combo_checks.in_deck / one_away). The true total is saved beside it. */
  SAVED_PER_SECTION_MAX: 200,
  /** Spellbook find-my-combos published limits (checked in slice 1a): main cards and commanders in one request. */
  SPELLBOOK_MAIN_CARDS_MAX: 600,
  SPELLBOOK_COMMANDERS_MAX: 12,
  /** Seconds before a check gives up and the tab shows state 7 or 8 (spec combos-tab section 4). */
  CHECK_TIMEOUT_MS: 20_000,
  /** The server will not call Spellbook again for the same deck within this window, whoever asks (Claude or the tab). */
  SAME_DECK_COOLDOWN_MS: 60_000,
  /** Claude tool page sizes. */
  TOOL_PAGE_DEFAULT: 15,
  TOOL_PAGE_MAX: 25,
} as const

export const SCORE_LIMITS = {
  /** Scores count as fresh for 14 days (owner answer Q2). */
  FRESH_DAYS: 14,
  /** Minimum gap between two EDHREC requests anywhere in the process (the old client used 100 ms). */
  MIN_GAP_MS: 1_500,
  REQUEST_TIMEOUT_MS: 10_000,
  /** Claude tool page sizes. */
  TOOL_PAGE_DEFAULT: 40,
  TOOL_PAGE_MAX: 100,
} as const

/** Ownership of one card, always worked out from the signed-in user's collection at the moment of asking; never saved.
 *  open = owns a free original; proxy = owns only a free proxy; claimed = every copy is in another deck;
 *  unowned = owns none; unknown = the read failed or the name could not be matched (NEVER shown as unowned, D-030). */
export type Ownership = 'open' | 'proxy' | 'claimed' | 'unowned' | 'unknown'

export interface OwnershipInfo {
  ownership: Ownership
  /** Only when ownership = 'claimed': the user's own deck that holds the copy (first one if several). */
  claimedByDeckId?: number
  claimedByDeckName?: string
}

// ---------- Combos: saved shape (stored in deck_combo_checks, per user, per deck) ----------
export interface ComboCardRef {
  /** oracle_id (D-003). */
  oracleId: string
  /** Front-face display name. */
  name: string
  /** Back-face name for a two-faced card, else omitted. */
  backName?: string
}

/** One combo as saved. No ownership and no Planned flag: both are read fresh. */
export interface SavedCombo {
  /** Commander Spellbook variant id (a string such as "1414-2730-5101"). */
  variantId: string
  /** Plain words for the owner: produced features joined, for example "Infinite colorless mana". Cut at 300 characters. */
  result: string
  /** The individual produced feature names (for Claude and later bracket work). */
  produces: string[]
  /** Spellbook popularity (higher = played in more decks). Sort key, descending. null when Spellbook gave none. */
  popularity: number | null
  /** Spellbook's bracket tag for this combo as given (kept so the later bracket check can use it with no second request). null when absent. */
  bracketTag: string | null
  /** Number of cards the combo needs. */
  cardCount: number
  /** Cards of the combo that the deck has (all of them for inDeck; all but one for oneAway). */
  cards: ComboCardRef[]
  /** oneAway only: the card the deck lacks. */
  missing?: ComboCardRef
}

/** The row in deck_combo_checks, as the server reads it. */
export interface SavedComboCheck {
  deckId: number
  /** "v1:<64 hex>". See combos-tab.md section 3. */
  deckFingerprint: string
  shapeVersion: 1
  checkedAt: string // ISO timestamp
  inDeck: SavedCombo[]
  oneAway: SavedCombo[]
  /** Totals before the 200 cap. Greater than the list length = the saved list was cut. */
  inDeckTotal: number
  oneAwayTotal: number
}

// ---------- Combos: what the app route and the Claude tools return (saved copy + fresh read) ----------
export type ComboStatus = 'fresh' | 'stale' | 'none'
/** Why a saved list is stale. deck_changed = the deck's cards differ from the check and a re-check was not (or could not be) done. */
export type ComboStaleReason = 'deck_changed' | 'source_unreachable' | 'source_busy'

/** A combo card in an answer: the saved card plus fresh deck facts. */
export interface ComboCardView extends ComboCardRef {
  /** What the deck slot holds right now (read fresh): original = a real copy is in the deck, proxy = a proxy is in the deck,
   *  planned = on the main list with no physical copy yet. A Planned card counts as in the deck (owner answer Q1). Every card row shows it as a chip. */
  status: 'original' | 'planned' | 'proxy'
}
export interface InDeckComboView {
  variantId: string
  result: string
  produces: string[]
  popularity: number | null
  bracketTag: string | null
  cardCount: number
  cards: ComboCardView[]
}
export interface OneAwayComboView extends Omit<InDeckComboView, 'cards'> {
  cards: ComboCardView[]
  missing: ComboCardRef & OwnershipInfo & {
    /** true = the card is on this deck's Maybeboard (spec Q4). Maybeboard cards never count as "in the deck". */
    onMaybeboard: boolean
    /** The Maybeboard slot (deck_cards.id) when onMaybeboard, so the tab can move it to the main list and back. */
    maybeboardCardId?: number
  }
}

export interface DeckCombosView {
  deckId: number
  deckName: string
  status: ComboStatus
  staleReason: ComboStaleReason | null
  /** null only when status = 'none'. */
  checkedAt: string | null
  /** true when the saved list was cut at 200 for either section. */
  savedListCut: boolean
  inDeck: { total: number; items: InDeckComboView[] }
  oneAway: { total: number; items: OneAwayComboView[] }
  /** true when ownership could not be read for this answer (missing rows then say 'unknown'). */
  ownershipUnavailable: boolean
  credit: 'Combos from Commander Spellbook'
}

// ---------- In-app routes ----------
/** GET /api/decks/[id]/combos : saved copy + fresh ownership. NEVER calls Spellbook. 404 for a deck that is not the caller's. */
export type GetDeckCombosResponse = { ok: true; combos: DeckCombosView } | RouteError
/** POST /api/decks/[id]/combos/check : body { force?: boolean }. Calls Spellbook only when needed (see combos-tab.md section 5). */
export interface CheckDeckCombosRequest { force?: boolean }
export type CheckDeckCombosResponse =
  | { ok: true; combos: DeckCombosView; called: boolean /** false = the saved copy was current and no request was made */; saveFailed?: true /** the check worked but saving it failed; the list is still shown */ }
  | RouteError & { combos?: DeckCombosView /** the last saved copy marked stale, when one exists */ }
export interface RouteError {
  ok: false
  error: { code: ComboErrorCode; message: string; retryable: boolean }
}

export type ComboErrorCode =
  | 'NOT_FOUND' // deck missing or not yours (same answer for both)
  | 'NO_CARDS' // deck has no main-list cards to check
  | 'DECK_TOO_LARGE' // more than 600 main-list cards or 12 commanders
  | 'DECK_NOT_RESOLVED' // a card has no oracle_id, so the deck cannot be fingerprinted or checked
  | 'SOURCE_UNAVAILABLE' // Spellbook down, slow past 20 s, or an unexpected answer. Never saved. Retryable
  | 'SOURCE_BUSY' // Spellbook answered 429, or the same-deck cooldown is running. Retryable later
  | 'SAVE_FAILED' // the check worked but saving failed; the new list is still returned, not saved
  | 'LOOKUP_FAILED' // our own database read failed (deck, cards or saved check). Retryable
  | 'INVALID_INPUT'

// ---------- EDHREC scores: saved shape (shared, ref_edhrec_card_scores) ----------
export type ScoresRowStatus = 'ok' | 'thin' | 'not_found'
export interface SavedScoreCard {
  /** Card name as EDHREC gives it. NOT an id (D-003). */
  name: string
  /** Share of this commander's decks that play the card, 0 to 1. null if EDHREC gave none. */
  inclusion: number | null
  /** How much more often the card appears with this commander than with others, -1 to 1. null if none. */
  synergy: number | null
  /** Decks playing the card. */
  deckCount: number | null
  cardType: string | null // creature, instant, ... (EDHREC's word)
  /** 1 = highest inclusion. */
  position: number
}
export interface SavedScoresRow {
  edhrecSlug: string
  commanderName: string
  status: ScoresRowStatus
  /** Decks behind the numbers. */
  deckCount: number | null
  cards: SavedScoreCard[]
  parserVersion: number
  fetchedAt: string
}

// ---------- Connector tools (see claude-connector-combos-and-edhrec-scores.md) ----------
export type ComboToolName = 'get_deck_combos' | 'check_deck_combos'
export type ScoreToolName = 'get_commander_card_scores' | 'refresh_commander_card_scores'

export interface GetDeckCombosInput {
  deck_id: number
  /** Which list: both (default), 'in_deck' or 'one_away'. */
  section?: 'both' | 'in_deck' | 'one_away'
  /** 1 to 25, default 15. Per section. */
  limit?: number
  offset?: number
  /** one_away only: keep combos whose missing card is open or proxy (the owner can add it today). */
  only_addable?: boolean
}
export interface CheckDeckCombosInput {
  deck_id: number
  /** true = call Spellbook even if the saved copy is current (still subject to the 60 s same-deck cooldown). Default false. */
  force?: boolean
  limit?: number
}

export type CombosToolResult =
  | (DeckCombosView & {
      ok: true
      /** For Claude: what happened. 'saved' = answer from the saved copy, no request made. 'checked' = Spellbook was asked now. */
      source: 'saved' | 'checked'
      /** Page info per section; "more" is never silent (D-030). */
      page: { section: 'in_deck' | 'one_away'; returned: number; total: number; offset: number; more: boolean }[]
      /** Fixed guidance text Claude must keep to (D-036b, D-063). */
      notes: string[]
    })
  | { ok: false; error: { code: ComboErrorCode | 'TOO_LARGE' | 'LOOKUP_FAILED'; message: string; retryable: boolean }; saved?: DeckCombosView }

export type ScoreFilter = 'all' | 'missing_from_deck' | 'owned' | 'not_owned' | 'owned_not_in_deck'
export interface GetCommanderCardScoresInput {
  /** The owner's deck. The commander(s) come from the deck. A raw EDHREC slug is NEVER accepted. */
  deck_id: number
  filter?: ScoreFilter // default 'all'
  /** 0 to 1. Keep cards at or above this inclusion. */
  min_inclusion?: number
  /** Card types to keep, EDHREC's words. */
  types?: string[]
  /** 1 to 100, default 40. */
  limit?: number
  offset?: number
}
export interface ScoredCardView {
  name: string
  inclusion: number | null
  synergy: number | null
  deckCount: number | null
  cardType: string | null
  position: number
  /** From the owner's collection now. 'unknown' also covers "EDHREC's name could not be matched to a card". */
  ownership: Ownership
  claimedByDeckName?: string
  /** In this deck's main list. null = could not be read. */
  inDeck: boolean | null
  onMaybeboard: boolean
}
export type ScoresFreshness = 'fresh' | 'stale' | 'none'
export type CardScoresToolResult =
  | {
      ok: true
      deckId: number
      commanderName: string
      /** none = never fetched. stale = older than 14 days. */
      freshness: ScoresFreshness
      /** 'not_found' = EDHREC has no scores for this commander yet (not an empty list). */
      rowStatus: ScoresRowStatus | null
      fetchedAt: string | null
      /** Decks behind the numbers. */
      commanderDeckCount: number | null
      total: number
      returned: number
      offset: number
      more: boolean
      cards: ScoredCardView[]
      /** Cards whose names could not be matched to the card library (counted, not hidden). */
      unmatchedNames: number
      ownershipUnavailable: boolean
      notes: string[]
    }
  | { ok: false; error: { code: ScoresErrorCode; message: string; retryable: boolean } }

export interface RefreshCommanderCardScoresInput { deck_id: number }
export type RefreshScoresToolResult =
  | {
      ok: true
      deckId: number
      commanderName: string
      /** 'refreshed' = EDHREC was asked and the row saved. 'already_fresh' = fetched less than 14 days ago, nothing asked. */
      outcome: 'refreshed' | 'already_fresh' | 'no_page'
      fetchedAt: string
      nextRefreshAllowedAt: string
      cardCount: number
    }
  | { ok: false; error: { code: ScoresErrorCode; message: string; retryable: boolean }; savedFetchedAt?: string | null }
export type ScoresErrorCode =
  | 'NOT_FOUND' // deck missing or not yours
  | 'NO_COMMANDER' // the deck has no commander to look up
  | 'SOURCE_UNAVAILABLE' // EDHREC down, slow, blocked (403) or an unexpected answer. Never saved. Retryable later
  | 'SOURCE_BUSY' // EDHREC answered 429, or another refresh is running
  | 'SAVE_FAILED'
  | 'INVALID_INPUT'
  | 'TOO_LARGE'
  | 'LOOKUP_FAILED'
