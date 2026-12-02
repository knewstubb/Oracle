// Shared by get_deck_combos and check_deck_combos: the database adapter, the answer shaping and the text Claude sees.
// Contract: docs/oracle/contracts/claude-connector-combos-and-edhrec-scores.md sections 1, 4 and 6.
import type { LookupClient } from '../../owned-copy-lookup'
import type {
  ComboErrorCode,
  CombosToolResult,
  DeckCombosView,
  InDeckComboView,
  OneAwayComboView,
} from '../../../../docs/oracle/contracts/combos-and-edhrec-scores.types'
import { cutText, fitRows } from '../limits'
import type { ReadOnlyDb, ReadQuery } from '../user-client'
import type { ToolOutput } from './common'

export const COMBOS_DEFAULT_LIMIT = 15
export const COMBOS_MAX_LIMIT = 25

/** Lets the shared combo code (written for a full database client) run on the connector's select-only handle. */
export function lookupClientFor(db: ReadOnlyDb): LookupClient {
  const wrap = (q: ReadQuery): Record<string, unknown> => {
    const w: Record<string, unknown> = {
      maybeSingle: async () => {
        const r = await q.limit(1)
        if (r.error) return { data: null, error: r.error }
        return { data: Array.isArray(r.data) ? (r.data[0] ?? null) : null, error: null }
      },
      then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(q).then(ok, bad),
    }
    for (const op of ['eq', 'in', 'order', 'range', 'limit'] as const) {
      w[op] = (...args: unknown[]) => wrap((q[op] as (...a: unknown[]) => ReadQuery)(...args))
    }
    return w
  }
  return { from: (table: string) => ({ select: (cols: string, opts?: { count?: 'exact'; head?: boolean }) => wrap(db.select(table, cols, opts)) }) }
}

export const FIXED_NOTES = [
  'Tell the owner the date these combos were checked (checkedAt).',
  'Before proposing a card for an infinite or game-winning combo package, ask the owner whether they want one if their preference is not known (D-036b).',
  'Never refuse or filter a suggestion because of bracket (D-063).',
  'Combos come from Commander Spellbook. Ownership and what is in the deck are read now, not saved.',
]

function ownershipText(m: OneAwayComboView['missing']): string {
  switch (m.ownership) {
    case 'open': return 'Owned and free: the owner can add it now.'
    case 'proxy': return 'Only a free proxy is owned: the owner can add it as a proxy.'
    case 'claimed': return `Claimed: owned, but in ${m.claimedByDeckName ?? 'another deck'}.`
    case 'unowned': return 'Not owned.'
    default: return 'Could not be read. This is not the same as not owned.'
  }
}

type Section = 'in_deck' | 'one_away'
type Row = { section: 'in_deck'; item: InDeckComboView } | { section: 'one_away'; item: OneAwayComboView }
export interface ShapeOptions { section: 'both' | Section; limit: number; offset: number; onlyAddable?: boolean }

function guidance(view: DeckCombosView, source: 'saved' | 'checked', extra: string[]): string[] {
  const notes = [...FIXED_NOTES]
  if (view.status === 'none') notes.push('This deck has not been checked yet. Call check_deck_combos to check it. An empty list here does not mean there are no combos.')
  if (view.status === 'stale') {
    const why = view.staleReason === 'deck_changed' ? 'the deck has changed since the check' : view.staleReason === 'source_busy' ? 'Commander Spellbook was busy, so the check was not repeated' : 'Commander Spellbook could not be reached, so the check was not repeated'
    notes.push(`This list may be out of date: ${why}. Say so to the owner, with the checked date. Call check_deck_combos to refresh it.`)
  }
  if (view.ownershipUnavailable) notes.push('Ownership could not be read for this answer. Do not say any missing card is not owned.')
  if (view.savedListCut) notes.push('The saved list was cut at 200 combos per section; the totals are the real numbers.')
  if (source === 'saved' && view.status !== 'none') notes.push('No request was made to Commander Spellbook; this is the saved copy.')
  return [...notes, ...extra]
}

/** Page, trim to the response size cap and label. Rows are dropped from the end and the answer says so (D-030). */
export function shapeCombosAnswer(view: DeckCombosView, source: 'saved' | 'checked', opts: ShapeOptions, extraNotes: string[] = []): ToolOutput {
  const want = (s: Section) => opts.section === 'both' || opts.section === s
  const prep = <T extends InDeckComboView | OneAwayComboView>(item: T): T => ({ ...item, result: cutText(item.result) ?? '' })
  const inAll = want('in_deck') ? view.inDeck.items : []
  const oneAll = want('one_away') ? view.oneAway.items.filter((c) => !opts.onlyAddable || c.missing.ownership === 'open' || c.missing.ownership === 'proxy') : []
  const inPage = inAll.slice(opts.offset, opts.offset + opts.limit)
  const onePage = oneAll.slice(opts.offset, opts.offset + opts.limit)
  const rows: Row[] = [
    ...inPage.map((item) => ({ section: 'in_deck' as const, item: prep(item) })),
    ...onePage.map((item) => ({ section: 'one_away' as const, item: { ...prep(item), missing: { ...item.missing, ownershipText: ownershipText(item.missing) } } as OneAwayComboView })),
  ]
  const build = (kept: Row[]) => {
    const ins = kept.filter((r) => r.section === 'in_deck').map((r) => r.item as InDeckComboView)
    const ones = kept.filter((r) => r.section === 'one_away').map((r) => r.item as OneAwayComboView)
    const pageFor = (s: Section, returned: number, total: number) => ({ section: s, returned, total, offset: opts.offset, more: opts.offset + returned < total })
    const page = [
      ...(want('in_deck') ? [pageFor('in_deck', ins.length, view.inDeck.total)] : []),
      ...(want('one_away') ? [pageFor('one_away', ones.length, opts.onlyAddable ? oneAll.length : view.oneAway.total)] : []),
    ]
    const cut = page.some((p) => p.more)
    const result: CombosToolResult = {
      ...view,
      ok: true,
      source,
      inDeck: { total: view.inDeck.total, items: ins },
      oneAway: { total: view.oneAway.total, items: ones },
      page,
      notes: [
        ...guidance(view, source, extraNotes),
        ...(cut ? ['More combos remain. Call again with a larger offset; nothing was left out silently.'] : []),
      ],
    }
    return result
  }
  const fit = fitRows(rows, build)
  if (!fit) return { ok: false, error: { code: 'TOO_LARGE', message: 'That result is too large to return. Ask for a smaller page.', retryable: false } }
  return fit.result as unknown as ToolOutput
}

export function comboError(code: ComboErrorCode, message: string, retryable: boolean, saved?: DeckCombosView): ToolOutput {
  return { ok: false, error: { code, message, retryable }, ...(saved ? { saved } : {}) } as unknown as ToolOutput
}

const SHARED_RULES =
  'When the owner has not said whether they want an infinite or game-winning combo package, ask before proposing cards for one (D-036b). Never refuse or filter a suggestion because of bracket (D-063).'

export const GET_DECK_COMBOS_DESCRIPTION =
  'Read the combos Oracle has saved for one deck (from Commander Spellbook): "In your deck" (every card is on the deck list now; a Planned card counts) and "One card away" (all cards but one are; the missing card says whether the owner owns it, whether it is free, or which of the owner\'s decks has it, for example "claimed, in Korvold"). Every card shows its status in the deck (original, planned or proxy). Combos are most-played first. This tool reads the saved list only and never contacts Commander Spellbook; ownership is read fresh. status is fresh (the deck\'s cards are unchanged since the check), stale (the deck changed or the last re-check failed; staleReason says which) or none (never checked). When status is none or stale, call check_deck_combos. Always tell the owner the checked date (checkedAt), and say plainly when the list is stale. An empty list with status none is not "no combos". Optional: section (both, in_deck, one_away), limit (1-25 per section, default 15), offset, only_addable (one-away combos whose missing card the owner can add now). ' +
  SHARED_RULES + ' Read-only: it changes nothing in the collection or decks.'

export const CHECK_DECK_COMBOS_DESCRIPTION =
  'Check one deck for combos with Commander Spellbook, save the answer, and return the same answer as get_deck_combos. It contacts Commander Spellbook only when needed: the deck was never checked, or its cards changed since the last check, or force is true. When the saved list is current it makes no request and says source "saved". The same deck is asked about at most once a minute, even with force. The owner\'s collection and decks are not changed; only the saved combo list for this deck is replaced. If Commander Spellbook cannot be reached the answer is an error (with the last saved list, marked stale, when there is one): a failed check never means "no combos". Always tell the owner the checked date. Optional: force, limit (1-25 per section, default 15). ' +
  SHARED_RULES
