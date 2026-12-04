/**
 * Binder copy actions (Move, Pull, Lost, Found it): pure helpers, no database.
 *
 * Each action maps to a stored routine that already exists, so no schema change is needed:
 *   - Move a card still in a binder          -> move_copy_to_storage
 *   - Move a card In your hand               -> picklist_tick 'placed'  (closes its saved step)
 *   - Found it / put back from Missing       -> resolve_missing_copy
 *   - Pull (take out, now In your hand)      -> picklist_tick 'found'   (destination: the default Unsorted binder)
 *   - Lost (mark Missing)                    -> picklist_tick 'cant_find'
 *
 * A copy is in exactly one place (a binder, In your hand, or Missing; the database enforces it), so Pull cannot
 * also file the card in Unsorted. Instead the card is In your hand with Unsorted saved as where it is going;
 * "Put in a binder" (Move) from the In your hand binder, or the Placed step, finishes the job.
 */
import { codeFromRoutineError, tickErrorMessage } from '@/lib/picklist-ticks'
import { codeFromMoveError, moveErrorMessage } from '@/lib/move-routines'

export type CopyActionRequest =
  | { action: 'move'; copyIds: number[]; locationId: number }
  | { action: 'pull'; copyIds: number[] }
  | { action: 'lost'; copyIds: number[] }
  | { action: 'found'; copyIds: number[]; to: { kind: 'in_hand' } | { kind: 'location'; locationId: number } }

export const MAX_COPY_ACTION_IDS = 500

const isPositiveInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0

export function parseCopyActionBody(raw: unknown): CopyActionRequest | null {
  if (typeof raw !== 'object' || raw === null) return null
  const b = raw as Record<string, unknown>
  if (!Array.isArray(b.copyIds) || b.copyIds.length === 0 || b.copyIds.length > MAX_COPY_ACTION_IDS) return null
  if (!b.copyIds.every(isPositiveInt)) return null
  const copyIds = [...new Set(b.copyIds as number[])]
  switch (b.action) {
    case 'move':
      return isPositiveInt(b.locationId) ? { action: 'move', copyIds, locationId: b.locationId } : null
    case 'pull':
      return { action: 'pull', copyIds }
    case 'lost':
      return { action: 'lost', copyIds }
    case 'found': {
      const to = b.to as Record<string, unknown> | null | undefined
      if (typeof to !== 'object' || to === null) return null
      if (to.kind === 'in_hand') return { action: 'found', copyIds, to: { kind: 'in_hand' } }
      if (to.kind === 'location' && isPositiveInt(to.locationId)) {
        return { action: 'found', copyIds, to: { kind: 'location', locationId: to.locationId } }
      }
      return null
    }
    default:
      return null
  }
}

export interface CopyState { inHand: boolean; missing: boolean }

export type RpcPlan =
  | { rpc: string; args: Record<string, unknown> }
  | { skip: string }

/** Decides which stored routine (if any) performs the action on one copy in its current state. */
export function planCopyAction(
  req: CopyActionRequest,
  copyId: number,
  state: CopyState,
  userId: string,
  defaultLocationId: number | null,
): RpcPlan {
  switch (req.action) {
    case 'move':
      if (state.missing) {
        return { rpc: 'resolve_missing_copy', args: { p_user_id: userId, p_copy_id: copyId, p_to: { kind: 'location', locationId: req.locationId } } }
      }
      if (state.inHand) {
        return { rpc: 'picklist_tick', args: { p_user_id: userId, p_action: 'placed', p_copy_id: copyId, p_to: { kind: 'location', locationId: req.locationId } } }
      }
      return { rpc: 'move_copy_to_storage', args: { p_copy_id: copyId, p_location_id: req.locationId, p_user_id: userId } }
    case 'pull':
      if (state.missing) return { skip: 'It is marked Missing. Use Found it instead.' }
      if (state.inHand) return { skip: 'Already in your hand.' }
      if (defaultLocationId === null) return { skip: 'No Unsorted binder to send it to.' }
      return { rpc: 'picklist_tick', args: { p_user_id: userId, p_action: 'found', p_copy_id: copyId, p_to: { kind: 'location', locationId: defaultLocationId } } }
    case 'lost':
      if (state.missing) return { skip: 'Already marked Missing.' }
      if (defaultLocationId === null) return { skip: 'No Unsorted binder to record it against.' }
      return { rpc: 'picklist_tick', args: { p_user_id: userId, p_action: 'cant_find', p_copy_id: copyId, p_to: { kind: 'location', locationId: defaultLocationId } } }
    case 'found':
      if (!state.missing) return { skip: 'It is not marked Missing.' }
      return { rpc: 'resolve_missing_copy', args: { p_user_id: userId, p_copy_id: copyId, p_to: req.to.kind === 'in_hand' ? { kind: 'in_hand' } : { kind: 'location', locationId: req.to.locationId } } }
  }
}

/** Plain sentence for a refusal from any of the routines above. */
export function copyActionErrorMessage(message: string | null | undefined, cardName: string): string {
  const text = message ?? ''
  if (text.includes('storage_location_not_found')) return 'That binder no longer exists.'
  if (text.includes('copy_already_assigned')) return `${cardName} is in a deck. Take it out of the deck first.`
  const tick = codeFromRoutineError(text)
  if (tick !== 'failed') return tickErrorMessage(tick, cardName)
  const move = codeFromMoveError(text)
  if (move !== 'failed') return moveErrorMessage(move, cardName)
  return `Couldn't save that. ${cardName} is still where Oracle had it.`
}

export interface CopyActionResult { copyId: number; ok: boolean; message?: string }

export const ACTION_PAST: Record<CopyActionRequest['action'], string> = {
  move: 'moved',
  pull: 'pulled into your hand',
  lost: 'marked Missing',
  found: 'found',
}

/** One line for the toast after a (bulk) action. */
export function summariseResults(action: CopyActionRequest['action'], results: readonly CopyActionResult[]): { text: string; allFailed: boolean } {
  const ok = results.filter((r) => r.ok).length
  const failed = results.length - ok
  const noun = (n: number) => `${n} card${n === 1 ? '' : 's'}`
  if (failed === 0) return { text: `${noun(ok)} ${ACTION_PAST[action]}.`, allFailed: false }
  const first = results.find((r) => !r.ok)?.message
  if (ok === 0) return { text: first ?? "Couldn't save that.", allFailed: true }
  return { text: `${noun(ok)} ${ACTION_PAST[action]}. ${failed} skipped${first ? `: ${first}` : '.'}`, allFailed: false }
}

// ---- Sorting ----------------------------------------------------------------------------------------------

export type SortKey = 'name' | 'type' | 'printing' | 'price' | 'colour' | 'qty'
export type SortDir = 'asc' | 'desc'

interface Sortable {
  cardName: string
  typeLine: string | null
  setName: string
  setCode: string | null
  priceUsd: number | null
  colorIdentity: string[]
  physicalCopyId: number
}

/** Copies of each card (by name) in the list. Qty is this count, so it must be taken over the whole binder, not one page. */
export function qtyByCardName(copies: readonly { cardName: string }[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const c of copies) m.set(c.cardName, (m.get(c.cardName) ?? 0) + 1)
  return m
}

const COLOUR_ORDER = ['W', 'U', 'B', 'R', 'G']

/** Colourless first, then by number of colours, then W U B R G order (so mono-white sorts before mono-blue). */
export function colourSortValue(identity: readonly string[]): string {
  const letters = COLOUR_ORDER.filter((c) => identity.includes(c))
  return `${letters.length}${letters.map((c) => COLOUR_ORDER.indexOf(c)).join('')}`
}

/** The type used for sorting: the card's main type word(s) before the dash, e.g. "Legendary Creature". */
export function typeSortValue(typeLine: string | null): string {
  return (typeLine ?? '').split('—')[0].split('//')[0].trim().toLowerCase()
}

/**
 * Sorts a copy of the list. Ties always fall back to name, then copy id, so the order is stable.
 * Cards with no price sort last whichever way the price is sorted.
 */
export function sortCopies<T extends Sortable>(
  copies: readonly T[], key: SortKey, dir: SortDir, qty: ReadonlyMap<string, number> = qtyByCardName(copies),
): T[] {
  const sign = dir === 'asc' ? 1 : -1
  const byName = (a: T, b: T) => a.cardName.localeCompare(b.cardName) || a.physicalCopyId - b.physicalCopyId
  return [...copies].sort((a, b) => {
    let c = 0
    switch (key) {
      case 'name':
        return sign * a.cardName.localeCompare(b.cardName) || a.physicalCopyId - b.physicalCopyId
      case 'type':
        c = typeSortValue(a.typeLine).localeCompare(typeSortValue(b.typeLine))
        break
      case 'printing':
        c = (a.setName || a.setCode || '').localeCompare(b.setName || b.setCode || '')
        break
      case 'colour':
        c = colourSortValue(a.colorIdentity).localeCompare(colourSortValue(b.colorIdentity))
        break
      case 'qty':
        c = (qty.get(a.cardName) ?? 1) - (qty.get(b.cardName) ?? 1)
        break
      case 'price': {
        if (a.priceUsd === null && b.priceUsd === null) return byName(a, b)
        if (a.priceUsd === null) return 1
        if (b.priceUsd === null) return -1
        c = a.priceUsd - b.priceUsd
        break
      }
    }
    return c !== 0 ? sign * c : byName(a, b)
  })
}
