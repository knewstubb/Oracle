// Combo check logic shared by the app routes (and, in slice 1c, the Claude tools). Contract combos-tab.md sections 5 and 6.
// The caller has already confirmed the deck belongs to `userId`. Spellbook is called only by runComboCheck, and only
// when the freshness table says so. No time expiry: a saved check is current until the deck's cards change.
import type { LookupClient } from '../owned-copy-lookup'
import {
  findMyCombos as realFindMyCombos,
  SAME_DECK_COOLDOWN_MS,
  SpellbookError,
  type SpellbookAnswer,
  type SpellbookDeckInput,
} from '../spellbook-client'
import { mapSpellbookAnswer } from '../combo-mapper'
import type {
  CheckDeckCombosResponse,
  ComboErrorCode,
  ComboStaleReason,
  DeckCombosView,
  SavedCombo,
  SavedComboCheck,
} from '../../../docs/oracle/contracts/combos-and-edhrec-scores.types'
import { loadDeckSnapshot, type DeckSnapshot } from './deck-snapshot'
import { buildDeckCombosView } from './view-builder'
import { saveDeckComboCheck as realSave, type SaveCheckInput } from './save-check'
export interface ComboDeps {
  client: LookupClient
  findMyCombos?: (deck: SpellbookDeckInput) => Promise<SpellbookAnswer>
  save?: (input: SaveCheckInput) => Promise<string>
  now?: () => number
}
/** When Spellbook was last asked about each deck by this process (the saved date only covers answers that were saved). */
const lastAsked = new Map<number, number>()
export function resetComboCooldownsForTests(): void {
  lastAsked.clear()
}
export async function readSavedCheck(client: LookupClient, userId: string, deckId: number): Promise<SavedComboCheck | null> {
  const { data, error } = await client.from('deck_combo_checks').select('*').eq('deck_id', deckId).eq('user_id', userId).maybeSingle()
  if (error) throw new Error('Could not read the saved combo check')
  if (!data) return null
  if (data.shape_version !== 1) return null // an unknown shape is ignored, never guessed at
  return {
    deckId: data.deck_id,
    deckFingerprint: data.deck_fingerprint,
    shapeVersion: 1,
    checkedAt: data.checked_at,
    inDeck: data.in_deck as SavedCombo[],
    oneAway: data.one_away as SavedCombo[],
    inDeckTotal: data.in_deck_total,
    oneAwayTotal: data.one_away_total,
  }
}
/** GET: the saved list plus fresh facts. Never calls Spellbook. */
export async function getCombosView(deps: ComboDeps, userId: string, deckId: number): Promise<DeckCombosView> {
  const [snapshot, saved] = await Promise.all([loadDeckSnapshot(deps.client, userId, deckId), readSavedCheck(deps.client, userId, deckId)])
  return buildDeckCombosView({ client: deps.client, userId, snapshot, saved })
}
type Failure = Extract<CheckDeckCombosResponse, { ok: false }>
function failure(code: ComboErrorCode, message: string, retryable: boolean, combos?: DeckCombosView): Failure {
  return { ok: false, error: { code, message, retryable }, ...(combos ? { combos } : {}) }
}
/** POST check. Returns the answer; never throws for expected failures. A database read failure is returned as LOOKUP_FAILED. */
export async function runComboCheck(
  deps: ComboDeps,
  userId: string,
  deckId: number,
  opts: { force?: boolean } = {},
): Promise<CheckDeckCombosResponse> {
  const now = deps.now ?? Date.now
  const ask = deps.findMyCombos ?? ((d: SpellbookDeckInput) => realFindMyCombos(d))
  const save = deps.save ?? realSave
  let snapshot: DeckSnapshot
  let saved: SavedComboCheck | null
  try {
    ;[snapshot, saved] = await Promise.all([loadDeckSnapshot(deps.client, userId, deckId), readSavedCheck(deps.client, userId, deckId)])
  } catch {
    return failure('LOOKUP_FAILED', "Couldn't read your deck. Nothing has changed.", true)
  }
  const view = (reason?: ComboStaleReason | null, savedCheck: SavedComboCheck | null = saved) =>
    buildDeckCombosView({ client: deps.client, userId, snapshot, saved: savedCheck, staleReason: reason })
  const withSaved = async (reason: ComboStaleReason) => (saved ? view(reason) : undefined)
  if (snapshot.main.length + snapshot.commanders.length === 0) {
    return failure('NO_CARDS', 'This deck has no cards to check.', false, saved ? await view() : undefined)
  }
  if (snapshot.fingerprint === null) {
    return failure('DECK_NOT_RESOLVED', "Some cards in this deck couldn't be identified, so combos can't be checked yet.", false, await withSaved('deck_changed'))
  }
  const unchanged = saved !== null && saved.deckFingerprint === snapshot.fingerprint
  const lastCall = Math.max(lastAsked.get(deckId) ?? 0, saved ? Date.parse(saved.checkedAt) || 0 : 0)
  const inCooldown = now() - lastCall < SAME_DECK_COOLDOWN_MS
  if (unchanged && !opts.force) return { ok: true, combos: await view(), called: false }
  if (inCooldown) {
    // Asked about this deck less than a minute ago, by anyone. A current saved list is simply returned.
    if (unchanged) return { ok: true, combos: await view(), called: false }
    return failure('SOURCE_BUSY', 'Commander Spellbook was asked about this deck a moment ago. Try again in a minute.', true, await withSaved('source_busy'))
  }
  lastAsked.set(deckId, now())
  let answer: SpellbookAnswer
  try {
    answer = await ask({ main: snapshot.main, commanders: snapshot.commanders })
  } catch (e) {
    if (e instanceof SpellbookError && e.code === 'DECK_TOO_LARGE') {
      return failure('DECK_TOO_LARGE', e.message, false, await withSaved('deck_changed'))
    }
    // Slow, down, rate-limited or an answer we cannot read: nothing is saved, the last saved list stays (D-030).
    const busy = e instanceof SpellbookError && e.code === 'SOURCE_BUSY'
    return failure(
      busy ? 'SOURCE_BUSY' : 'SOURCE_UNAVAILABLE',
      busy ? 'Commander Spellbook is busy right now.' : "Couldn't reach Commander Spellbook.",
      true,
      await withSaved(busy ? 'source_busy' : 'source_unreachable'),
    )
  }
  const mapped = mapSpellbookAnswer(answer, new Set(snapshot.inDeck.keys()))
  const fresh: SavedComboCheck = {
    deckId,
    deckFingerprint: snapshot.fingerprint,
    shapeVersion: 1,
    checkedAt: new Date(now()).toISOString(),
    inDeck: mapped.inDeck,
    oneAway: mapped.oneAway,
    inDeckTotal: mapped.inDeckTotal,
    oneAwayTotal: mapped.oneAwayTotal,
  }
  try {
    fresh.checkedAt = await save({
      userId,
      deckId,
      fingerprint: fresh.deckFingerprint,
      inDeck: fresh.inDeck,
      oneAway: fresh.oneAway,
      inDeckTotal: fresh.inDeckTotal,
      oneAwayTotal: fresh.oneAwayTotal,
    })
  } catch {
    // The check worked; only our own save failed. The new list is still shown and the next open checks again.
    return { ok: true, combos: await view(null, fresh), called: true, saveFailed: true }
  }
  return { ok: true, combos: await view(null, fresh), called: true }
}
