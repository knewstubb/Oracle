import { NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase'
import { runPriceRefresh } from '@/lib/wishlist/refresh'

export const maxDuration = 60

// Daily wishlist price refresh. Does nothing unless WISHLIST_PRICE_FETCH_ENABLED=true.
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret || request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return Response.json(await runPriceRefresh(createAdminClient(), 'schedule'))
}
