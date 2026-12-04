/**
 * GET /api/cards/printings?name=Sol Ring
 *
 * Every printing of one card (newest first) for the "Add a card" picker: set, number, finishes, price.
 */

import { NextRequest } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase'

export interface CardPrintingOption {
  scryfallId: string
  setCode: string
  setName: string
  collectorNumber: string
  finishes: string[]
  priceUsd: number | null
  releasedAt: string | null
}

export async function GET(request: NextRequest) {
  const authResult = await requireAuth()
  if (authResult instanceof Response) return authResult

  const name = request.nextUrl.searchParams.get('name')?.trim()
  if (!name) return Response.json({ error: 'name parameter required' }, { status: 400 })

  const { data, error } = await createAdminClient()
    .from('ref_printings')
    .select('scryfall_id, set_code, set_name, collector_number, finishes, price_usd, released_at')
    .eq('name', name)
    .order('released_at', { ascending: false, nullsFirst: false })
    .limit(200)

  if (error) return Response.json({ error: 'Failed to load printings' }, { status: 500 })

  const printings: CardPrintingOption[] = (data ?? []).map((p) => ({
    scryfallId: p.scryfall_id,
    setCode: p.set_code,
    setName: p.set_name,
    collectorNumber: p.collector_number,
    finishes: p.finishes ?? ['nonfoil'],
    priceUsd: p.price_usd,
    releasedAt: p.released_at,
  }))
  return Response.json({ printings })
}
