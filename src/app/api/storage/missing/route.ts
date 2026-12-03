/** GET /api/storage/missing — copies marked Missing, with the place each was last seen. */
import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase'
import { fetchStorageCopiesByIds } from '@/lib/storage/copies'
import { loadSystemLocations } from '@/lib/system-locations'

export async function GET() {
  const authResult = await requireAuth()
  if (authResult instanceof Response) return authResult
  try {
    const supabase = createAdminClient()
    const system = await loadSystemLocations(supabase, authResult.id)
    const notes = new Map(system.missing.cards.map((c) => [c.copyId, c.lastSeenName ? `Last in ${c.lastSeenName}` : null]))
    const copies = (await fetchStorageCopiesByIds(supabase, authResult.id, [...notes.keys()])).map((c) => ({ ...c, note: notes.get(c.physicalCopyId) ?? null }))
    return Response.json({ locationName: 'Missing', locationColor: null, copies })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
}
