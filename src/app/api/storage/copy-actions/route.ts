/**
 * POST /api/storage/copy-actions — Move / Pull / Lost / Found it, for one card or many (the Binders page).
 * Body: { action: 'move', copyIds, locationId } | { action: 'pull', copyIds } | { action: 'lost', copyIds }
 *     | { action: 'found', copyIds, to: { kind: 'in_hand' } | { kind: 'location', locationId } }
 * Each copy is its own all-or-nothing step (a stored routine), so one refusal never undoes the others.
 * Response 200: { results: [{ copyId, ok, message? }] }. The user id comes only from the signed-in session.
 * Which routine runs for which state: see src/lib/storage/copy-actions.ts.
 */
import { NextRequest } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase'
import { copyActionErrorMessage, parseCopyActionBody, planCopyAction, type CopyActionResult } from '@/lib/storage/copy-actions'

/* eslint-disable @typescript-eslint/no-explicit-any -- the new columns/routines are not in the generated types yet */
export async function POST(request: NextRequest) {
  const authResult = await requireAuth()
  if (authResult instanceof Response) return authResult
  const userId = authResult.id

  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return Response.json({ error: 'bad_request', message: 'Invalid request body.' }, { status: 400 })
  }
  const req = parseCopyActionBody(raw)
  if (!req) return Response.json({ error: 'bad_request', message: 'Choose cards and an action.' }, { status: 400 })

  const db = createAdminClient() as any
  const [copiesRes, defaultRes] = await Promise.all([
    db.from('user_copies')
      .select('id, in_hand, missing, user_cards!user_copies_card_id_fkey(card_name)')
      .eq('user_id', userId)
      .in('id', req.copyIds),
    db.from('user_locations').select('id').eq('user_id', userId).eq('type', 'storage').eq('is_default', true).order('id').limit(1),
  ])
  if (copiesRes.error) {
    console.error('[storage copy-actions]', copiesRes.error.message)
    return Response.json({ error: 'failed', message: "Couldn't save that. Nothing was changed." }, { status: 500 })
  }
  const defaultLocationId: number | null = defaultRes.data?.[0]?.id ?? null
  const known = new Map<number, { inHand: boolean; missing: boolean; name: string }>()
  for (const r of (copiesRes.data ?? []) as Array<{ id: number; in_hand: boolean; missing: boolean; user_cards: { card_name: string } | { card_name: string }[] | null }>) {
    const card = Array.isArray(r.user_cards) ? r.user_cards[0] : r.user_cards
    known.set(r.id, { inHand: !!r.in_hand, missing: !!r.missing, name: card?.card_name ?? 'That card' })
  }

  const results: CopyActionResult[] = []
  for (const copyId of req.copyIds) {
    const state = known.get(copyId)
    if (!state) { results.push({ copyId, ok: false, message: "Couldn't find that copy." }); continue }
    const plan = planCopyAction(req, copyId, state, userId, defaultLocationId)
    if ('skip' in plan) { results.push({ copyId, ok: false, message: `${state.name}: ${plan.skip}` }); continue }
    try {
      const { error } = await db.rpc(plan.rpc, plan.args)
      if (error) {
        const message = copyActionErrorMessage(error.message, state.name)
        console.error(`[storage copy-actions] ${plan.rpc}`, error.message)
        results.push({ copyId, ok: false, message })
      } else {
        results.push({ copyId, ok: true })
      }
    } catch (err) {
      console.error(`[storage copy-actions] ${plan.rpc}`, err)
      results.push({ copyId, ok: false, message: copyActionErrorMessage(null, state.name) })
    }
  }
  return Response.json({ results })
}
