import { z } from 'zod'
import { editError } from '../errors'
import type { EditContext } from '../user-client'
import { LookupFailed, must, rows, type ToolOutput } from './common'
import { resolveNames } from './edit-tools'

const MESSAGES: Record<string, string> = {
  connection_revoked: 'This connection was switched off in Oracle. Nothing was changed.',
  deck_not_found: 'No deck with that id in your Oracle. Nothing was changed.',
  wishlist_full: 'The wishlist is full (500 cards). Nothing was changed. Ask the owner to clear some.',
  bad_item_count: 'Send between 1 and 100 cards per call. Nothing was changed.',
}

export const wishlistAddInput = z.strictObject({
  cards: z
    .array(
      z.strictObject({
        name: z.string().trim().min(1).max(200).describe('The card name.'),
        quantity: z.number().int().min(1).max(99).optional().describe('How many copies to wish for. Default 1.'),
        deck_id: z.number().int().positive().optional().describe('The deck id from list_decks, when the card is wanted for that deck. Leave out for a general wishlist entry.'),
        note: z.string().trim().max(300).optional().describe('A short plain note, for example why the card was suggested.'),
      }),
    )
    .min(1)
    .max(100),
})

export const wishlistRemoveInput = z.strictObject({
  ids: z.array(z.number().int().positive()).min(1).max(100).describe('Wishlist entry ids from list_wishlist. Only entries Claude added can be removed.'),
})

export const listWishlistInput = z.strictObject({})

export async function wishlistAdd(ctx: EditContext, input: z.infer<typeof wishlistAddInput>): Promise<ToolOutput> {
  const res = await resolveNames(ctx, input.cards.map((c) => c.name))
  if (!res.ok) return res.out
  const items = input.cards.map((c) => {
    const card = res.cards.get(c.name.trim())!
    return { oracle_id: card.oracleId, card_name: card.name, quantity: c.quantity ?? 1, deck_id: c.deck_id ?? null, note: c.note ?? null }
  })
  const r = await ctx.gateway.wishlistAdd({ userId: ctx.userId, connectionId: ctx.connectionId, items })
  if (!r.ok) return r.code === 'rpc_failed' ? editError('rpc_failed', 'Oracle could not save that just now. Nothing was changed. Try again.', true) : editError(r.code, MESSAGES[r.code] ?? 'Nothing was changed.')
  return {
    ok: true,
    status: 'applied',
    count: r.data.count,
    results: r.data.results,
    warnings: res.warnings,
    message: 'Added to the owner\'s wishlist. Printing and finish are left open (any version). The owner can remove anything on the Wishlist page.',
  }
}

export async function wishlistRemove(ctx: EditContext, input: z.infer<typeof wishlistRemoveInput>): Promise<ToolOutput> {
  const r = await ctx.gateway.wishlistRemove({ userId: ctx.userId, connectionId: ctx.connectionId, ids: input.ids })
  if (!r.ok) return r.code === 'rpc_failed' ? editError('rpc_failed', 'Oracle could not save that just now. Nothing was changed. Try again.', true) : editError(r.code, MESSAGES[r.code] ?? 'Nothing was changed.')
  const skipped = r.data.not_removed_ids
  return {
    ok: true,
    status: 'applied',
    removed_ids: r.data.removed_ids,
    not_removed_ids: skipped,
    ...(skipped.length ? { note: 'Those entries were not removed: they were added by the owner, are already gone, or do not exist. Claude can only remove entries Claude added.' } : {}),
  }
}

interface WishRow { id: number; card_name: string; quantity: number; deck_id: number | null; note: string | null; added_by: string; finish: string | null }

/** The wishlist with no prices (shop prices are not shown to Claude). */
export async function listWishlist(ctx: EditContext): Promise<ToolOutput> {
  try {
    const items = rows<WishRow>(
      await must(ctx.db.select('wishlist_items', 'id, card_name, quantity, deck_id, note, added_by, finish').eq('user_id', ctx.userId).is('removed_at', null).order('id', { ascending: true }).limit(500)),
    )
    return {
      ok: true,
      count: items.length,
      items: items.map((i) => ({ id: i.id, name: i.card_name, quantity: i.quantity, deck_id: i.deck_id, note: i.note, added_by: i.added_by === 'claude' ? 'claude' : 'owner', removable_by_claude: i.added_by === 'claude' })),
    }
  } catch (e) {
    if (e instanceof LookupFailed) return editError('lookup_failed', 'Oracle could not read the wishlist just now. Try again.', true)
    throw e
  }
}
