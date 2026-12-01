/* eslint-disable @typescript-eslint/no-explicit-any -- wishlist tables are not in the generated database types yet */
import { createAdminClient } from '@/lib/supabase'
import { requireAuth } from '@/lib/auth'

// GET: every store seen in price results, with the owner's Auckland mark. PUT { storeId, isAuckland }.
export async function GET() {
  const auth = await requireAuth()
  if (auth instanceof Response) return auth
  const db = createAdminClient() as any
  const [{ data: stores }, { data: settings }] = await Promise.all([
    db.from('nz_stores').select('id, name').order('name'),
    db.from('user_store_settings').select('store_id, is_auckland, reviewed').eq('user_id', auth.id),
  ])
  const s = new Map<number, any>((settings ?? []).map((x: any) => [x.store_id, x]))
  return Response.json({
    stores: (stores ?? []).map((st: any) => ({ id: st.id, name: st.name, isAuckland: s.get(st.id)?.is_auckland ?? false, isNew: !s.get(st.id)?.reviewed })),
  })
}

export async function PUT(request: Request) {
  const auth = await requireAuth()
  if (auth instanceof Response) return auth
  const body = await request.json().catch(() => null)
  const storeId = Number(body?.storeId)
  if (!Number.isInteger(storeId) || typeof body?.isAuckland !== 'boolean') return Response.json({ error: 'bad_request' }, { status: 400 })
  const db = createAdminClient() as any
  const { error } = await db.from('user_store_settings').upsert({ user_id: auth.id, store_id: storeId, is_auckland: body.isAuckland, reviewed: true })
  if (error) return Response.json({ error: 'save_failed' }, { status: 500 })
  return Response.json({ ok: true })
}
