import { z } from 'zod'
import { runComboCheck } from '../../combos/service'
import { deckIsUsers } from '../../combos/route-helpers'
import { lookupFailed, notFound, type ToolOutput } from './common'
import type { EditContext } from '../user-client'
import { COMBOS_DEFAULT_LIMIT, COMBOS_MAX_LIMIT, comboError, lookupClientFor, shapeCombosAnswer } from './combos-shared'

export const checkDeckCombosInput = z.strictObject({
  deck_id: z.number().int().positive().describe('The deck id from list_decks.'),
  force: z.boolean().optional().describe('Ask Commander Spellbook even if the saved list is current. Still at most once a minute per deck. Default false.'),
  limit: z.number().int().min(1).max(COMBOS_MAX_LIMIT).optional().describe('Combos per list, 1-25. Default 15.'),
})

/** May contact Commander Spellbook and saves the answer for this deck. Changes nothing in the collection or decks. */
export async function checkDeckCombos(ctx: EditContext, input: z.infer<typeof checkDeckCombosInput>): Promise<ToolOutput> {
  const client = lookupClientFor(ctx.db)
  const own = await deckIsUsers(client, ctx.userId, input.deck_id)
  if (own === 'error') return lookupFailed()
  if (!own) return notFound()
  const save = ctx.cache?.saveDeckComboCheck
  const r = await runComboCheck(
    { client, ...(save ? { save } : { save: async () => { throw new Error('no save path') } }) },
    ctx.userId,
    input.deck_id,
    { force: input.force },
  )
  if (!r.ok) return comboError(r.error.code, r.error.message, r.error.retryable, r.combos)
  const opts = { section: 'both' as const, limit: input.limit ?? COMBOS_DEFAULT_LIMIT, offset: 0 }
  return shapeCombosAnswer(r.combos, r.called ? 'checked' : 'saved', opts, r.saveFailed ? ['The check worked but could not be saved, so the next check will ask Commander Spellbook again.'] : [])
}
