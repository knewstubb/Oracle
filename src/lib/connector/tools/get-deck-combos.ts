import { z } from 'zod'
import { getCombosView } from '../../combos/service'
import { deckIsUsers } from '../../combos/route-helpers'
import { lookupFailed, notFound, type ToolContext, type ToolOutput } from './common'
import { COMBOS_DEFAULT_LIMIT, COMBOS_MAX_LIMIT, lookupClientFor, shapeCombosAnswer } from './combos-shared'

export const getDeckCombosInput = z.strictObject({
  deck_id: z.number().int().positive().describe('The deck id from list_decks.'),
  section: z.enum(['both', 'in_deck', 'one_away']).optional().describe('Which list. Default both.'),
  limit: z.number().int().min(1).max(COMBOS_MAX_LIMIT).optional().describe('Combos per list, 1-25. Default 15.'),
  offset: z.number().int().min(0).optional().describe('Combos to skip, for paging.'),
  only_addable: z.boolean().optional().describe('One-away only: keep combos whose missing card the owner can add now (open or proxy).'),
})

/** Saved combos for one of the caller's decks. Never contacts Commander Spellbook and never writes. */
export async function getDeckCombos(ctx: ToolContext, input: z.infer<typeof getDeckCombosInput>): Promise<ToolOutput> {
  const client = lookupClientFor(ctx.db)
  const own = await deckIsUsers(client, ctx.userId, input.deck_id)
  if (own === 'error') return lookupFailed()
  if (!own) return notFound()
  let view
  try {
    view = await getCombosView({ client }, ctx.userId, input.deck_id)
  } catch {
    return lookupFailed()
  }
  return shapeCombosAnswer(view, 'saved', {
    section: input.section ?? 'both',
    limit: input.limit ?? COMBOS_DEFAULT_LIMIT,
    offset: input.offset ?? 0,
    onlyAddable: input.only_addable,
  })
}
