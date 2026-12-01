import { createAdminClient } from '@/lib/supabase'
import { requireAuth } from '@/lib/auth'
import { runPriceRefresh } from '@/lib/wishlist/refresh'

export const maxDuration = 60

// POST: the Refresh button. Does nothing (with a plain reason) while live price fetching is switched off.
export async function POST() {
  const auth = await requireAuth()
  if (auth instanceof Response) return auth
  const result = await runPriceRefresh(createAdminClient(), 'button', { userId: auth.id })
  return Response.json(result)
}
