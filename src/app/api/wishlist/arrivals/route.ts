/* eslint-disable @typescript-eslint/no-explicit-any -- wishlist tables are not in the generated database types yet */
import { createAdminClient } from '@/lib/supabase'
import { requireAuth } from '@/lib/auth'

// POST: the owner has seen the "arrived in your collection" notice.
export async function POST() {
  const auth = await requireAuth()
  if (auth instanceof Response) return auth
  const db = createAdminClient() as any
  await db.from('wishlist_arrivals').update({ seen_at: new Date().toISOString() }).eq('user_id', auth.id).is('seen_at', null)
  return Response.json({ ok: true })
}
