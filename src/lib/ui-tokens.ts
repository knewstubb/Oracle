/**
 * Shared UI tokens for the deck rail and anything that must match it. The CSS custom properties live in
 * src/styles/tokens.css; the values here are the same ones as data, so tests (contrast.test.ts) and
 * components read one source. Keep the two in step.
 */

/** The one card surface: group cards on the Cards tab and the deck rail share it. */
export const CARD_SURFACE_CLASS = 'rounded-lg border border-white/[0.08]'
export const CARD_SURFACE_BACKGROUND = 'rgba(26,26,30,0.5)'
export const CARD_SURFACE_STYLE = { backgroundColor: CARD_SURFACE_BACKGROUND } as const

/**
 * Column header row of a full-page list. It must stay put while rows scroll, so it sits at the top of the
 * list's own scroll container (`top-0`: toolbars and the phone top strip live outside that container) and is
 * opaque so rows never show through. `scrollbar-gutter: stable` keeps its columns aligned with the rows
 * whether or not the scroller shows a scrollbar.
 */
export const STICKY_LIST_HEADER_CLASS = 'sticky top-0 z-10 [scrollbar-gutter:stable] overflow-y-hidden'
/** Same gutter on the scroller that holds the rows. */
export const LIST_SCROLLER_CLASS = 'overflow-y-auto [scrollbar-gutter:stable]'
export const LIST_HEADER_BACKGROUND =
  'linear-gradient(rgba(255,255,255,0.03), rgba(255,255,255,0.03)), var(--bg-canvas)'
export const LIST_HEADER_STYLE = { background: LIST_HEADER_BACKGROUND } as const

export type ManaLetter = 'W' | 'U' | 'B' | 'R' | 'G' | 'C'

export const MANA_FILL_VARS: Record<ManaLetter, string> = {
  W: '--mana-white',
  U: '--mana-blue',
  B: '--mana-fill-b',
  R: '--mana-red',
  G: '--mana-green',
  C: '--mana-colourless',
}

/** Purple segment for multicolour cards in the curve panel. */
export const MULTI_FILL_VAR = '--mana-multi'
/** Mana curve bars: one brand purple, lighter when selected. */
export const CURVE_BRAND_VAR = '--curve-brand'
export const CURVE_BRAND_SELECTED_VAR = '--curve-brand-selected'

export const MANA_FILL_HEX: Record<ManaLetter, string> = {
  W: '#F5F0C1',
  U: '#6BA5C4',
  B: '#8E7F9E',
  R: '#D4836A',
  G: '#7BC4A0',
  C: '#CBC2BF',
}

export const MANA_NAMES: Record<ManaLetter, string> = {
  W: 'White',
  U: 'Blue',
  B: 'Black',
  R: 'Red',
  G: 'Green',
  C: 'Colourless',
}

/** CSS variable names for the card-state swatches and the warning amber. */
export const SWATCH_VARS = {
  original: '--swatch-original',
  otherDecks: '--swatch-other-decks',
  unowned: '--swatch-unowned',
  amber: '--warn-amber',
} as const

export const SURFACE_VAR = '--surface-card'
export const CANVAS_VAR = '--bg-canvas'
export const MUTED_TEXT_VAR = '--text-secondary'

/** Section label: 11px, 600, uppercase, letter-spaced, muted. Shared by every rail section and the Strategy block. */
export const SECTION_LABEL_CLASS = 'text-[10px] font-medium uppercase tracking-[0.06em] text-[var(--text-secondary)]'
