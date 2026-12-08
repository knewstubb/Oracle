import { createAdminClient } from '@/lib/supabase'
import { requireAuth } from '@/lib/auth'
import { displayShortName } from '@/lib/deck-short-name'

/** GET /api/decks/:id/short-name: the saved short name and what is shown when none is saved. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth()
  if (auth instanceof Response) return auth
  const deckId = parseInt((await params).id, 10)
  if (isNaN(deckId)) return Response.json({ error: 'Invalid deck ID' }, { status: 400 })
  const { data } = await createAdminClient()
    .from('decks')
    .select('name, short_name, commander_name')
    .eq('id', deckId)
    .eq('user_id', auth.id)
    .maybeSingle()
  if (!data) return Response.json({ error: 'Deck not found' }, { status: 404 })
  return Response.json({ short_name: data.short_name, fallback: displayShortName({ ...data, short_name: null }) })
}
